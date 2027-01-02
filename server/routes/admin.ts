import { certificateRequests, reviewCertificate, reviewInput } from '../certificates'
import { z } from 'zod'
import { studentGroups } from '../../lib/models'
import { one, rows, run, transaction } from '../db'
import { hashToken, randomToken } from '../auth'
import { ApiError, field, like, notFound, paged, type Context, type Router } from '../http'
import { assertOwnFile, audit, getSettings, notify, notifyParents } from '../services'
import { averages, studentCourses } from '../academic'
import { builderCourse, publishingIssues } from './teacher'

const roles = ['Student', 'Parent', 'Teacher', 'Admin'] as const
const range = (context: Context) => {
  const to = context.date('to') ?? new Date().toISOString().slice(0, 10)
  const from = context.date('from') ?? new Date(Date.parse(to) - 29 * 86_400_000).toISOString().slice(0, 10)
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000
  if (days < 0) throw new ApiError(400, 'The start date must be before the end date.')
  if (days > 3660) throw new ApiError(400, 'Choose a range of ten years or less.')
  return { from, to, bucket: days <= 45 ? 'day' : days <= 370 ? 'week' : 'month' }
}
const series = (table: string, period: ReturnType<typeof range>, condition = 'true') => rows(`SELECT to_char(b, 'YYYY-MM-DD') AS date, count(x.created_at)::int AS count FROM generate_series(date_trunc('${period.bucket}', $1::date), date_trunc('${period.bucket}', $2::date), '1 ${period.bucket}') b
  LEFT JOIN ${table} x ON date_trunc('${period.bucket}', x.created_at) = b AND x.created_at >= $1::date AND x.created_at < $2::date + 1 AND ${condition} GROUP BY b ORDER BY b`, [period.from, period.to])

type Report = { title: string; sql: string; filters: Array<'role' | 'course'> }
const reports: Record<string, Report> = {
  registrations: { title: 'User registrations', filters: ['role'], sql: `SELECT name AS "Name", COALESCE(email, 'Child profile') AS "Email", role AS "Role", CASE WHEN is_active THEN 'Active' ELSE 'Deactivated' END AS "Status", to_char(created_at, 'YYYY-MM-DD') AS "Registered" FROM users WHERE created_at >= $1::date AND created_at < $2::date + 1 AND ($3::text IS NULL OR role = $3) AND $4::uuid IS NULL ORDER BY created_at DESC` },
  enrollments: { title: 'Course enrollments', filters: ['course'], sql: `SELECT u.name AS "Student", c.title AS "Course", t.name AS "Instructor", e.status AS "Status", to_char(e.created_at, 'YYYY-MM-DD') AS "Enrolled" FROM enrollments e JOIN users u ON u.id = e.student_id JOIN courses c ON c.id = e.course_id LEFT JOIN users t ON t.id = c.teacher_id WHERE e.created_at >= $1::date AND e.created_at < $2::date + 1 AND $3::text IS NULL AND ($4::uuid IS NULL OR c.id = $4) ORDER BY e.created_at DESC` },
  performance: { title: 'Academic performance', filters: ['course'], sql: `SELECT u.name AS "Student", c.title AS "Course", 'Quiz' AS "Type", q.title AS "Assessment", a.percent AS "Score %", to_char(a.submitted_at, 'YYYY-MM-DD') AS "Date" FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id JOIN courses c ON c.id = q.course_id JOIN users u ON u.id = a.student_id WHERE a.submitted_at >= $1::date AND a.submitted_at < $2::date + 1 AND $3::text IS NULL AND ($4::uuid IS NULL OR c.id = $4)
    UNION ALL SELECT u.name, c.title, 'Assignment', a.title, round(100 * s.marks / a.total_marks)::int, to_char(s.graded_at, 'YYYY-MM-DD') FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id JOIN users u ON u.id = s.student_id WHERE s.status = 'graded' AND s.graded_at >= $1::date AND s.graded_at < $2::date + 1 AND ($4::uuid IS NULL OR c.id = $4) ORDER BY 6 DESC` },
  completion: { title: 'Course completion', filters: ['course'], sql: `SELECT c.title AS "Course", t.name AS "Instructor", count(e.id)::int AS "Enrolled", count(*) FILTER (WHERE e.status = 'completed')::int AS "Completed", COALESCE(round(100.0 * count(*) FILTER (WHERE e.status = 'completed') / NULLIF(count(e.id), 0)), 0)::int AS "Completion %" FROM courses c LEFT JOIN users t ON t.id = c.teacher_id JOIN enrollments e ON e.course_id = c.id AND e.status IN ('active', 'completed') AND e.created_at >= $1::date AND e.created_at < $2::date + 1 WHERE $3::text IS NULL AND ($4::uuid IS NULL OR c.id = $4) GROUP BY c.id, t.name ORDER BY 3 DESC` },
  teachers: { title: 'Teacher activity', filters: [], sql: `SELECT u.name AS "Teacher", (SELECT count(*)::int FROM courses c WHERE c.teacher_id = u.id AND c.created_at >= $1::date AND c.created_at < $2::date + 1) AS "Courses created", (SELECT count(*)::int FROM assignments a JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = u.id AND a.created_at >= $1::date AND a.created_at < $2::date + 1) AS "Assignments created", (SELECT count(*)::int FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE c.teacher_id = u.id AND q.created_at >= $1::date AND q.created_at < $2::date + 1) AS "Quizzes created",
    (SELECT count(*)::int FROM assignment_submissions s WHERE s.graded_by = u.id AND s.graded_at >= $1::date AND s.graded_at < $2::date + 1) AS "Submissions reviewed" FROM users u WHERE u.role = 'Teacher' AND $3::text IS NULL AND $4::uuid IS NULL ORDER BY u.name` },
  activity: { title: 'Platform activity', filters: [], sql: `SELECT to_char(d, 'YYYY-MM-DD') AS "Date", (SELECT count(*)::int FROM users WHERE created_at >= d AND created_at < d + interval '1 day') AS "Registrations", (SELECT count(*)::int FROM enrollments WHERE created_at >= d AND created_at < d + interval '1 day') AS "Enrollments", (SELECT count(*)::int FROM lesson_progress WHERE completed_at >= d AND completed_at < d + interval '1 day') AS "Lessons completed", (SELECT count(*)::int FROM quiz_attempts WHERE submitted_at >= d AND submitted_at < d + interval '1 day') AS "Quiz attempts", (SELECT count(*)::int FROM assignment_submissions WHERE submitted_at >= d AND submitted_at < d + interval '1 day') AS "Submissions"
    FROM generate_series($1::date, $2::date, '1 day') d WHERE $3::text IS NULL AND $4::uuid IS NULL ORDER BY d DESC` },
}
// A leading =, +, - or @ would run as a formula when the export is opened in a spreadsheet.
const csvCell = (value: unknown) => { const text = value === null || value === undefined ? '' : String(value); return `"${(typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"` }

