import { z } from 'zod'
import { classLabel, studentGroups } from '../../lib/models'
import { cancelSession, liveInput, scheduleSession, teacherSessions } from '../live'
import { reportInput, saveReportCard, teacherReportCards } from '../report-cards'
import { one, rows, run, transaction } from '../db'
import { ApiError, field, like, notFound, paged, type Context, type Router, isUuid } from '../http'
import { adminIds, assertOwnFile, courseStudentIds, getSettings, notify, notifyParents, ownedCourse, parentIds } from '../services'
import { evaluateCompletion } from '../progress'
import { studentAssignments, studentCourses, studentQuizzes, studentResults } from '../academic'

const courseInput = z.object({
  title: field.text('Course title', 150, 3), description: field.optionalText('Description', 5000), categoryId: field.id.nullable().default(null), subjectId: field.id.nullable().default(null),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']).nullable().default(null), durationMinutes: z.number().int().min(1, 'Enter a duration above zero.').max(100_000).nullable().default(null),
  thumbnailFileId: field.id.nullable().default(null), priceCents: z.number().int().min(0, 'Enter a price of zero or more.').max(100_000_000).default(0),
  objectives: z.array(field.text('Objective', 300)).max(20, 'Use 20 objectives or fewer.').default([]), prerequisites: field.optionalText('Prerequisites', 2000),
  studentGroup: z.enum(['All', ...studentGroups]).default('All'),
  visibility: z.enum(['public', 'unlisted']).default('public'), enrollmentOpen: z.boolean().default(true), sequentialLessons: z.boolean().default(false), requireAssessments: z.boolean().default(false),
})
const moduleInput = z.object({ title: field.text('Module title', 150), description: field.optionalText('Description', 2000) })
const lessonInput = z.object({
  title: field.text('Lesson title', 150), description: field.optionalText('Description', 2000), contentType: z.enum(['text', 'video', 'document', 'link']), body: field.optionalText('Lesson text', 100_000),
  url: field.link.nullable().default(null), fileId: field.id.nullable().default(null), durationMinutes: z.number().int().min(1).max(10_000).nullable().default(null),
  resources: z.array(z.object({ title: field.text('Resource title', 150), url: field.link.nullable().default(null), fileId: field.id.nullable().default(null) }).refine(item => item.url || item.fileId, 'Add a link or a file to each resource.')).max(30).default([]),
})
const assignmentInput = z.object({
  courseId: field.id, title: field.text('Title', 150, 3), description: field.optionalText('Description', 2000), instructions: field.optionalText('Instructions', 20_000), totalMarks: z.number({ error: 'Enter the total marks.' }).int('Use whole marks.').min(1, 'Use at least 1 mark.').max(1000, 'Use 1000 marks or fewer.'),
  dueAt: field.dueDate, submissionType: z.enum(['text', 'file', 'both']), allowLate: z.boolean(), allowResubmit: z.boolean(), attachmentFileId: field.id.nullable().default(null), status: z.enum(['draft', 'published']),
})
const quizInput = z.object({
  courseId: field.id, title: field.text('Title', 150, 3), description: field.optionalText('Description', 5000), dueAt: field.dueDate,
  timeLimitMinutes: z.number().int().min(1, 'Use at least 1 minute.').max(600).nullable().default(null), maxAttempts: z.number().int().min(1, 'Allow at least 1 attempt.').max(100).nullable().default(null),
  passingPercent: z.number().int().min(1, 'Use 1 to 100.').max(100, 'Use 1 to 100.'), shuffle: z.boolean(), showAnswers: z.boolean(), status: z.enum(['draft', 'published']),
  questions: z.array(z.object({
    prompt: field.text('Question', 2000), explanation: field.optionalText('Explanation', 2000), marks: z.number().int().min(1, 'Use at least 1 mark.').max(100),
    options: z.array(z.object({ label: field.text('Option', 500), isCorrect: z.boolean() })).min(2, 'Give each question at least 2 options.').max(10, 'Use 10 options or fewer.').refine(options => options.some(option => option.isCorrect), 'Mark at least one correct option for each question.'),
  })).max(200),
})
const announcementInput = z.object({ courseId: field.id, title: field.text('Title', 150, 3), body: field.text('Message', 5000, 3) })

async function ownedModule(context: Context) {
  const unit = await one<{ id: string; course_id: string }>('SELECT m.id, m.course_id FROM course_modules m JOIN courses c ON c.id = m.course_id WHERE m.id = $1 AND c.teacher_id = $2', [context.params.id, context.user.id])
  if (!unit) throw notFound('Module')
  return unit
}
async function ownedLesson(context: Context) {
  const lesson = await one<{ id: string; course_id: string; file_id: string | null }>('SELECT l.id, l.course_id, l.file_id FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = $1 AND c.teacher_id = $2', [context.params.id, context.user.id])
  if (!lesson) throw notFound('Lesson')
  return lesson
}
async function ownedAssignment(context: Context, id = context.params.id) {
  const item = await one<{ id: string; course_id: string; title: string; total_marks: number; status: string; due_at: Date | null; submissions: number }>('SELECT a.id, a.course_id, a.title, a.total_marks, a.status, a.due_at, (SELECT count(*)::int FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submissions FROM assignments a JOIN courses c ON c.id = a.course_id WHERE a.id = $1 AND c.teacher_id = $2', [id, context.user.id])
  if (!item) throw notFound('Assignment')
  return item
}
async function ownedQuiz(context: Context) {
  const item = await one<{ id: string; course_id: string; title: string; status: string; due_at: Date | null; attempts: number }>('SELECT q.id, q.course_id, q.title, q.status, q.due_at, (SELECT count(*)::int FROM quiz_attempts a WHERE a.quiz_id = q.id) AS attempts FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = $1 AND c.teacher_id = $2', [context.params.id, context.user.id])
  if (!item) throw notFound('Quiz')
  return item
}

