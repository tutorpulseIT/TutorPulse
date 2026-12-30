import { z } from 'zod'
import { one, rows, run, transaction } from '../db'
import { ApiError, field, notFound, type Context, type Router } from '../http'
import { assertLinkedChild, enroll, getSettings, notify } from '../services'
import { publishedReportCards } from '../report-cards'
import { dropSession, rateLimit, startSession } from '../auth'
import { studentGroups } from '../../lib/models'
import { analytics, courseModules, ensureReminders, overview, studentAnnouncements, studentAssignments, studentCourses, studentQuizzes, studentResults } from '../academic'

const childSummary = (parentId: string) => rows<{ id: string }>(`SELECT u.id, u.name, u.avatar_file_id AS "avatarFileId", p.education_level AS "educationLevel", p.class_group AS "classGroup", l.id AS "linkId", u.managed_by IS NOT DISTINCT FROM $1::uuid AS managed,
  (SELECT count(*)::int FROM enrollments e WHERE e.student_id = u.id AND e.status IN ('active', 'completed')) AS "courseCount",
  COALESCE((SELECT round(100.0 * count(lp.completed_at) / NULLIF(count(*), 0))::int FROM enrollments e JOIN lessons x ON x.course_id = e.course_id LEFT JOIN lesson_progress lp ON lp.lesson_id = x.id AND lp.student_id = u.id WHERE e.student_id = u.id AND e.status IN ('active', 'completed')), 0) AS progress
  FROM parent_child_links l JOIN users u ON u.id = l.student_id LEFT JOIN student_profiles p ON p.user_id = u.id WHERE l.parent_id = $1 AND l.status = 'approved' ORDER BY u.name`, [parentId])