const settingsInput = z.object({
  name: field.text('Platform name', 60, 2), description: field.text('Description', 400, 10), supportEmail: z.union([z.literal(''), field.email]), logoFileId: field.id.nullable(),
  registration: z.object({ Student: z.boolean(), Teacher: z.boolean(), Parent: z.boolean() }), moderation: z.boolean(), notifyAdmins: z.boolean(), notifyParents: z.boolean(),
})
const announcementInput = z.object({ title: field.text('Title', 150, 3), body: field.text('Message', 5000, 3), audience: z.enum(['All', 'Student', 'Teacher', 'Parent']) })
const categoryInput = z.object({ name: field.text('Category name', 60, 2), description: field.optionalText('Description', 300), extracurricular: z.union([z.boolean(), z.literal('on')]).transform(Boolean).optional() })
const programInput = z.object({ title: field.text('Program title', 120, 3), description: field.optionalText('Description', 1000), level: z.enum(['preprimary', 'school', 'intermediate', 'diploma'], { error: 'Choose a level.' }), studentGroup: z.enum(['All', ...studentGroups]).default('All'), published: z.boolean(), courseIds: z.array(field.id).min(1, 'Add at least one course.').max(30, 'Use 30 courses or fewer.') })
const creditValue = z.number({ error: 'Enter the credits.' }).int('Use whole credits.').min(1, 'Use at least 1 credit.').max(60, 'Use 60 credits or fewer.')
const uniqueName = (error: unknown) => { throw (error as { code?: string }).code === '23505' ? new ApiError(409, 'That name is already in use.', { name: 'That name is already in use.' }) : error }