function checkDeadline(dueAt: string | null, previous?: Date | null) {
  if (dueAt && new Date(dueAt).getTime() <= Date.now() && new Date(dueAt).getTime() !== previous?.getTime()) throw new ApiError(400, 'Choose a deadline in the future.', { dueAt: 'Choose a deadline in the future.' })
}
async function checkLesson(context: Context, input: z.infer<typeof lessonInput>) {
  if (input.contentType === 'text' && !input.body) throw new ApiError(400, 'Write the lesson text.', { body: 'Write the lesson text.' })
  if ((input.contentType === 'video' || input.contentType === 'link') && !input.url) throw new ApiError(400, 'Add the link for this lesson.', { url: 'Add the link for this lesson.' })
  if (input.contentType === 'document' && !input.fileId) throw new ApiError(400, 'Upload the document for this lesson.', { fileId: 'Upload the document for this lesson.' })
  for (const fileId of [input.fileId, ...input.resources.map(item => item.fileId)]) await assertOwnFile(context.user, fileId, 'course')
}
async function saveResources(lessonId: string, resources: z.infer<typeof lessonInput>['resources']) {
  // Unchanged resources keep their row so students keep their bookmarks.
  const existing = await rows<{ id: string; title: string; url: string | null; file_id: string | null }>('SELECT id, title, url, file_id FROM lesson_resources WHERE lesson_id = $1', [lessonId])
  const kept = new Set<string>()
  for (const item of resources) {
    const match = existing.find(row => !kept.has(row.id) && row.url === item.url && row.file_id === item.fileId)
    if (match) { kept.add(match.id); await run('UPDATE lesson_resources SET title = $2 WHERE id = $1', [match.id, item.title]) }
    else await run('INSERT INTO lesson_resources (lesson_id, title, url, file_id) VALUES ($1, $2, $3, $4)', [lessonId, item.title, item.url, item.fileId])
  }
  await run('DELETE FROM lesson_resources WHERE id = ANY($1::uuid[])', [existing.filter(row => !kept.has(row.id)).map(row => row.id)])
}
const touchCourse = (id: string) => run('UPDATE courses SET updated_at = now() WHERE id = $1', [id])

export async function publishingIssues(courseId: string) {
  const course = await one<{ description: string; category_id: string | null; difficulty: string | null; duration_minutes: number | null; objectives: string[]; modules: number; lessons: number; empty: number }>(`SELECT description, category_id, difficulty, duration_minutes, objectives,
    (SELECT count(*)::int FROM course_modules WHERE course_id = c.id) AS modules, (SELECT count(*)::int FROM lessons WHERE course_id = c.id) AS lessons,
    (SELECT count(*)::int FROM course_modules m WHERE m.course_id = c.id AND NOT EXISTS (SELECT 1 FROM lessons l WHERE l.module_id = m.id)) AS empty FROM courses c WHERE id = $1`, [courseId])
  const list = (...items: Array<[boolean, string, string]>) => items.filter(([missing]) => missing).map(([, text, step]) => ({ text, step }))
  return {
    issues: list([course!.description.length < 30, 'Write a description of at least 30 characters.', 'details'], [!course!.category_id, 'Choose a category.', 'details'], [!course!.lessons, 'Add at least one lesson.', 'curriculum'],
      [Boolean(course!.lessons && course!.empty), 'Add a lesson to every module, or remove empty modules.', 'curriculum']),
    tips: list([!course!.difficulty, 'Choose a difficulty level.', 'details'], [!course!.duration_minutes, 'Add an estimated duration.', 'details'], [!course!.objectives.length, 'List what students will learn.', 'details']),
  }
}

export async function builderCourse(courseId: string) {
  const course = await one(`SELECT c.id, c.title, c.description, c.category_id AS "categoryId", c.subject_id AS "subjectId", c.difficulty, c.duration_minutes AS "durationMinutes", c.thumbnail_file_id AS "thumbnailFileId", c.price_cents AS "priceCents", c.credits, c.student_group AS "studentGroup", c.objectives, c.prerequisites, c.visibility,
    c.enrollment_open AS "enrollmentOpen", c.sequential_lessons AS "sequentialLessons", c.require_assessments AS "requireAssessments", c.status, c.review_note AS "reviewNote", c.submitted_at AS "submittedAt", c.updated_at AS "updatedAt", k.name AS category, t.name AS instructor,
    (SELECT count(*)::int FROM enrollments WHERE course_id = c.id) AS "enrollmentCount" FROM courses c LEFT JOIN categories k ON k.id = c.category_id LEFT JOIN users t ON t.id = c.teacher_id WHERE c.id = $1`, [courseId])
  const modules = await rows<{ id: string }>('SELECT id, title, description FROM course_modules WHERE course_id = $1 ORDER BY position, created_at', [courseId])
  const lessons = await rows<{ moduleId: string }>(`SELECT l.id, l.module_id AS "moduleId", l.title, l.description, l.content_type AS "contentType", l.body, l.url, l.file_id AS "fileId", f.name AS "fileName", l.duration_minutes AS "durationMinutes",
    COALESCE((SELECT json_agg(json_build_object('title', r.title, 'url', r.url, 'fileId', r.file_id, 'fileName', rf.name) ORDER BY r.created_at) FROM lesson_resources r LEFT JOIN files rf ON rf.id = r.file_id WHERE r.lesson_id = l.id), '[]') AS resources
    FROM lessons l LEFT JOIN files f ON f.id = l.file_id WHERE l.course_id = $1 ORDER BY l.position, l.created_at`, [courseId])
  const [assignments, quizzes, checks] = await Promise.all([
    rows('SELECT id, title, status, total_marks AS "totalMarks", due_at AS "dueAt" FROM assignments WHERE course_id = $1 ORDER BY created_at', [courseId]),
    rows('SELECT id, title, status, due_at AS "dueAt", (SELECT count(*)::int FROM quiz_questions WHERE quiz_id = quizzes.id) AS "questionCount" FROM quizzes WHERE course_id = $1 ORDER BY created_at', [courseId]), publishingIssues(courseId),
  ])
  return { course, modules: modules.map(module => ({ ...module, lessons: lessons.filter(lesson => lesson.moduleId === module.id) })), assignments, quizzes, ...checks }
}