export function familyRoutes(router: Router) {
  const add = (method: string, path: string, handler: (context: Context) => Promise<unknown>) => router.add(method, `parent/${path}`, ['Parent'], handler)
  const addChild = (path: string, load: (studentId: string) => Promise<unknown>) => add('GET', `children/:id/${path}`, async context => { await assertLinkedChild(context.user.id, context.params.id); return load(context.params.id) })

  add('GET', 'children', async context => {
    await ensureReminders(context.user)
    const [children, requests, incoming] = await Promise.all([
      childSummary(context.user.id),
      rows(`SELECT id, student_email AS email, status, created_at AS "createdAt", responded_at AS "respondedAt" FROM parent_child_links WHERE parent_id = $1 AND requested_by = 'parent' AND status IN ('pending', 'rejected') ORDER BY created_at DESC LIMIT 20`, [context.user.id]),
      rows(`SELECT l.id, u.name, u.email, l.created_at AS "createdAt" FROM parent_child_links l JOIN users u ON u.id = l.student_id AND u.is_active WHERE l.requested_by = 'student' AND l.status = 'pending' AND l.parent_email = lower($1) ORDER BY l.created_at DESC`, [context.user.email]),
    ])
    return { children, requests, incoming }
  })
  add('POST', 'children', async context => {
    const { email } = await context.body(z.object({ email: field.email }))
    await rateLimit(`link:${context.user.id}`, 20, 3600)
    if (email === context.user.email?.toLowerCase()) throw new ApiError(400, "Enter your child's email address, not your own.", { email: "Enter your child's email address, not your own." })
    if (await one("SELECT 1 FROM parent_child_links WHERE requested_by = 'student' AND status = 'pending' AND student_email = $1 AND parent_email = lower($2)", [email, context.user.email])) throw new ApiError(409, 'This child has already asked to connect. Approve their request instead.', { email: 'This child has already asked to connect. Approve their request instead.' })
    const link = await one("INSERT INTO parent_child_links (parent_id, student_email) VALUES ($1, $2) ON CONFLICT (parent_id, student_email) WHERE status IN ('pending', 'approved') DO NOTHING RETURNING id", [context.user.id, email])
    if (!link) throw new ApiError(409, 'You already have a request or link for that email address.', { email: 'You already have a request or link for that email address.' })
    const student = await one<{ id: string }>("SELECT id FROM users WHERE lower(email) = $1 AND role = 'Student' AND is_active", [email])
    if (student) await notify([student.id], { type: 'link', title: 'Family link request', body: `${context.user.name} asked to follow your learning. Approve only if you know them.`, link: '/student/family' })
    return { message: 'Request sent. If a student account uses that email, the student can approve it from their dashboard.' }
  })
  add('POST', 'requests/:id', async context => {
    const { decision } = await context.body(z.object({ decision: z.enum(['approve', 'reject']) }))
    await transaction(async () => {
      const request = await one<{ student_id: string; student_email: string }>("SELECT l.student_id, l.student_email FROM parent_child_links l JOIN users u ON u.id = l.student_id AND u.is_active WHERE l.id = $1 AND l.requested_by = 'student' AND l.status = 'pending' AND l.parent_email = lower($2) FOR UPDATE OF l", [context.params.id, context.user.email])
      if (!request) throw notFound('Request')
      if (decision === 'approve') await run("UPDATE parent_child_links SET status = 'revoked', responded_at = now() WHERE parent_id = $1 AND student_email = $2 AND status = 'pending'", [context.user.id, request.student_email])
      await run("UPDATE parent_child_links SET status = $2, parent_id = CASE WHEN $2 = 'approved' THEN $3::uuid END, responded_at = now() WHERE id = $1", [context.params.id, decision === 'approve' ? 'approved' : 'rejected', context.user.id])
      await notify([request.student_id], { type: 'link', title: decision === 'approve' ? 'Family link approved' : 'Family link denied', body: decision === 'approve' ? `${context.user.name} can now follow your learning.` : `Your request to ${context.user.email} was denied.`, link: '/student/family' })
    })
    return { ok: true }
  })

  // For young children without an email address. There are no sign-in details: the parent opens the profile from their own account.
  add('POST', 'children/profiles', async context => {
    const input = await context.body(z.object({
      name: field.name, classGroup: z.enum(studentGroups, { error: 'Choose your child\'s class.' }),
      guardian: z.literal(true, { error: 'Confirm that you are the parent or guardian.' }),
    }))
    await rateLimit(`child-account:${context.user.id}`, 20, 3600)
    if (!(await getSettings()).registration.Student) throw new ApiError(403, 'Student registration is currently closed.')
    return transaction(async () => {
      // "!" is not a password hash, so nothing can ever match it.
      const child = (await one<{ id: string }>("INSERT INTO users (name, password_hash, role, managed_by, onboarding_step, onboarding_completed_at) VALUES ($1, '!', 'Student', $2, 3, now()) RETURNING id", [input.name, context.user.id]))!
      await run('INSERT INTO student_profiles (user_id, class_group) VALUES ($1, $2)', [child.id, input.classGroup])
      await run("INSERT INTO parent_child_links (parent_id, student_email, student_id, status, responded_at) VALUES ($1, $2, $3, 'approved', now())", [context.user.id, `child:${child.id}`, child.id])
      return { child: { id: child.id, name: input.name, classGroup: input.classGroup } }
    })
  })
  const ownChild = async (context: Context) => {
    await assertLinkedChild(context.user.id, context.params.id)
    if (!await one('SELECT 1 FROM users WHERE id = $1 AND managed_by = $2 AND is_active', [context.params.id, context.user.id])) throw new ApiError(403, 'Your child signs in to this account themselves.')
  }
  add('PUT', 'children/:id/class', async context => {
    const { classGroup } = await context.body(z.object({ classGroup: z.enum(studentGroups, { error: 'Choose a class.' }) }))
    await ownChild(context)
    await run('INSERT INTO student_profiles (user_id, class_group) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET class_group = $2', [context.params.id, classGroup])
    return { classGroup }
  })
  add('POST', 'children/:id/session', async context => {
    await ownChild(context)
    // The parent is clearly set up, so returning lands on their pages and not on the welcome steps.
    await run('UPDATE users SET onboarding_completed_at = COALESCE(onboarding_completed_at, now()) WHERE id = $1', [context.user.id])
    await dropSession(context)
    await startSession(context, context.params.id, false, context.user.id)
    return { ok: true }
  })
  add('POST', 'children/:id/enrollments', async context => {
    const { courseId } = await context.body(z.object({ courseId: field.id }))
    await assertLinkedChild(context.user.id, context.params.id)
    return enroll(context.user, (await one<{ id: string; name: string }>('SELECT id, name FROM users WHERE id = $1', [context.params.id]))!, courseId)
  })
  add('DELETE', 'links/:id', async context => {
    if (await one('SELECT 1 FROM parent_child_links l JOIN users u ON u.id = l.student_id WHERE l.id = $1 AND l.parent_id = $2 AND u.managed_by = $2', [context.params.id, context.user.id])) throw new ApiError(409, 'You look after this account, so it cannot be unlinked. Contact support to close it.')
    if (!await run("UPDATE parent_child_links SET status = 'revoked', responded_at = now() WHERE id = $1 AND parent_id = $2 AND status IN ('pending', 'approved')", [context.params.id, context.user.id])) throw notFound('Link')
    return { ok: true }
  })

  addChild('report-cards', async id => ({ cards: await publishedReportCards(id) }))
  addChild('overview', overview)
  addChild('progress', async id => { const [courses, modules, trends] = await Promise.all([studentCourses(id), courseModules(id), analytics(id)]); return { courses, modules, weeks: trends.weeks, lessons: trends.lessons } })
  addChild('assignments', async id => ({ assignments: await studentAssignments(id) }))
  addChild('performance', async id => { const [data, results, quizzes] = await Promise.all([analytics(id), studentResults(id), studentQuizzes(id)]); return { ...data, results, quizzes } })
  addChild('announcements', async id => ({ announcements: await studentAnnouncements(id, 'Parent') }))
  addChild('teachers', async id => ({ teachers: await rows(`SELECT u.id AS "teacherId", u.name, u.avatar_file_id AS "avatarFileId", p.expertise, c.id AS "courseId", c.title AS "courseTitle", COALESCE(p.accepts_messages, true) AS "acceptsMessages"
    FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN users u ON u.id = c.teacher_id AND u.is_active LEFT JOIN teacher_profiles p ON p.user_id = u.id WHERE e.student_id = $1 AND e.status IN ('active', 'completed') ORDER BY c.title`, [id]) }))
  add('GET', 'announcements', async () => ({ announcements: await rows("SELECT id, title, body, created_at AS \"createdAt\", NULL AS \"courseTitle\", NULL AS author FROM announcements WHERE course_id IS NULL AND audience IN ('All', 'Parent') ORDER BY created_at DESC LIMIT 50") }))

  add('POST', 'conversations', async context => {
    const input = await context.body(z.object({ studentId: field.id, courseId: field.id, body: field.text('Message', 4000) }))
    await rateLimit(`message:${context.user.id}`, 60, 3600)
    await assertLinkedChild(context.user.id, input.studentId)
    const course = await one<{ teacher_id: string; accepts: boolean }>(`SELECT c.teacher_id, COALESCE(p.accepts_messages, true) AS accepts FROM courses c JOIN enrollments e ON e.course_id = c.id AND e.student_id = $2 AND e.status IN ('active', 'completed') JOIN users u ON u.id = c.teacher_id AND u.is_active LEFT JOIN teacher_profiles p ON p.user_id = c.teacher_id WHERE c.id = $1`, [input.courseId, input.studentId])
    if (!course) throw notFound('Teacher')
    if (!course.accepts) throw new ApiError(403, 'This teacher is not accepting new conversations.')
    return transaction(async () => {
      const conversation = (await one<{ id: string }>('INSERT INTO conversations (parent_id, teacher_id, student_id, course_id) VALUES ($1, $2, $3, $4) ON CONFLICT (parent_id, teacher_id, student_id, course_id) DO UPDATE SET updated_at = now() RETURNING id', [context.user.id, course.teacher_id, input.studentId, input.courseId]))!
      await addMessage(context, conversation.id, course.teacher_id, input.body)
      return { conversation }
    })
  })

  router.add('GET', 'conversations', ['Parent', 'Teacher'], async context => ({ conversations: await rows(`SELECT v.id, v.updated_at AS "updatedAt", c.title AS "courseTitle", s.id AS "studentId", s.name AS "studentName", o.name AS "otherName", o.avatar_file_id AS "otherAvatar",
    (SELECT body FROM messages m WHERE m.conversation_id = v.id ORDER BY m.created_at DESC LIMIT 1) AS "lastMessage", (SELECT count(*)::int FROM messages m WHERE m.conversation_id = v.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
    FROM conversations v JOIN courses c ON c.id = v.course_id JOIN users s ON s.id = v.student_id JOIN users o ON o.id = CASE WHEN v.parent_id = $1 THEN v.teacher_id ELSE v.parent_id END WHERE $1 IN (v.parent_id, v.teacher_id) AND ${stillLinked} ORDER BY v.updated_at DESC`, [context.user.id]) }))
  router.add('GET', 'conversations/:id', ['Parent', 'Teacher'], async context => {
    await ownConversation(context)
    await run('UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL', [context.params.id, context.user.id])
    return { messages: await rows(`SELECT id, body, sender_id = $2 AS mine, created_at AS "createdAt", read_at AS "readAt" FROM (SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 200) m ORDER BY created_at`, [context.params.id, context.user.id]) }
  })
  router.add('POST', 'conversations/:id/messages', ['Parent', 'Teacher'], async context => {
    const { body } = await context.body(z.object({ body: field.text('Message', 4000) }))
    await rateLimit(`message:${context.user.id}`, 60, 3600)
    const conversation = await ownConversation(context)
    await transaction(() => addMessage(context, context.params.id, conversation.parent_id === context.user.id ? conversation.teacher_id : conversation.parent_id, body))
    return { ok: true }
  })
}

// Removing a family link or moving a course to another teacher also closes the conversation about that child.
const stillLinked = "EXISTS (SELECT 1 FROM parent_child_links l WHERE l.parent_id = v.parent_id AND l.student_id = v.student_id AND l.status = 'approved') AND EXISTS (SELECT 1 FROM courses x WHERE x.id = v.course_id AND x.teacher_id = v.teacher_id)"
async function ownConversation(context: Context) {
  const conversation = await one<{ parent_id: string; teacher_id: string }>(`SELECT v.parent_id, v.teacher_id FROM conversations v WHERE v.id = $1 AND $2 IN (v.parent_id, v.teacher_id) AND ${stillLinked}`, [context.params.id, context.user.id])
  if (!conversation) throw notFound('Conversation')
  return conversation
}
async function addMessage(context: Context, conversationId: string, recipientId: string, body: string) {
  await run('INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3)', [conversationId, context.user.id, body])
  await run('UPDATE conversations SET updated_at = now() WHERE id = $1', [conversationId])
  await notify([recipientId], { type: 'message', title: `Message from ${context.user.name}`, body, link: `/${context.user.role === 'Parent' ? 'teacher' : 'parent'}/messages?conversation=${conversationId}` })
}