export function adminRoutes(router: Router) {
  const add = (method: string, path: string, handler: (context: Context) => Promise<unknown>) => router.add(method, `admin/${path}`, ['Admin'], handler)

  add('GET', 'dashboard', async context => {
    const period = range(context)
    const [stats, users, enrollments, recentUsers, recentCourses, activity, reviews] = await Promise.all([
      one(`SELECT count(*)::int AS users, count(*) FILTER (WHERE role = 'Student')::int AS students, count(*) FILTER (WHERE role = 'Teacher')::int AS teachers, count(*) FILTER (WHERE role = 'Parent')::int AS parents, count(*) FILTER (WHERE last_active_at > now() - interval '7 days')::int AS active,
        (SELECT count(*)::int FROM courses) AS courses, (SELECT count(*)::int FROM courses WHERE status = 'approved') AS published, (SELECT count(*)::int FROM courses WHERE status = 'pending') AS pending, (SELECT count(*)::int FROM enrollments WHERE status <> 'cancelled') AS enrollments, (SELECT count(*)::int FROM enrollments WHERE status = 'pending') AS "pendingEnrollments", (SELECT count(*)::int FROM contact_requests WHERE status = 'open') AS "openSupport",
        (SELECT round(100.0 * count(*) FILTER (WHERE status = 'completed') / NULLIF(count(*), 0))::int FROM enrollments WHERE status IN ('active', 'completed')) AS "completionRate" FROM users`),
      series('users', period), series('enrollments', period, "x.status <> 'cancelled'"),
      rows('SELECT id, name, role, created_at AS "createdAt" FROM users ORDER BY created_at DESC LIMIT 5'),
      rows('SELECT c.id, c.title, c.status, c.created_at AS "createdAt", t.name AS instructor FROM courses c LEFT JOIN users t ON t.id = c.teacher_id ORDER BY c.created_at DESC LIMIT 5'),
      rows('SELECT id, actor_name AS "actorName", action, target_label AS "targetLabel", created_at AS "createdAt" FROM audit_logs ORDER BY created_at DESC LIMIT 6'),
      rows(`SELECT c.id, c.title, c.credits, c.submitted_at AS "submittedAt", t.name AS instructor, k.name AS category, (SELECT count(*)::int FROM lessons l WHERE l.course_id = c.id) AS "lessonCount" FROM courses c LEFT JOIN users t ON t.id = c.teacher_id LEFT JOIN categories k ON k.id = c.category_id WHERE c.status = 'pending' ORDER BY c.submitted_at LIMIT 5`),
    ])
    return { stats, users, enrollments, recentUsers, recentCourses, activity, reviews, period }
  })

  add('GET', 'certificates', certificateRequests)
  add('POST', 'certificates/:id/review', async context => reviewCertificate(context, await context.body(reviewInput)))

  add('GET', 'users', async context => {
    const page = context.page(15)
    const status = context.choice('status', ['active', 'inactive'] as const)
    return paged(await rows<{ total: number }>(`SELECT u.id, u.name, COALESCE(u.email, 'Child profile') AS email, u.role, u.is_active AS "isActive", u.created_at AS "createdAt", u.last_active_at AS "lastActiveAt", u.avatar_file_id AS "avatarFileId", sp.education_level AS "educationLevel", tp.expertise,
      (SELECT count(*)::int FROM enrollments e WHERE e.student_id = u.id AND e.status IN ('active', 'completed')) AS "enrollmentCount",
      (SELECT count(*)::int FROM courses c WHERE c.teacher_id = u.id) AS "courseCount", (SELECT count(*)::int FROM courses c WHERE c.teacher_id = u.id AND c.status = 'approved') AS "publishedCount",
      (SELECT count(DISTINCT e.student_id)::int FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = u.id AND e.status IN ('active', 'completed')) AS "studentCount",
      (SELECT count(*)::int FROM parent_child_links l WHERE l.parent_id = u.id AND l.status = 'approved') AS "childCount", (SELECT count(*)::int FROM parent_child_links l WHERE l.parent_id = u.id AND l.status = 'pending') AS "pendingLinks", count(*) OVER ()::int AS total
      FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE ($1::text IS NULL OR u.name ILIKE $1 OR COALESCE(u.email, 'Child profile') ILIKE $1) AND ($2::text IS NULL OR u.role = $2) AND ($3::text IS NULL OR u.is_active = ($3 = 'active')) ORDER BY u.created_at DESC, u.id LIMIT $4 OFFSET $5`, [like(context.text('q')), context.choice('role', roles), status, page.size, page.offset]), page)
  })
  add('GET', 'users/:id', async context => {
    const user = await one<{ id: string; role: string }>(`SELECT u.id, u.name, u.email, u.username, u.role, u.phone, u.is_active AS "isActive", u.avatar_file_id AS "avatarFileId", u.created_at AS "createdAt", u.last_active_at AS "lastActiveAt", u.onboarding_completed_at AS "onboardedAt", sp.education_level AS "educationLevel", sp.class_group AS "classGroup", tp.biography, tp.expertise, tp.subjects, tp.experience_years AS "experienceYears", tp.qualifications
      FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id LEFT JOIN teacher_profiles tp ON tp.user_id = u.id WHERE u.id = $1`, [context.params.id])
    if (!user) throw notFound('User')
    return {
      user,
      courses: user.role === 'Student' ? await studentCourses(user.id) : user.role === 'Teacher' ? await rows("SELECT c.id, c.title, c.status, (SELECT count(*)::int FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('active', 'completed')) AS \"enrollmentCount\" FROM courses c WHERE c.teacher_id = $1 ORDER BY c.updated_at DESC", [user.id]) : [],
      averages: user.role === 'Student' ? await averages(user.id) : null,
      links: await rows(`SELECT l.id, l.status, l.created_at AS "createdAt", COALESCE(p.name, l.parent_email) AS "parentName", p.id AS "parentId", s.name AS "studentName", s.id AS "studentId", l.student_email AS "studentEmail" FROM parent_child_links l LEFT JOIN users p ON p.id = l.parent_id LEFT JOIN users s ON s.id = l.student_id WHERE l.parent_id = $1 OR l.student_id = $1 ORDER BY l.created_at DESC`, [user.id]),
    }
  })
  // Students cannot change their own class, so moving up a year or fixing a wrong choice is done here.
  add('PUT', 'users/:id/class', async context => {
    const { classGroup } = await context.body(z.object({ classGroup: z.enum(studentGroups, { error: 'Choose a class.' }) }))
    await transaction(async () => {
      const user = await one<{ name: string; previous: string | null }>("SELECT name, (SELECT class_group FROM student_profiles WHERE user_id = u.id) AS previous FROM users u WHERE id = $1 AND role = 'Student' FOR UPDATE", [context.params.id])
      if (!user) throw notFound('Student')
      await run('INSERT INTO student_profiles (user_id, class_group) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET class_group = $2', [context.params.id, classGroup])
      await audit(context.user, 'user.class_changed', { type: 'user', id: context.params.id, label: user.name }, { from: user.previous, to: classGroup })
    })
    return { ok: true }
  })
  add('PUT', 'users/:id/status', async context => {
    const { active } = await context.body(z.object({ active: z.boolean() }))
    if (context.params.id === context.user.id) throw new ApiError(409, 'You cannot deactivate your own account.')
    await transaction(async () => {
      const user = await one<{ name: string }>('UPDATE users SET is_active = $2, updated_at = now() WHERE id = $1 RETURNING name', [context.params.id, active])
      if (!user) throw notFound('User')
      if (!active) await run('DELETE FROM sessions WHERE user_id = $1', [context.params.id])
      await audit(context.user, active ? 'user.activated' : 'user.deactivated', { type: 'user', id: context.params.id, label: user.name })
    })
    return { ok: true }
  })
  // For people who cannot receive reset email. The administrator passes the link on; it works once.
  add('POST', 'users/:id/reset-link', async context => {
    const token = randomToken()
    await transaction(async () => {
      const user = await one<{ name: string; role: string; is_active: boolean; email: string | null }>('SELECT name, role, is_active, email FROM users WHERE id = $1 FOR UPDATE', [context.params.id])
      if (!user) throw notFound('User')
      if (user.role === 'Admin') throw new ApiError(409, 'Administrators change their own password from My account.')
      if (!user.is_active) throw new ApiError(409, 'Activate this account first.')
      if (!user.email) throw new ApiError(409, 'This is a child profile without a sign-in. The parent opens it from their account.')
      await run('DELETE FROM password_reset_tokens WHERE user_id = $1', [context.params.id])
      await run("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '24 hours')", [await hashToken(token), context.params.id])
      await audit(context.user, 'user.reset_link_created', { type: 'user', id: context.params.id, label: user.name })
    })
    return { path: `/reset-password?token=${token}` }
  })
  add('PUT', 'users/:id/role', async context => {
    const { role } = await context.body(z.object({ role: z.enum(roles) }))
    if (context.params.id === context.user.id) throw new ApiError(409, 'You cannot change your own role.')
    await transaction(async () => {
      const user = await one<{ name: string; role: string; courses: number; enrollments: number; links: number }>(`SELECT name, role, (SELECT count(*)::int FROM courses WHERE teacher_id = u.id) AS courses, (SELECT count(*)::int FROM enrollments WHERE student_id = u.id) AS enrollments, (SELECT count(*)::int FROM parent_child_links WHERE status = 'approved' AND u.id IN (parent_id, student_id)) AS links FROM users u WHERE id = $1 FOR UPDATE`, [context.params.id])
      if (!user) throw notFound('User')
      if (user.role === role) return
      if (user.courses || user.enrollments || user.links) throw new ApiError(409, 'This account owns courses, enrollments or family links, so its role cannot change. Create a separate account instead.')
      await run('UPDATE users SET role = $2, onboarding_completed_at = NULL, onboarding_step = 0, updated_at = now() WHERE id = $1', [context.params.id, role])
      if (role === 'Student') await run('INSERT INTO student_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [context.params.id])
      if (role === 'Teacher') await run('INSERT INTO teacher_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [context.params.id])
      await run('DELETE FROM sessions WHERE user_id = $1', [context.params.id])
      await audit(context.user, 'user.role_changed', { type: 'user', id: context.params.id, label: user.name }, { from: user.role, to: role })
    })
    return { ok: true }
  })
  add('DELETE', 'links/:id', async context => {
    await transaction(async () => {
      const link = await one<{ student_email: string }>("UPDATE parent_child_links SET status = 'revoked', responded_at = now() WHERE id = $1 AND status IN ('pending', 'approved') RETURNING student_email", [context.params.id])
      if (!link) throw notFound('Link')
      await audit(context.user, 'family_link.revoked', { type: 'family_link', id: context.params.id, label: link.student_email })
    })
    return { ok: true }
  })

  add('GET', 'courses', async context => {
    const page = context.page(15)
    return paged(await rows<{ total: number }>(`SELECT c.id, c.title, c.status, c.credits, c.price_cents AS "priceCents", k.name AS category, t.name AS instructor, c.submitted_at AS "submittedAt", c.updated_at AS "updatedAt", (SELECT count(*)::int FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('active', 'completed')) AS "enrollmentCount", (SELECT count(*)::int FROM lessons l WHERE l.course_id = c.id) AS "lessonCount", count(*) OVER ()::int AS total
      FROM courses c LEFT JOIN categories k ON k.id = c.category_id LEFT JOIN users t ON t.id = c.teacher_id WHERE ($1::text IS NULL OR c.title ILIKE $1 OR t.name ILIKE $1) AND ($2::text IS NULL OR c.status = $2) AND ($3::uuid IS NULL OR c.category_id = $3) ORDER BY CASE WHEN $2 = 'pending' THEN c.submitted_at END, c.updated_at DESC, c.id LIMIT $4 OFFSET $5`,
    [like(context.text('q')), context.choice('status', ['draft', 'pending', 'changes_requested', 'approved', 'rejected', 'archived']), context.uuid('category'), page.size, page.offset]), page)
  })
  add('GET', 'courses/:id', async context => {
    const review = await one(`SELECT c.review_note AS note, c.reviewed_at AS "reviewedAt", r.name AS reviewer, t.id AS "teacherId", t.name AS "teacherName", t.email AS "teacherEmail", p.biography, p.qualifications FROM courses c LEFT JOIN users r ON r.id = c.reviewed_by LEFT JOIN users t ON t.id = c.teacher_id LEFT JOIN teacher_profiles p ON p.user_id = t.id WHERE c.id = $1`, [context.params.id])
    if (!review) throw notFound('Course')
    return { ...await builderCourse(context.params.id), review, history: await rows(`SELECT id, actor_name AS "actorName", action, detail, created_at AS "createdAt" FROM audit_logs WHERE target_type = 'course' AND target_id = $1 ORDER BY created_at DESC LIMIT 20`, [context.params.id]) }
  })
  add('POST', 'courses/:id/review', async context => {
    const input = await context.body(z.object({ decision: z.enum(['approve', 'reject', 'request_changes']), note: field.optionalText('Note', 2000), credits: creditValue.optional() }))
    if (input.decision !== 'approve' && input.note.length < 5) throw new ApiError(400, 'Explain the decision so the teacher knows what to do.', { note: 'Explain the decision so the teacher knows what to do.' })
    const issues = input.decision === 'approve' ? (await publishingIssues(context.params.id).catch(() => { throw notFound('Course') })).issues : []
    if (issues.length) throw new ApiError(409, `This course is not ready: ${issues.map(issue => issue.text).join(' ')}`)
    const status = { approve: 'approved', reject: 'rejected', request_changes: 'changes_requested' }[input.decision]
    await transaction(async () => {
      const course = await one<{ title: string; teacher_id: string | null }>(`UPDATE courses SET status = $2, review_note = NULLIF($3, ''), reviewed_by = $4, reviewed_at = now(), published_at = CASE WHEN $2 = 'approved' THEN COALESCE(published_at, now()) ELSE published_at END, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING title, teacher_id`, [context.params.id, status, input.note, context.user.id])
      if (!course) throw new ApiError(409, 'This course is no longer waiting for review.')
      // The administrator decides what a course is worth. Without a new figure, the course keeps the one it has.
      if (input.decision === 'approve' && input.credits) await run('UPDATE courses SET credits = $2 WHERE id = $1', [context.params.id, input.credits])
      const action = { approve: 'approved', reject: 'rejected', request_changes: 'changes_requested' }[input.decision]
      await audit(context.user, `course.${action}`, { type: 'course', id: context.params.id, label: course.title }, input.note ? { note: input.note } : {})
      if (course.teacher_id) await notify([course.teacher_id], { type: 'course', title: { approve: 'Course approved', reject: 'Course denied', request_changes: 'Changes requested' }[input.decision], body: `${course.title}${input.note ? `: ${input.note}` : ' is now live.'}`, link: `/teacher/courses/${context.params.id}` })
    })
    return { status }
  })
  add('PUT', 'courses/:id/credits', async context => {
    const { credits } = await context.body(z.object({ credits: creditValue }))
    // Students who already finished keep the credits they earned then.
    const course = await one<{ title: string }>('UPDATE courses SET credits = $2, updated_at = now() WHERE id = $1 RETURNING title', [context.params.id, credits])
    if (!course) throw notFound('Course')
    await audit(context.user, 'course.credits', { type: 'course', id: context.params.id, label: course.title }, { credits })
    return { ok: true }
  })
  add('POST', 'courses/:id/status', async context => {
    const { action } = await context.body(z.object({ action: z.enum(['unpublish', 'archive', 'restore']) }))
    const [status, from] = { unpublish: ['draft', ['approved']], archive: ['archived', ['draft', 'pending', 'changes_requested', 'approved', 'rejected']], restore: ['draft', ['archived']] }[action] as [string, string[]]
    await transaction(async () => {
      const course = await one<{ title: string; teacher_id: string | null }>('UPDATE courses SET status = $2, updated_at = now() WHERE id = $1 AND status = ANY($3) RETURNING title, teacher_id', [context.params.id, status, from])
      if (!course) throw new ApiError(409, 'That action is not available for this course right now.')
      await audit(context.user, `course.${{ unpublish: 'unpublished', archive: 'archived', restore: 'restored' }[action]}`, { type: 'course', id: context.params.id, label: course.title })
      if (course.teacher_id) await notify([course.teacher_id], { type: 'course', title: 'Course status changed', body: `An administrator moved ${course.title} to ${status}.`, link: `/teacher/courses/${context.params.id}` })
    })
    return { status }
  })
  add('DELETE', 'courses/:id', async context => {
    await transaction(async () => {
      if (await one('SELECT 1 FROM program_courses WHERE course_id = $1', [context.params.id])) throw new ApiError(409, 'This course is part of a program. Remove it from the program first.')
      const course = await one<{ title: string }>('DELETE FROM courses c WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id) RETURNING title', [context.params.id])
      if (!course) throw new ApiError(409, 'This course has enrollment records or no longer exists. Archive it instead so student history is kept.')
      await audit(context.user, 'course.deleted', { type: 'course', id: context.params.id, label: course.title })
    })
    return { ok: true }
  })

  add('GET', 'categories', async () => ({ categories: await rows(`SELECT k.id, k.name, k.description, k.extracurricular, (SELECT count(*)::int FROM courses c WHERE c.category_id = k.id) AS "courseCount", COALESCE((SELECT json_agg(json_build_object('id', s.id, 'name', s.name, 'courseCount', (SELECT count(*) FROM courses c WHERE c.subject_id = s.id)) ORDER BY s.name) FROM subjects s WHERE s.category_id = k.id), '[]') AS subjects FROM categories k ORDER BY k.name`) }))
  add('POST', 'categories', async context => {
    const input = await context.body(categoryInput)
    return transaction(async () => {
      const category = await one<{ id: string }>('INSERT INTO categories (name, description, extracurricular) VALUES ($1, $2, $3) RETURNING id', [input.name, input.description, input.extracurricular ?? false]).catch(uniqueName)
      await audit(context.user, 'category.created', { type: 'category', id: category!.id, label: input.name })
      return { category }
    })
  })
  add('PUT', 'categories/:id', async context => {
    const input = await context.body(categoryInput)
    await transaction(async () => {
      if (!await run('UPDATE categories SET name = $2, description = $3, extracurricular = COALESCE($4, extracurricular) WHERE id = $1', [context.params.id, input.name, input.description, input.extracurricular ?? null]).catch(uniqueName)) throw notFound('Category')
      await audit(context.user, 'category.updated', { type: 'category', id: context.params.id, label: input.name })
    })
    return { ok: true }
  })
  add('POST', 'categories/:id/delete', async context => {
    const { moveTo } = await context.body(z.object({ moveTo: field.id.nullable().default(null) }))
    await transaction(async () => {
      const category = await one<{ name: string; courses: number }>('SELECT name, (SELECT count(*)::int FROM courses WHERE category_id = k.id) AS courses FROM categories k WHERE id = $1 FOR UPDATE', [context.params.id])
      if (!category) throw notFound('Category')
      if (category.courses) {
        if (!moveTo || moveTo === context.params.id || !await one('SELECT 1 FROM categories WHERE id = $1', [moveTo])) throw new ApiError(409, 'Choose another category for the courses in this one.', { moveTo: 'Choose another category for the courses in this one.' })
        await run('UPDATE courses SET category_id = $2, subject_id = NULL WHERE category_id = $1', [context.params.id, moveTo])
      }
      await run('DELETE FROM categories WHERE id = $1', [context.params.id])
      await audit(context.user, 'category.deleted', { type: 'category', id: context.params.id, label: category.name }, { movedCourses: category.courses })
    })
    return { ok: true }
  })
  add('POST', 'categories/:id/subjects', async context => {
    const { name } = await context.body(z.object({ name: field.text('Subject name', 60, 2) }))
    if (!await one('SELECT 1 FROM categories WHERE id = $1', [context.params.id])) throw notFound('Category')
    return { subject: await one('INSERT INTO subjects (category_id, name) VALUES ($1, $2) RETURNING id', [context.params.id, name]).catch(uniqueName) }
  })
  add('PUT', 'subjects/:id', async context => {
    const { name } = await context.body(z.object({ name: field.text('Subject name', 60, 2) }))
    if (!await run('UPDATE subjects SET name = $2 WHERE id = $1', [context.params.id, name]).catch(uniqueName)) throw notFound('Subject')
    return { ok: true }
  })
  add('DELETE', 'subjects/:id', async context => {
    if (!await run('DELETE FROM subjects s WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM courses c WHERE c.subject_id = s.id)', [context.params.id])) throw new ApiError(409, 'Courses still use this subject.')
    return { ok: true }
  })

  add('GET', 'programs', async () => ({
    programs: await rows(`SELECT p.id, p.title, p.description, p.level, p.student_group AS "studentGroup", p.published, (SELECT count(*)::int FROM program_enrollments m WHERE m.program_id = p.id) AS "studentCount",
      COALESCE(sum(c.credits), 0)::int AS credits, COALESCE(json_agg(json_build_object('id', c.id, 'title', c.title) ORDER BY pc.position) FILTER (WHERE c.id IS NOT NULL), '[]') AS courses
      FROM programs p LEFT JOIN program_courses pc ON pc.program_id = p.id LEFT JOIN courses c ON c.id = pc.course_id GROUP BY p.id ORDER BY array_position(ARRAY['preprimary', 'school', 'intermediate', 'diploma'], p.level), p.title`),
    courses: await rows("SELECT id, title, credits, student_group AS \"studentGroup\" FROM courses WHERE status = 'approved' ORDER BY lower(title)"),
  }))
  const saveProgram = async (context: Context, id: string | null) => {
    const input = await context.body(programInput)
    const courseIds = [...new Set(input.courseIds)]
    return transaction(async () => {
      let joined = false
      if (id) {
        if (!await one('SELECT 1 FROM programs WHERE id = $1 FOR UPDATE', [id])) throw notFound('Program')
        const current = (await rows<{ course_id: string }>('SELECT course_id FROM program_courses WHERE program_id = $1', [id])).map(row => row.course_id)
        joined = Boolean(await one('SELECT 1 FROM program_enrollments WHERE program_id = $1', [id]))
        // Students joined for a fixed list, so it cannot change under them.
        if (joined && (current.length !== courseIds.length || courseIds.some(courseId => !current.includes(courseId)))) throw new ApiError(409, 'Students have joined this program, so its courses cannot change. Create a new program instead.', { courseIds: 'Students have joined this program, so its courses cannot change.' })
      }
      if (!joined && (await rows("SELECT 1 FROM courses WHERE id = ANY($1::uuid[]) AND status = 'approved'", [courseIds])).length !== courseIds.length) throw new ApiError(400, 'Every course in a program must be published.', { courseIds: 'Every course in a program must be published.' })
      const values = [input.title, input.description, input.level, input.published, input.studentGroup]
      const programId = id ?? (await one<{ id: string }>('INSERT INTO programs (title, description, level, published, student_group) VALUES ($1, $2, $3, $4, $5) RETURNING id', values).catch(uniqueName))!.id
      if (id) await run('UPDATE programs SET title = $2, description = $3, level = $4, published = $5, student_group = $6 WHERE id = $1', [id, ...values]).catch(uniqueName)
      if (!joined) {
        await run('DELETE FROM program_courses WHERE program_id = $1', [programId])
        await run('INSERT INTO program_courses (program_id, course_id, position) SELECT $1, x.id, x.position FROM unnest($2::uuid[]) WITH ORDINALITY AS x(id, position)', [programId, courseIds])
      }
      await audit(context.user, id ? 'program.updated' : 'program.created', { type: 'program', id: programId, label: input.title })
      return { id: programId }
    })
  }
  add('POST', 'programs', async context => saveProgram(context, null))
  add('PUT', 'programs/:id', async context => saveProgram(context, context.params.id))
  add('DELETE', 'programs/:id', async context => {
    await transaction(async () => {
      const program = await one<{ title: string; joined: boolean }>('SELECT title, EXISTS (SELECT 1 FROM program_enrollments WHERE program_id = p.id) AS joined FROM programs p WHERE id = $1 FOR UPDATE', [context.params.id])
      if (!program) throw notFound('Program')
      if (program.joined) throw new ApiError(409, 'Students have joined this program. Unpublish it instead so their records are kept.')
      await run('DELETE FROM programs WHERE id = $1', [context.params.id])
      await audit(context.user, 'program.deleted', { type: 'program', id: context.params.id, label: program.title })
    })
    return { ok: true }
  })

  add('GET', 'enrollments', async context => {
    const page = context.page(15)
    return paged(await rows<{ total: number }>(`SELECT e.id, e.status, e.payment_status AS "paymentStatus", e.created_at AS "createdAt", e.completed_at AS "completedAt", u.id AS "studentId", u.name AS "studentName", COALESCE(u.email, 'Child profile') AS "studentEmail", c.id AS "courseId", c.title AS "courseTitle", c.price_cents AS "priceCents", t.name AS instructor, count(*) OVER ()::int AS total
      FROM enrollments e JOIN users u ON u.id = e.student_id JOIN courses c ON c.id = e.course_id LEFT JOIN users t ON t.id = c.teacher_id WHERE ($1::text IS NULL OR u.name ILIKE $1 OR COALESCE(u.email, 'Child profile') ILIKE $1 OR c.title ILIKE $1) AND ($2::text IS NULL OR e.status = $2) AND ($3::uuid IS NULL OR c.id = $3) ORDER BY e.created_at DESC, e.id LIMIT $4 OFFSET $5`,
    [like(context.text('q')), context.choice('status', ['pending', 'active', 'completed', 'cancelled']), context.uuid('course'), page.size, page.offset]), page)
  })
  add('PUT', 'enrollments/:id', async context => {
    const { action } = await context.body(z.object({ action: z.enum(['confirm', 'cancel', 'reinstate']) }))
    await transaction(async () => {
      const item = await one<{ student_id: string; student: string; course_id: string; title: string; status: string; payment_status: string; teacher_id: string | null }>('SELECT e.student_id, u.name AS student, e.course_id, c.title, e.status, e.payment_status, c.teacher_id FROM enrollments e JOIN users u ON u.id = e.student_id JOIN courses c ON c.id = e.course_id WHERE e.id = $1 FOR UPDATE OF e', [context.params.id])
      if (!item) throw notFound('Enrollment')
      if (!{ confirm: ['pending'], cancel: ['pending', 'active'], reinstate: ['cancelled'] }[action].includes(item.status)) throw new ApiError(409, 'That action is not available for this enrollment.')
      const status = action === 'cancel' ? 'cancelled' : action === 'reinstate' && item.payment_status !== 'paid' ? 'pending' : 'active'
      await run("UPDATE enrollments SET status = $2, payment_status = CASE WHEN $3 THEN 'paid' ELSE payment_status END WHERE id = $1", [context.params.id, status, action === 'confirm'])
      await audit(context.user, `enrollment.${{ confirm: 'payment_confirmed', cancel: 'cancelled', reinstate: 'reinstated' }[action]}`, { type: 'enrollment', id: context.params.id, label: `${item.student} – ${item.title}` })
      await notify([item.student_id], { type: 'course', title: status === 'active' ? `You can start ${item.title}` : status === 'pending' ? `${item.title} is awaiting payment confirmation` : `Enrollment cancelled: ${item.title}`, body: status === 'active' ? 'Your enrollment is confirmed.' : 'Contact support if you have a question about this change.', link: status === 'active' ? `/student/courses/${item.course_id}` : '/student/learning' })
      if (action === 'confirm') {
        if (item.teacher_id) await notify([item.teacher_id], { type: 'enrollment', title: 'New enrollment', body: `${item.student} joined ${item.title}.`, link: `/teacher/students?course=${item.course_id}` })
        await notifyParents(item.student_id, { type: 'course', title: 'New course', body: `${item.student} enrolled in ${item.title}.`, link: `/parent/progress?child=${item.student_id}` })
      }
    })
    return { ok: true }
  })

  add('GET', 'analytics', async context => {
    const period = range(context)
    const bounds = [period.from, period.to]
    const [totals, users, enrollments, completions, popular, categories, engagement] = await Promise.all([
      one(`SELECT (SELECT count(*)::int FROM users WHERE created_at >= $1::date AND created_at < $2::date + 1) AS "newUsers", (SELECT count(DISTINCT student_id)::int FROM learning_activity WHERE day BETWEEN $1::date AND $2::date) AS "activeStudents", (SELECT count(*)::int FROM enrollments WHERE created_at >= $1::date AND created_at < $2::date + 1 AND status <> 'cancelled') AS enrollments,
        (SELECT round(100.0 * count(*) FILTER (WHERE status = 'completed') / NULLIF(count(*), 0))::int FROM enrollments WHERE created_at >= $1::date AND created_at < $2::date + 1 AND status IN ('active', 'completed')) AS "completionRate"`, bounds),
      series('users', period), series('enrollments', period, "x.status <> 'cancelled'"), series('(SELECT issued_at AS created_at FROM certificates)', period),
      rows(`SELECT c.title AS label, count(*)::int AS value FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.created_at >= $1::date AND e.created_at < $2::date + 1 AND e.status <> 'cancelled' GROUP BY c.id ORDER BY 2 DESC, 1 LIMIT 8`, bounds),
      rows(`SELECT k.name AS label, count(c.id)::int AS value FROM categories k JOIN courses c ON c.category_id = k.id AND c.status = 'approved' GROUP BY k.id ORDER BY 2 DESC, 1`),
      rows(`SELECT 'Students who learned' AS label, (SELECT count(DISTINCT student_id)::int FROM learning_activity WHERE day BETWEEN $1::date AND $2::date) AS value, (SELECT count(*)::int FROM users WHERE role = 'Student' AND is_active) AS total
        UNION ALL SELECT 'Teachers who reviewed or published work', (SELECT count(DISTINCT x.id)::int FROM (SELECT graded_by AS id FROM assignment_submissions WHERE graded_at >= $1::date AND graded_at < $2::date + 1 UNION SELECT c.teacher_id FROM courses c JOIN assignments a ON a.course_id = c.id WHERE a.published_at >= $1::date AND a.published_at < $2::date + 1 UNION SELECT c.teacher_id FROM courses c JOIN quizzes q ON q.course_id = c.id WHERE q.published_at >= $1::date AND q.published_at < $2::date + 1 UNION SELECT teacher_id FROM courses WHERE published_at >= $1::date AND published_at < $2::date + 1) x WHERE x.id IS NOT NULL), (SELECT count(*)::int FROM users WHERE role = 'Teacher' AND is_active)
        UNION ALL SELECT 'Parents linked to a child', (SELECT count(DISTINCT parent_id)::int FROM parent_child_links WHERE status = 'approved'), (SELECT count(*)::int FROM users WHERE role = 'Parent' AND is_active)`, bounds),
    ])
    return { period, totals, users, enrollments, completions, popular, categories, engagement }
  })

  add('GET', 'reports/:name', async context => {
    const report = Object.hasOwn(reports, context.params.name) ? reports[context.params.name] : null
    if (!report) throw notFound('Report')
    const period = range(context)
    const data = await rows(`SELECT * FROM (${report.sql}) r LIMIT 10001`, [period.from, period.to, report.filters.includes('role') ? context.choice('role', roles) : null, report.filters.includes('course') ? context.uuid('course') : null])
    if (context.search.get('format') === 'csv') {
      const columns = Object.keys(data[0] ?? {})
      await audit(context.user, 'report.exported', { type: 'report', id: context.params.name, label: report.title }, { from: period.from, to: period.to, rows: Math.min(data.length, 10_000) })
      return new Response(`\uFEFF${[columns.map(csvCell).join(','), ...data.slice(0, 10_000).map(row => columns.map(column => csvCell(row[column])).join(','))].join('\r\n')}`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${context.params.name}-${period.from}-to-${period.to}.csv"`, 'cache-control': 'no-store' } })
    }
    return { title: report.title, filters: report.filters, period, total: Math.min(data.length, 10_000), truncated: data.length > 10_000, rows: data.slice(0, 100) }
  })

  add('GET', 'announcements', async () => ({ announcements: await rows(`SELECT a.id, a.title, a.body, a.audience, a.created_at AS "createdAt", a.updated_at AS "updatedAt", u.name AS author FROM announcements a LEFT JOIN users u ON u.id = a.author_id WHERE a.course_id IS NULL ORDER BY a.created_at DESC`) }))
  add('POST', 'announcements', async context => {
    const input = await context.body(announcementInput)
    return transaction(async () => {
      const announcement = await one<{ id: string }>('INSERT INTO announcements (author_id, audience, title, body) VALUES ($1, $2, $3, $4) RETURNING id', [context.user.id, input.audience, input.title, input.body])
      for (const role of ['Student', 'Teacher', 'Parent'] as const) {
        if (input.audience !== 'All' && input.audience !== role) continue
        const people = await rows<{ id: string }>('SELECT id FROM users WHERE role = $1 AND is_active', [role])
        await notify(people.map(person => person.id), { type: 'announcement', title: input.title, body: input.body, link: `/${role.toLowerCase()}/announcements` })
      }
      await audit(context.user, 'announcement.published', { type: 'announcement', id: announcement!.id, label: input.title }, { audience: input.audience })
      return { announcement }
    })
  })
  add('PUT', 'announcements/:id', async context => {
    const input = await context.body(announcementInput)
    await transaction(async () => {
      if (!await run('UPDATE announcements SET title = $2, body = $3, audience = $4, updated_at = now() WHERE id = $1 AND course_id IS NULL', [context.params.id, input.title, input.body, input.audience])) throw notFound('Announcement')
      await audit(context.user, 'announcement.updated', { type: 'announcement', id: context.params.id, label: input.title })
    })
    return { ok: true }
  })
  add('DELETE', 'announcements/:id', async context => {
    await transaction(async () => {
      const item = await one<{ title: string }>('DELETE FROM announcements WHERE id = $1 AND course_id IS NULL RETURNING title', [context.params.id])
      if (!item) throw notFound('Announcement')
      await audit(context.user, 'announcement.deleted', { type: 'announcement', id: context.params.id, label: item.title })
    })
    return { ok: true }
  })

  add('GET', 'audit-logs', async context => {
    const page = context.page(20)
    return { ...paged(await rows<{ total: number }>(`SELECT id, actor_name AS "actorName", action, target_type AS "targetType", target_label AS "targetLabel", detail, created_at AS "createdAt", count(*) OVER ()::int AS total FROM audit_logs WHERE ($1::text IS NULL OR actor_name ILIKE $1 OR target_label ILIKE $1) AND ($2::text IS NULL OR target_type = $2) AND ($3::date IS NULL OR created_at >= $3::date) AND ($4::date IS NULL OR created_at < $4::date + 1) ORDER BY created_at DESC, id LIMIT $5 OFFSET $6`,
      [like(context.text('q')), context.text('type'), context.date('from'), context.date('to'), page.size, page.offset]), page), types: (await rows<{ type: string }>('SELECT DISTINCT target_type AS type FROM audit_logs ORDER BY 1')).map(row => row.type) }
  })

  add('GET', 'settings', async () => ({ settings: await getSettings() }))
  add('PUT', 'settings', async context => {
    const input = await context.body(settingsInput)
    const before = await getSettings()
    if (input.logoFileId !== before.logoFileId) await assertOwnFile(context.user, input.logoFileId, 'branding')
    const changed = (Object.keys(input) as Array<keyof typeof input>).filter(key => JSON.stringify(input[key]) !== JSON.stringify(before[key]))
    if (changed.length) await transaction(async () => {
      for (const key of changed) await run('INSERT INTO platform_settings (key, value, updated_by) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value = $2, updated_by = $3, updated_at = now()', [key, JSON.stringify(input[key]), context.user.id])
      await audit(context.user, 'settings.updated', { type: 'settings', label: changed.join(', ') }, Object.fromEntries(changed.map(key => [key, { from: before[key], to: input[key] }])))
    })
    return { settings: await getSettings() }
  })

  add('GET', 'support', async context => {
    const page = context.page(15)
    return paged(await rows<{ total: number }>(`SELECT id, name, email, subject, message, status, created_at AS "createdAt", count(*) OVER ()::int AS total FROM contact_requests WHERE ($1::text IS NULL OR status = $1) ORDER BY created_at DESC, id LIMIT $2 OFFSET $3`, [context.choice('status', ['open', 'resolved']), page.size, page.offset]), page)
  })
  add('PUT', 'support/:id', async context => {
    const { status } = await context.body(z.object({ status: z.enum(['open', 'resolved']) }))
    if (!await run('UPDATE contact_requests SET status = $2 WHERE id = $1', [context.params.id, status])) throw notFound('Request')
    return { ok: true }
  })
}