async function announceWork(kind: 'assignment' | 'quiz', id: string, courseId: string, title: string) {
  await notify(await courseStudentIds(courseId), { type: kind, title: `New ${kind}: ${title}`, body: `A new ${kind} is available in your course.`, link: `/student/${kind === 'quiz' ? 'quizzes' : 'assignments'}/${id}` })
}
async function saveQuestions(quizId: string, questions: z.infer<typeof quizInput>['questions']) {
  await run('DELETE FROM quiz_questions WHERE quiz_id = $1', [quizId])
  for (const [position, question] of questions.entries()) {
    const saved = await one<{ id: string }>('INSERT INTO quiz_questions (quiz_id, prompt, explanation, marks, position) VALUES ($1, $2, $3, $4, $5) RETURNING id', [quizId, question.prompt, question.explanation, question.marks, position])
    await run('INSERT INTO quiz_options (question_id, label, is_correct, position) SELECT $1, label, correct, n FROM unnest($2::text[], $3::boolean[]) WITH ORDINALITY AS o(label, correct, n)', [saved!.id, question.options.map(option => option.label), question.options.map(option => option.isCorrect)])
  }
}

export function teacherRoutes(router: Router) {
  const add = (method: string, path: string, handler: (context: Context) => Promise<unknown>) => router.add(method, `teacher/${path}`, ['Teacher'], handler)

  add('GET', 'dashboard', async context => {
    const id = context.user.id
    const [stats, courses, enrollments, deadlines, activity, trend] = await Promise.all([
      one(`SELECT (SELECT count(*)::int FROM courses WHERE teacher_id = $1) AS courses, (SELECT count(*)::int FROM courses WHERE teacher_id = $1 AND status = 'approved') AS published, (SELECT count(*)::int FROM courses WHERE teacher_id = $1 AND status IN ('draft', 'changes_requested', 'rejected')) AS drafts, (SELECT count(*)::int FROM courses WHERE teacher_id = $1 AND status = 'pending') AS "inReview", (SELECT count(*)::int FROM courses WHERE teacher_id = $1 AND status IN ('changes_requested', 'rejected')) AS "needsChanges",
        (SELECT count(DISTINCT e.student_id)::int FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = $1 AND e.status IN ('active', 'completed')) AS students,
        (SELECT count(*)::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = $1 AND s.status = 'submitted') AS "pendingSubmissions"`, [id]),
      coursePerformance(id),
      rows(`SELECT u.name, u.id AS "studentId", c.title AS "courseTitle", e.created_at AS date FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN users u ON u.id = e.student_id WHERE c.teacher_id = $1 AND e.status IN ('active', 'completed') ORDER BY e.created_at DESC LIMIT 5`, [id]),
      rows(`SELECT * FROM (SELECT 'assignment' AS kind, a.id, a.title, c.title AS "courseTitle", a.due_at AS "dueAt" FROM assignments a JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = $1 AND a.status = 'published' AND a.due_at > now()
        UNION ALL SELECT 'quiz', q.id, q.title, c.title, q.due_at FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE c.teacher_id = $1 AND q.status = 'published' AND q.due_at > now()) x ORDER BY "dueAt" LIMIT 5`, [id]),
      studentActivity(id), enrollmentTrend(id),
    ])
    return { stats, courses: courses.slice(0, 5), enrollments, deadlines, activity, trend }
  })

  add('GET', 'courses', async context => ({ courses: await rows(`SELECT c.id, c.title, c.description, c.status, c.review_note AS "reviewNote", c.thumbnail_file_id AS "thumbnailFileId", k.name AS category, c.updated_at AS "updatedAt", c.price_cents AS "priceCents", c.student_group AS "studentGroup",
    (SELECT count(*)::int FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('active', 'completed')) AS "enrollmentCount", (SELECT count(*)::int FROM lessons l WHERE l.course_id = c.id) AS "lessonCount"
    FROM courses c LEFT JOIN categories k ON k.id = c.category_id WHERE c.teacher_id = $1 ORDER BY c.updated_at DESC`, [context.user.id]) }))
  add('POST', 'courses', async context => {
    const { title, studentGroup, categoryId, difficulty } = await context.body(z.object({ title: field.text('Course title', 150, 3), studentGroup: z.enum(['All', ...studentGroups]).default('All'), categoryId: field.id.nullable().default(null), difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']).nullable().default(null) }))
    if (categoryId && !await one('SELECT 1 FROM categories WHERE id = $1', [categoryId])) throw new ApiError(400, 'Choose a subject from the list.')
    return { course: await one("INSERT INTO courses (teacher_id, title, student_group, category_id, difficulty, status) VALUES ($1, $2, $3, $4, $5, 'draft') RETURNING id", [context.user.id, title, studentGroup, categoryId, difficulty]) }
  })
  add('GET', 'courses/:id', async context => { await ownedCourse(context.user, context.params.id); return { ...await builderCourse(context.params.id), moderation: (await getSettings()).moderation } })
  add('PUT', 'courses/:id', async context => {
    await ownedCourse(context.user, context.params.id)
    const input = await context.body(courseInput)
    await assertOwnFile(context.user, input.thumbnailFileId, 'thumbnail')
    if (input.subjectId && !await one('SELECT 1 FROM subjects WHERE id = $1 AND category_id = $2', [input.subjectId, input.categoryId])) throw new ApiError(400, 'Choose a subject from the selected category.')
    await run(`UPDATE courses SET title = $2, description = $3, category_id = $4, subject_id = $5, difficulty = $6, duration_minutes = $7, thumbnail_file_id = $8, price_cents = $9, objectives = $10, prerequisites = $11, visibility = $12, enrollment_open = $13, sequential_lessons = $14, require_assessments = $15, student_group = $16, updated_at = now() WHERE id = $1`,
      [context.params.id, input.title, input.description, input.categoryId, input.subjectId, input.difficulty, input.durationMinutes, input.thumbnailFileId, input.priceCents, input.objectives, input.prerequisites, input.visibility, input.enrollmentOpen, input.sequentialLessons, input.requireAssessments, input.studentGroup])
    return { ok: true }
  })
  add('POST', 'courses/:id/status', async context => {
    const { action } = await context.body(z.object({ action: z.enum(['publish', 'unpublish', 'archive', 'restore']) }))
    const course = await ownedCourse(context.user, context.params.id)
    const allowed = { publish: ['draft', 'changes_requested', 'rejected'], unpublish: ['approved', 'pending'], archive: ['draft', 'approved', 'changes_requested', 'rejected'], restore: ['archived'] }[action]
    if (!allowed.includes(course.status)) throw new ApiError(409, 'That action is not available for this course right now.')
    let status = action === 'archive' ? 'archived' : 'draft'
    if (action === 'publish') {
      const { issues } = await publishingIssues(course.id)
      if (issues.length) throw new ApiError(400, `Finish these first: ${issues.map(issue => issue.text).join(' ')}`)
      status = (await getSettings()).moderation ? 'pending' : 'approved'
    }
    await run(`UPDATE courses SET status = $2, submitted_at = CASE WHEN $2 = 'pending' THEN now() ELSE submitted_at END, published_at = CASE WHEN $2 = 'approved' THEN COALESCE(published_at, now()) ELSE published_at END, review_note = CASE WHEN $2 IN ('pending', 'approved') THEN NULL ELSE review_note END, updated_at = now() WHERE id = $1`, [course.id, status])
    if (status === 'pending' && (await getSettings()).notifyAdmins) await notify(await adminIds(), { type: 'course', title: 'Course awaiting approval', body: `${context.user.name} submitted ${course.title}.`, link: `/admin/approvals/${course.id}` })
    return { status }
  })
  add('DELETE', 'courses/:id', async context => {
    await ownedCourse(context.user, context.params.id)
    if (await one('SELECT 1 FROM program_courses WHERE course_id = $1', [context.params.id])) throw new ApiError(409, 'This course is part of a program. Ask an administrator to remove it from the program first.')
    if (!await run('DELETE FROM courses c WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id)', [context.params.id])) throw new ApiError(409, 'This course has enrollment records. Archive it instead so student history is kept.')
    return { ok: true }
  })

  add('POST', 'courses/:id/modules', async context => {
    await ownedCourse(context.user, context.params.id)
    const input = await context.body(moduleInput)
    const unit = await one('INSERT INTO course_modules (course_id, title, description, position) SELECT $1, $2, $3, COALESCE(max(position), -1) + 1 FROM course_modules WHERE course_id = $1 RETURNING id', [context.params.id, input.title, input.description])
    await touchCourse(context.params.id)
    return { module: unit }
  })
  add('PUT', 'courses/:id/order', async context => {
    await ownedCourse(context.user, context.params.id)
    const { modules } = await context.body(z.object({ modules: z.array(z.object({ id: field.id, lessons: z.array(field.id) })).max(200) }))
    await transaction(async () => {
      for (const [index, module] of modules.entries()) {
        if (!await run('UPDATE course_modules SET position = $3 WHERE id = $1 AND course_id = $2', [module.id, context.params.id, index])) throw new ApiError(409, 'The curriculum changed. Reload the page and try again.')
        for (const [position, lessonId] of module.lessons.entries()) await run('UPDATE lessons SET position = $3, module_id = $4 WHERE id = $1 AND course_id = $2', [lessonId, context.params.id, position, module.id])
      }
      await touchCourse(context.params.id)
    })
    return { ok: true }
  })
  add('PUT', 'modules/:id', async context => {
    const unit = await ownedModule(context)
    const input = await context.body(moduleInput)
    await run('UPDATE course_modules SET title = $2, description = $3 WHERE id = $1', [unit.id, input.title, input.description])
    await touchCourse(unit.course_id)
    return { ok: true }
  })
  add('DELETE', 'modules/:id', async context => { const unit = await ownedModule(context); await run('DELETE FROM course_modules WHERE id = $1', [unit.id]); await touchCourse(unit.course_id); return { ok: true } })
  add('POST', 'modules/:id/lessons', async context => {
    const unit = await ownedModule(context)
    const input = await context.body(lessonInput)
    await checkLesson(context, input)
    return transaction(async () => {
      const lesson = await one<{ id: string }>(`INSERT INTO lessons (course_id, module_id, title, description, content_type, body, url, file_id, duration_minutes, position) SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE(max(position), -1) + 1 FROM lessons WHERE module_id = $2 RETURNING id`,
        [unit.course_id, unit.id, input.title, input.description, input.contentType, input.body, input.url, input.fileId, input.durationMinutes])
      await saveResources(lesson!.id, input.resources)
      await touchCourse(unit.course_id)
      return { lesson }
    })
  })
  add('PUT', 'lessons/:id', async context => {
    const lesson = await ownedLesson(context)
    const input = await context.body(lessonInput)
    await checkLesson(context, input)
    await transaction(async () => {
      await run('UPDATE lessons SET title = $2, description = $3, content_type = $4, body = $5, url = $6, file_id = $7, duration_minutes = $8, updated_at = now() WHERE id = $1', [lesson.id, input.title, input.description, input.contentType, input.body, input.url, input.fileId, input.durationMinutes])
      await saveResources(lesson.id, input.resources)
      await touchCourse(lesson.course_id)
    })
    return { ok: true }
  })
  add('DELETE', 'lessons/:id', async context => { const lesson = await ownedLesson(context); await run('DELETE FROM lessons WHERE id = $1', [lesson.id]); await touchCourse(lesson.course_id); return { ok: true } })

  add('GET', 'live-sessions', async context => ({ sessions: await teacherSessions(context.user.id) }))
  add('POST', 'live-sessions', async context => scheduleSession(context.user, await context.body(liveInput)))
  add('DELETE', 'live-sessions/:id', async context => cancelSession(context.user.id, context.params.id))

  add('GET', 'students', async context => {
    const page = context.page(15)
    return paged(await rows<{ total: number }>(`SELECT u.id, u.name, COALESCE(u.email, 'Child profile') AS email, u.avatar_file_id AS "avatarFileId", c.id AS "courseId", c.title AS "courseTitle", c.student_group AS "studentGroup", e.created_at AS "enrolledAt", e.status, e.last_accessed_at AS "lastAccessedAt",
      COALESCE((SELECT round(100.0 * count(p.completed_at) / NULLIF(count(*), 0))::int FROM lessons l LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = u.id WHERE l.course_id = c.id), 0) AS progress,
      (SELECT round(avg(best))::int FROM (SELECT max(a.percent) AS best FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.course_id = c.id AND a.student_id = u.id AND a.submitted_at IS NOT NULL GROUP BY q.id) x) AS "quizAverage", count(*) OVER ()::int AS total
      FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN users u ON u.id = e.student_id WHERE c.teacher_id = $1 AND e.status IN ('active', 'completed') AND ($2::text IS NULL OR u.name ILIKE $2 OR COALESCE(u.email, 'Child profile') ILIKE $2) AND ($3::uuid IS NULL OR c.id = $3) AND ($6::text IS NULL OR c.student_group = $6) ORDER BY e.created_at DESC, e.id LIMIT $4 OFFSET $5`,
    [context.user.id, like(context.text('q')), context.uuid('course'), page.size, page.offset, context.choice('class', ['All', ...studentGroups])]), page)
  })
  add('GET', 'students/:id/report-cards', async context => {
    if (!isUuid(context.params.id)) throw notFound('Student')
    return teacherReportCards(context.user.id, context.params.id)
  })
  add('PUT', 'students/:id/report-cards', async context => {
    if (!isUuid(context.params.id)) throw notFound('Student')
    return saveReportCard(context.user, context.params.id, await context.body(reportInput))
  })
  add('GET', 'students/:id', async context => {
    const own = new Set((await rows<{ id: string }>("SELECT c.id FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = $1 AND e.student_id = $2 AND e.status IN ('active', 'completed')", [context.user.id, context.params.id])).map(row => row.id))
    if (!own.size) throw notFound('Student')
    const mine = <T extends object>(items: T[]) => items.filter(item => own.has((item as { courseId: string }).courseId))
    const [student, courses, assignments, quizzes, results, daily] = await Promise.all([
      one('SELECT u.id, u.name, COALESCE(u.email, \'Child profile\') AS email, u.avatar_file_id AS "avatarFileId", p.education_level AS "educationLevel" FROM users u LEFT JOIN student_profiles p ON p.user_id = u.id WHERE u.id = $1', [context.params.id]),
      studentCourses(context.params.id), studentAssignments(context.params.id), studentQuizzes(context.params.id), studentResults(context.params.id), courseDailyActivity(context.user.id, context.params.id),
    ])
    return { student, courses: courses.filter(course => own.has(course.id)), assignments: mine(assignments), quizzes: mine(quizzes), results: mine(results), daily }
  })

  add('GET', 'assignments', async context => ({ assignments: await rows(`SELECT a.id, a.title, a.status, a.course_id AS "courseId", c.title AS "courseTitle", a.due_at AS "dueAt", a.total_marks AS "totalMarks", (SELECT count(*)::int FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submissions,
    (SELECT count(*)::int FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.status = 'submitted') AS pending FROM assignments a JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = $1 ORDER BY a.created_at DESC`, [context.user.id]) }))
  add('GET', 'assignments/:id', async context => {
    await ownedAssignment(context)
    return { assignment: await one(`SELECT a.id, a.course_id AS "courseId", a.title, a.description, a.instructions, a.total_marks AS "totalMarks", a.due_at AS "dueAt", a.submission_type AS "submissionType", a.allow_late AS "allowLate", a.allow_resubmit AS "allowResubmit", a.attachment_file_id AS "attachmentFileId", f.name AS "attachmentName", a.status FROM assignments a LEFT JOIN files f ON f.id = a.attachment_file_id WHERE a.id = $1`, [context.params.id]) }
  })
  add('POST', 'assignments', async context => {
    const input = await context.body(assignmentInput)
    await ownedCourse(context.user, input.courseId)
    checkDeadline(input.dueAt)
    await assertOwnFile(context.user, input.attachmentFileId, 'course')
    const assignment = await one<{ id: string }>(`INSERT INTO assignments (course_id, title, description, instructions, total_marks, due_at, submission_type, allow_late, allow_resubmit, attachment_file_id, status, published_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CASE WHEN $11 = 'published' THEN now() END) RETURNING id`,
      [input.courseId, input.title, input.description, input.instructions, input.totalMarks, input.dueAt, input.submissionType, input.allowLate, input.allowResubmit, input.attachmentFileId, input.status])
    if (input.status === 'published') await announceWork('assignment', assignment!.id, input.courseId, input.title)
    return { assignment }
  })
  add('PUT', 'assignments/:id', async context => {
    const current = await ownedAssignment(context)
    const input = await context.body(assignmentInput)
    await ownedCourse(context.user, input.courseId)
    checkDeadline(input.dueAt, current.due_at)
    await assertOwnFile(context.user, input.attachmentFileId, 'course')
    if (current.submissions && (input.courseId !== current.course_id || input.totalMarks !== current.total_marks)) throw new ApiError(409, 'The course and total marks cannot change after students have submitted work.')
    await run(`UPDATE assignments SET course_id = $2, title = $3, description = $4, instructions = $5, total_marks = $6, due_at = $7, submission_type = $8, allow_late = $9, allow_resubmit = $10, attachment_file_id = $11, status = $12, published_at = CASE WHEN $12 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END, updated_at = now() WHERE id = $1`,
      [current.id, input.courseId, input.title, input.description, input.instructions, input.totalMarks, input.dueAt, input.submissionType, input.allowLate, input.allowResubmit, input.attachmentFileId, input.status])
    if (input.status === 'published' && current.status === 'draft') await announceWork('assignment', current.id, input.courseId, input.title)
    return { ok: true }
  })
  add('DELETE', 'assignments/:id', async context => {
    const assignment = await ownedAssignment(context)
    if (assignment.submissions) throw new ApiError(409, 'Students have submitted work for this assignment. Change it to a draft instead so their work is kept.')
    await run('DELETE FROM assignments WHERE id = $1', [assignment.id])
    return { ok: true }
  })

  add('GET', 'submissions', async context => {
    const page = context.page(15)
    const state = context.choice('state', ['pending', 'late', 'graded', 'returned'] as const)
    return paged(await rows<{ total: number }>(`SELECT s.id, s.status, s.is_late AS "isLate", s.submitted_at AS "submittedAt", s.marks::float AS marks, s.attempt, a.id AS "assignmentId", a.title, a.total_marks AS "totalMarks", c.title AS "courseTitle", c.student_group AS "studentGroup", u.name AS "studentName", count(*) OVER ()::int AS total
      FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id JOIN users u ON u.id = s.student_id
      WHERE c.teacher_id = $1 AND ($2::text IS NULL OR ($2 = 'pending' AND s.status = 'submitted') OR ($2 = 'late' AND s.is_late) OR s.status = $2) AND ($3::uuid IS NULL OR a.id = $3) AND ($4::text IS NULL OR u.name ILIKE $4 OR a.title ILIKE $4) AND ($7::text IS NULL OR c.student_group = $7)
      ORDER BY (s.status = 'submitted') DESC, s.submitted_at DESC, s.id LIMIT $5 OFFSET $6`, [context.user.id, state, context.uuid('assignment'), like(context.text('q')), page.size, page.offset, context.choice('class', ['All', ...studentGroups])]), page)
  })
  add('GET', 'submissions/:id', async context => {
    const submission = await one(`SELECT s.id, s.status, s.is_late AS "isLate", s.submitted_at AS "submittedAt", s.graded_at AS "gradedAt", s.marks::float AS marks, s.feedback, s.body, s.attempt, f.id AS "fileId", f.name AS "fileName", a.title, a.instructions, a.total_marks AS "totalMarks", a.due_at AS "dueAt", c.title AS "courseTitle", u.id AS "studentId", u.name AS "studentName", u.email AS "studentEmail"
      FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id JOIN users u ON u.id = s.student_id LEFT JOIN files f ON f.id = s.file_id WHERE s.id = $1 AND c.teacher_id = $2`, [context.params.id, context.user.id])
    if (!submission) throw notFound('Submission')
    return { submission }
  })
  add('PUT', 'submissions/:id/grade', async context => {
    const input = await context.body(z.object({ action: z.enum(['grade', 'return']), marks: z.number().min(0, 'Marks cannot be negative.').nullable().default(null), feedback: field.optionalText('Feedback', 10_000), attempt: z.number().int() }))
    const graded = await transaction(async () => {
      const item = await one<{ student_id: string; student: string; assignment_id: string; title: string; total_marks: number; course_id: string; attempt: number }>(`SELECT s.student_id, u.name AS student, s.assignment_id, a.title, a.total_marks, a.course_id, s.attempt FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id JOIN users u ON u.id = s.student_id WHERE s.id = $1 AND c.teacher_id = $2 FOR UPDATE OF s`, [context.params.id, context.user.id])
      if (!item) throw notFound('Submission')
      if (item.attempt !== input.attempt) throw new ApiError(409, 'The student submitted a newer version. Reload the page to review it.')
      if (input.action === 'grade' && input.marks === null) throw new ApiError(400, 'Enter the marks.', { marks: 'Enter the marks.' })
      if (input.action === 'grade' && input.marks! > item.total_marks) throw new ApiError(400, `Marks cannot be more than ${item.total_marks}.`, { marks: `Marks cannot be more than ${item.total_marks}.` })
      if (input.action === 'return' && !input.feedback) throw new ApiError(400, 'Tell the student what to change.', { feedback: 'Tell the student what to change.' })
      await run('UPDATE assignment_submissions SET status = $2, marks = $3, feedback = $4, graded_by = $5, graded_at = now() WHERE id = $1', [context.params.id, input.action === 'grade' ? 'graded' : 'returned', input.action === 'grade' ? input.marks : null, input.feedback, context.user.id])
      if (input.action === 'grade') {
        await notify([item.student_id], { type: 'grade', title: `Graded: ${item.title}`, body: `You received ${input.marks} of ${item.total_marks} marks.`, link: `/student/assignments/${item.assignment_id}` })
        await notifyParents(item.student_id, { type: 'grade', title: `New grade: ${item.title}`, body: `${item.student} received ${input.marks} of ${item.total_marks} marks.`, link: `/parent/performance?child=${item.student_id}` })
      } else await notify([item.student_id], { type: 'grade', title: `Revision requested: ${item.title}`, body: 'Your teacher returned this work with feedback.', link: `/student/assignments/${item.assignment_id}` })
      return item
    })
    if (input.action === 'grade') await evaluateCompletion(graded.student_id, graded.course_id)
    return { ok: true }
  })

  add('GET', 'quizzes', async context => ({ quizzes: await rows(`SELECT q.id, q.title, q.status, q.course_id AS "courseId", c.title AS "courseTitle", q.due_at AS "dueAt", q.passing_percent AS "passingPercent", (SELECT count(*)::int FROM quiz_questions x WHERE x.quiz_id = q.id) AS "questionCount",
    count(a.submitted_at)::int AS attempts, round(avg(a.percent))::int AS average FROM quizzes q JOIN courses c ON c.id = q.course_id LEFT JOIN quiz_attempts a ON a.quiz_id = q.id WHERE c.teacher_id = $1 GROUP BY q.id, c.title ORDER BY q.created_at DESC`, [context.user.id]) }))
  add('GET', 'quizzes/:id', async context => {
    const current = await ownedQuiz(context)
    const [quiz, questions, attempts, difficulty] = await Promise.all([
      one(`SELECT id, course_id AS "courseId", title, description, due_at AS "dueAt", time_limit_minutes AS "timeLimitMinutes", max_attempts AS "maxAttempts", passing_percent AS "passingPercent", shuffle, show_answers AS "showAnswers", status FROM quizzes WHERE id = $1`, [current.id]),
      rows(`SELECT q.prompt, q.explanation, q.marks, (SELECT json_agg(json_build_object('label', label, 'isCorrect', is_correct) ORDER BY position) FROM quiz_options WHERE question_id = q.id) AS options FROM quiz_questions q WHERE quiz_id = $1 ORDER BY position`, [current.id]),
      rows(`SELECT a.id, u.name AS "studentName", a.submitted_at AS "submittedAt", a.score, a.max_score AS "maxScore", a.percent, a.passed FROM quiz_attempts a JOIN users u ON u.id = a.student_id WHERE a.quiz_id = $1 AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC LIMIT 100`, [current.id]),
      rows(`SELECT q.prompt, round(100.0 * count(*) FILTER (WHERE n.is_correct) / NULLIF(count(a.id), 0))::int AS "correctPercent" FROM quiz_questions q LEFT JOIN quiz_attempts a ON a.quiz_id = q.quiz_id AND a.submitted_at IS NOT NULL LEFT JOIN quiz_answers n ON n.attempt_id = a.id AND n.question_id = q.id WHERE q.quiz_id = $1 GROUP BY q.id ORDER BY q.position`, [current.id]),
    ])
    return { quiz: { ...quiz, questions }, locked: current.attempts > 0, attempts, difficulty }
  })
  const checkQuiz = (input: z.infer<typeof quizInput>) => { if (input.status === 'published' && !input.questions.length) throw new ApiError(400, 'Add at least one question before publishing.') }
  add('POST', 'quizzes', async context => {
    const input = await context.body(quizInput)
    await ownedCourse(context.user, input.courseId)
    checkDeadline(input.dueAt); checkQuiz(input)
    const quiz = await transaction(async () => {
      const saved = await one<{ id: string }>(`INSERT INTO quizzes (course_id, title, description, due_at, time_limit_minutes, max_attempts, passing_percent, shuffle, show_answers, status, published_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $10 = 'published' THEN now() END) RETURNING id`,
        [input.courseId, input.title, input.description, input.dueAt, input.timeLimitMinutes, input.maxAttempts, input.passingPercent, input.shuffle, input.showAnswers, input.status])
      await saveQuestions(saved!.id, input.questions)
      return saved!
    })
    if (input.status === 'published') await announceWork('quiz', quiz.id, input.courseId, input.title)
    return { quiz }
  })
  add('PUT', 'quizzes/:id', async context => {
    const current = await ownedQuiz(context)
    const input = await context.body(quizInput)
    await ownedCourse(context.user, input.courseId)
    checkDeadline(input.dueAt, current.due_at); checkQuiz(input)
    await transaction(async () => {
      await one('SELECT id FROM quizzes WHERE id = $1 FOR UPDATE', [current.id])
      const locked = Boolean(await one('SELECT 1 FROM quiz_attempts WHERE quiz_id = $1', [current.id]))
      if (locked && input.courseId !== current.course_id) throw new ApiError(409, 'The course cannot change after students have attempted this quiz.')
      await run(`UPDATE quizzes SET course_id = $2, title = $3, description = $4, due_at = $5, time_limit_minutes = $6, max_attempts = $7, passing_percent = $8, shuffle = $9, show_answers = $10, status = $11, published_at = CASE WHEN $11 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END, updated_at = now() WHERE id = $1`,
        [current.id, input.courseId, input.title, input.description, input.dueAt, input.timeLimitMinutes, input.maxAttempts, input.passingPercent, input.shuffle, input.showAnswers, input.status])
      // Questions are fixed once attempts exist, so recorded scores always match what students saw.
      if (!locked) await saveQuestions(current.id, input.questions)
    })
    if (input.status === 'published' && current.status === 'draft') await announceWork('quiz', current.id, input.courseId, input.title)
    return { ok: true }
  })
  add('DELETE', 'quizzes/:id', async context => {
    const quiz = await ownedQuiz(context)
    if (quiz.attempts) throw new ApiError(409, 'Students have attempted this quiz. Change it to a draft instead so their results are kept.')
    await run('DELETE FROM quizzes WHERE id = $1', [quiz.id])
    return { ok: true }
  })

  add('GET', 'analytics', async context => {
    const id = context.user.id
    const [totals, courses, trend, activity] = await Promise.all([
      one(`SELECT (SELECT count(*)::int FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = $1 AND e.status IN ('active', 'completed')) AS enrollments,
        (SELECT round(100.0 * count(*) FILTER (WHERE e.status = 'completed') / NULLIF(count(*), 0))::int FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = $1 AND e.status IN ('active', 'completed')) AS "completionRate",
        (SELECT round(avg(a.percent))::int FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id JOIN courses c ON c.id = q.course_id WHERE c.teacher_id = $1 AND a.submitted_at IS NOT NULL) AS "quizAverage",
        (SELECT round(avg(100 * s.marks / a.total_marks))::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = $1 AND s.status = 'graded') AS "assignmentAverage",
        (SELECT count(*)::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = $1 AND s.status = 'submitted') AS "pendingGrading",
        (SELECT count(DISTINCT l.student_id)::int FROM learning_activity l JOIN courses c ON c.id = l.course_id WHERE c.teacher_id = $1 AND l.day > current_date - 7) AS "activeStudents"`, [id]),
      coursePerformance(id), enrollmentTrend(id), studentActivity(id),
    ])
    return { totals, courses, trend, activity }
  })

  add('GET', 'announcements', async context => ({
    announcements: await rows(`SELECT a.id, a.title, a.body, a.course_id AS "courseId", c.title AS "courseTitle", a.created_at AS "createdAt", a.updated_at AS "updatedAt" FROM announcements a JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = $1 ORDER BY a.created_at DESC`, [context.user.id]),
    platform: await rows(`SELECT id, title, body, created_at AS "createdAt" FROM announcements WHERE course_id IS NULL AND audience IN ('All', 'Teacher') ORDER BY created_at DESC LIMIT 20`),
  }))
  add('POST', 'announcements', async context => {
    const input = await context.body(announcementInput)
    const course = await ownedCourse(context.user, input.courseId)
    const announcement = await one('INSERT INTO announcements (author_id, course_id, title, body) VALUES ($1, $2, $3, $4) RETURNING id', [context.user.id, course.id, input.title, input.body])
    const students = await courseStudentIds(course.id)
    await notify(students, { type: 'announcement', title: input.title, body: `${course.title}: ${input.body}`, link: '/student/announcements' })
    if ((await getSettings()).notifyParents) await notify(await parentIds(students), { type: 'announcement', title: input.title, body: `${course.title}: ${input.body}`, link: '/parent/announcements' })
    return { announcement }
  })
  add('PUT', 'announcements/:id', async context => {
    const input = await context.body(announcementInput)
    await ownedCourse(context.user, input.courseId)
    if (!await run('UPDATE announcements a SET title = $3, body = $4, updated_at = now() FROM courses c WHERE a.id = $1 AND c.id = a.course_id AND c.teacher_id = $2', [context.params.id, context.user.id, input.title, input.body])) throw notFound('Announcement')
    return { ok: true }
  })
  add('DELETE', 'announcements/:id', async context => {
    if (!await run('DELETE FROM announcements a USING courses c WHERE a.id = $1 AND c.id = a.course_id AND c.teacher_id = $2', [context.params.id, context.user.id])) throw notFound('Announcement')
    return { ok: true }
  })
}

// Titles carry the class, so two classes with the same course name stay apart in tables and charts.
const coursePerformance = async (teacherId: string) => (await rows<{ title: string; studentGroup: string }>(`SELECT c.id, c.title, c.student_group AS "studentGroup", c.status, c.updated_at AS "updatedAt", count(e.id)::int AS enrollments, round(100.0 * count(*) FILTER (WHERE e.status = 'completed') / NULLIF(count(e.id), 0))::int AS "completionRate",
  (SELECT round(avg(a.percent))::int FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.course_id = c.id AND a.submitted_at IS NOT NULL) AS "quizAverage",
  (SELECT round(avg(100 * s.marks / a.total_marks))::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE a.course_id = c.id AND s.status = 'graded') AS "assignmentAverage"
  FROM courses c LEFT JOIN enrollments e ON e.course_id = c.id AND e.status IN ('active', 'completed') WHERE c.teacher_id = $1 AND c.status <> 'archived' GROUP BY c.id ORDER BY enrollments DESC, c.updated_at DESC`, [teacherId])).map(course => ({ ...course, title: classLabel(course.title, course.studentGroup) }))
const enrollmentTrend = (teacherId: string) => rows(`SELECT to_char(w, 'YYYY-MM-DD') AS week, count(e.id)::int AS count FROM generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), '7 days') w
  LEFT JOIN (enrollments e JOIN courses c ON c.id = e.course_id AND c.teacher_id = $1) ON e.created_at >= w AND e.created_at < w + interval '7 days' AND e.status IN ('active', 'completed') GROUP BY w ORDER BY w`, [teacherId])
const studentActivity = (teacherId: string) => rows(`SELECT to_char(d, 'YYYY-MM-DD') AS day, count(DISTINCT a.student_id)::int AS students, COALESCE(round(sum(a.seconds) / 60.0), 0)::int AS minutes FROM generate_series(current_date - 13, current_date, '1 day') d
  LEFT JOIN (learning_activity a JOIN courses c ON c.id = a.course_id AND c.teacher_id = $1) ON a.day = d::date GROUP BY d ORDER BY d`, [teacherId])
const courseDailyActivity = (teacherId: string, studentId: string) => rows(`SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(round(sum(a.seconds) / 60.0), 0)::int AS minutes FROM generate_series(current_date - 13, current_date, '1 day') d
  LEFT JOIN (learning_activity a JOIN courses c ON c.id = a.course_id AND c.teacher_id = $1) ON a.day = d::date AND a.student_id = $2 GROUP BY d ORDER BY d`, [teacherId, studentId])
