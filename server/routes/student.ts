import { z } from 'zod'
import { one, rows, run, transaction } from '../db'
import { rateLimit } from '../auth'
import { ApiError, field, isUuid, notFound, type Context, type Router } from '../http'
import { activeEnrollment, assertOwnFile, enroll, getSettings, notify, notifyParents } from '../services'
import { studentSessions } from '../live'
import { achievementMetrics, awardAchievements, evaluateCompletion } from '../progress'
import { analytics, ensureReminders, overview, studentAchievements, studentAnnouncements, studentAssignments, studentCourses, studentQuizzes, studentResults } from '../academic'
import { courseCardColumns, courseCardJoins, curriculum } from './public'
import { joinProgram, studentPrograms } from '../programs'
import { publishedReportCards } from '../report-cards'
import { studentGroups } from '../../lib/models'

const student = ['Student'] as const
type Attempt = { id: string; quiz_id: string; student_id: string; question_order: string[]; started_at: Date; expires_at: Date | null; submitted_at: Date | null; score: number; max_score: number; percent: number; passed: boolean }
const answerList = z.array(z.object({ questionId: field.id, optionIds: z.array(field.id).max(20) })).max(500)
const submitGraceSeconds = 15

async function lessonForStudent(context: Context) {
  const lesson = await one<{ id: string; courseId: string; sequential: boolean }>(`SELECT l.id, l.course_id AS "courseId", l.title, l.description, l.content_type AS "contentType", l.body, l.url, l.duration_minutes AS "durationMinutes", c.title AS "courseTitle", c.sequential_lessons AS sequential,
    f.id AS "fileId", f.name AS "fileName", f.mime AS "fileMime" FROM lessons l JOIN courses c ON c.id = l.course_id LEFT JOIN files f ON f.id = l.file_id WHERE l.id = $1`, [context.params.id])
  if (!lesson) throw notFound('Lesson')
  await activeEnrollment(context.user.id, lesson.courseId)
  return lesson
}
async function progressModules(studentId: string, courseId: string, sequential: boolean) {
  const done = new Set((await rows<{ id: string }>('SELECT p.lesson_id AS id FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.student_id = $1 AND l.course_id = $2 AND p.completed_at IS NOT NULL', [studentId, courseId])).map(row => row.id))
  let blocked = false
  return (await curriculum(courseId)).map(module => ({ ...module, lessons: module.lessons.map(lesson => {
    const completed = done.has(lesson.id)
    const locked = sequential && blocked && !completed
    if (!completed) blocked = true
    return { ...lesson, completed, locked }
  }) }))
}

async function saveAnswers(attempt: Attempt, answers: z.infer<typeof answerList>) {
  const valid = await rows<{ question_id: string; ids: string[] }>('SELECT o.question_id, array_agg(o.id) AS ids FROM quiz_options o JOIN quiz_questions q ON q.id = o.question_id WHERE q.quiz_id = $1 GROUP BY o.question_id', [attempt.quiz_id])
  const options = new Map(valid.map(row => [row.question_id, new Set(row.ids)]))
  for (const answer of answers) {
    const allowed = options.get(answer.questionId)
    if (!allowed || answer.optionIds.some(id => !allowed.has(id))) throw new ApiError(400, 'An answer does not belong to this quiz.')
    await run('INSERT INTO quiz_answers (attempt_id, question_id, option_ids) VALUES ($1, $2, $3) ON CONFLICT (attempt_id, question_id) DO UPDATE SET option_ids = $3', [attempt.id, answer.questionId, [...new Set(answer.optionIds)]])
  }
}
async function scoreAttempt(attempt: Attempt) {
  await run(`UPDATE quiz_answers a SET is_correct = (SELECT array_agg(id ORDER BY id) FROM quiz_options WHERE question_id = a.question_id AND is_correct) IS NOT DISTINCT FROM (SELECT array_agg(x ORDER BY x) FROM unnest(a.option_ids) x) WHERE attempt_id = $1`, [attempt.id])
  const result = await one<{ percent: number; passed: boolean; title: string; course_id: string; teacher_id: string | null }>(`UPDATE quiz_attempts t SET submitted_at = LEAST(now(), COALESCE(t.expires_at, now())), score = s.score, max_score = s.max, percent = CASE WHEN s.max = 0 THEN 0 ELSE floor(100.0 * s.score / s.max) END, passed = s.max > 0 AND 100.0 * s.score / s.max >= q.passing_percent
    FROM quizzes q JOIN courses c ON c.id = q.course_id, (SELECT COALESCE(sum(q.marks), 0)::int AS max, COALESCE(sum(q.marks) FILTER (WHERE a.is_correct), 0)::int AS score FROM quiz_questions q LEFT JOIN quiz_answers a ON a.question_id = q.id AND a.attempt_id = $1 WHERE q.quiz_id = $2) s
    WHERE t.id = $1 AND q.id = t.quiz_id RETURNING t.percent, t.passed, q.title, q.course_id, c.teacher_id`, [attempt.id, attempt.quiz_id])
  const name = (await one<{ name: string }>('SELECT name FROM users WHERE id = $1', [attempt.student_id]))!.name
  if (result!.teacher_id) await notify([result!.teacher_id], { type: 'quiz', title: 'Quiz attempt submitted', body: `${name} scored ${result!.percent}% on ${result!.title}.`, link: `/teacher/quizzes/${attempt.quiz_id}` })
  await notifyParents(attempt.student_id, { type: 'grade', title: 'New quiz result', body: `${name} scored ${result!.percent}% on ${result!.title}.`, link: `/parent/performance?child=${attempt.student_id}` })
  return result!.course_id
}
// Finishes an attempt whose time ran out while the student was away, using the answers saved so far.
async function closeExpired(studentId: string, quizId?: string) {
  const expired = await rows<{ id: string }>('SELECT id FROM quiz_attempts WHERE student_id = $1 AND submitted_at IS NULL AND ($2::uuid IS NULL OR quiz_id = $2) AND expires_at < now() - make_interval(secs => $3)', [studentId, quizId ?? null, submitGraceSeconds])
  for (const { id } of expired) {
    const courseId = await transaction(async () => {
      const attempt = await one<Attempt>('SELECT * FROM quiz_attempts WHERE id = $1 AND submitted_at IS NULL FOR UPDATE', [id])
      return attempt && scoreAttempt(attempt)
    })
    if (courseId) await evaluateCompletion(studentId, courseId)
  }
}
async function ownAttempt(context: Context, lock = false) {
  const attempt = await one<Attempt>(`SELECT * FROM quiz_attempts WHERE id = $1 AND student_id = $2${lock ? ' FOR UPDATE' : ''}`, [context.params.id, context.user.id])
  if (!attempt) throw notFound('Attempt')
  return attempt
}

export function studentRoutes(router: Router) {
  const add = (method: string, path: string, handler: (context: Context) => Promise<unknown>) => router.add(method, `student/${path}`, [...student], handler)

  add('GET', 'dashboard', async context => {
    await closeExpired(context.user.id)
    await ensureReminders(context.user)
    const [data, recommended] = await Promise.all([overview(context.user.id), rows(`SELECT ${courseCardColumns} FROM courses c ${courseCardJoins} WHERE c.status = 'approved' AND c.visibility = 'public' AND c.enrollment_open
      AND (c.student_group = 'All' OR COALESCE((SELECT class_group FROM student_profiles WHERE user_id = $1), c.student_group) = c.student_group) AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $1 AND e.status <> 'cancelled')
      ORDER BY EXISTS (SELECT 1 FROM lessons l WHERE l.course_id = c.id) DESC, (k.name = ANY(COALESCE((SELECT preferred_subjects || interests FROM student_profiles WHERE user_id = $1), '{}'))) DESC NULLS LAST, c.published_at DESC LIMIT 3`, [context.user.id])])
    return { ...data, recommended, programs: (await studentPrograms(context.user.id)).filter(program => program.enrolledAt) }
  })
  add('GET', 'courses', async context => ({ courses: await studentCourses(context.user.id) }))

  add('POST', 'enrollments', async context => {
    const { courseId } = await context.body(z.object({ courseId: field.id }))
    return enroll(context.user, context.user, courseId)
  })

  add('GET', 'class', async context => ({ classGroup: (await one<{ class_group: string | null }>('SELECT class_group FROM student_profiles WHERE user_id = $1', [context.user.id]))?.class_group ?? null }))
  add('PUT', 'class', async context => {
    const { classGroup } = await context.body(z.object({ classGroup: z.enum(studentGroups, { error: 'Choose your class.' }) }))
    // Set once by the student. Otherwise switching class would open every other class's courses.
    if (!await run(`INSERT INTO student_profiles AS s (user_id, class_group) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET class_group = $2
      WHERE s.class_group IS NULL OR s.class_group = $2`, [context.user.id, classGroup])) throw new ApiError(403, 'Your class is already set. Ask your parent or TutorPulse support to change it.')
    return { classGroup }
  })
  // Everything for the student's class, academic and extracurricular, with where the student stands in each.
  add('GET', 'class-courses', async context => ({ courses: await rows(`SELECT ${courseCardColumns}, e.status, t.name AS instructor, COALESCE((SELECT round(100.0 * count(p.completed_at) / NULLIF(count(*), 0))::int FROM lessons l LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = $1 WHERE l.course_id = c.id), 0) AS progress, (SELECT code FROM certificates x WHERE x.course_id = c.id AND x.student_id = $1 AND x.status = 'approved') AS "certificateCode"
    FROM courses c ${courseCardJoins} JOIN student_profiles s ON s.user_id = $1 LEFT JOIN enrollments e ON e.course_id = c.id AND e.student_id = $1 AND e.status <> 'cancelled'
    WHERE c.student_group IN (s.class_group, 'All') AND c.status = 'approved' AND (c.visibility = 'public' OR e.id IS NOT NULL) AND (c.enrollment_open OR e.id IS NOT NULL)
    ORDER BY c.student_group = 'All', lower(c.title)`, [context.user.id]) }))
  add('GET', 'report-cards', async context => ({ cards: await publishedReportCards(context.user.id) }))
  add('GET', 'programs', async context => ({ programs: await studentPrograms(context.user.id) }))
  add('POST', 'programs/:id/enrollment', async context => {
    if (!isUuid(context.params.id)) throw notFound('Program')
    return joinProgram(context.user, context.params.id)
  })

  add('GET', 'courses/:id', async context => {
    const enrollment = await activeEnrollment(context.user.id, context.params.id)
    const course = (await studentCourses(context.user.id)).find(item => item.id === context.params.id)!
    const settings = await one<{ sequential_lessons: boolean; require_assessments: boolean; prerequisites: string }>('SELECT sequential_lessons, require_assessments, prerequisites FROM courses WHERE id = $1', [context.params.id])
    const [modules, assignments, quizzes, review] = await Promise.all([
      progressModules(context.user.id, context.params.id, settings!.sequential_lessons), studentAssignments(context.user.id), studentQuizzes(context.user.id),
      one('SELECT rating, comment FROM course_reviews WHERE course_id = $1 AND student_id = $2', [context.params.id, context.user.id]),
    ])
    const inCourse = (item: object) => (item as { courseId: string }).courseId === context.params.id
    return { course: { ...course, sequentialLessons: settings!.sequential_lessons, requireAssessments: settings!.require_assessments, prerequisites: settings!.prerequisites }, status: enrollment.status, modules, assignments: assignments.filter(inCourse), quizzes: quizzes.filter(inCourse), review }
  })
  add('PUT', 'courses/:id/review', async context => {
    await activeEnrollment(context.user.id, context.params.id)
    const input = await context.body(z.object({ rating: z.number().int().min(1, 'Choose a rating.').max(5), comment: field.optionalText('Review', 1000) }))
    if (!await one('SELECT 1 FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.student_id = $1 AND l.course_id = $2 AND p.completed_at IS NOT NULL', [context.user.id, context.params.id])) throw new ApiError(403, 'Complete at least one lesson before leaving a review.')
    await run('INSERT INTO course_reviews (course_id, student_id, rating, comment) VALUES ($1, $2, $3, $4) ON CONFLICT (course_id, student_id) DO UPDATE SET rating = $3, comment = $4', [context.params.id, context.user.id, input.rating, input.comment])
    return { ok: true }
  })

  add('GET', 'lessons/:id', async context => {
    const lesson = await lessonForStudent(context)
    const modules = await progressModules(context.user.id, lesson.courseId, lesson.sequential)
    const flat = modules.flatMap(module => module.lessons)
    const index = flat.findIndex(item => item.id === lesson.id)
    if (flat[index]?.locked) throw new ApiError(403, 'Complete the earlier lessons to unlock this one.')
    await transaction(async () => {
      await run('INSERT INTO lesson_progress (student_id, lesson_id) VALUES ($1, $2) ON CONFLICT (student_id, lesson_id) DO UPDATE SET last_opened_at = now()', [context.user.id, lesson.id])
      await run('UPDATE enrollments SET last_lesson_id = $2, last_accessed_at = now() WHERE student_id = $1 AND course_id = $3', [context.user.id, lesson.id, lesson.courseId])
    })
    const [resources, note, bookmark] = await Promise.all([
      rows(`SELECT r.id, r.title, r.url, r.file_id AS "fileId", EXISTS (SELECT 1 FROM bookmarks b WHERE b.resource_id = r.id AND b.student_id = $2) AS bookmarked FROM lesson_resources r WHERE r.lesson_id = $1 ORDER BY r.created_at`, [lesson.id, context.user.id]),
      one<{ body: string }>('SELECT body FROM lesson_notes WHERE student_id = $1 AND lesson_id = $2', [context.user.id, lesson.id]),
      one('SELECT 1 FROM bookmarks WHERE student_id = $1 AND lesson_id = $2', [context.user.id, lesson.id]),
    ])
    return { lesson, modules, completed: flat[index]?.completed ?? false, previousId: flat[index - 1]?.id ?? null, nextId: flat[index + 1]?.id ?? null, resources, note: note?.body ?? '', bookmarked: Boolean(bookmark) }
  })
  add('PUT', 'lessons/:id/complete', async context => {
    const { completed } = await context.body(z.object({ completed: z.boolean() }))
    const lesson = await lessonForStudent(context)
    const target = (await progressModules(context.user.id, lesson.courseId, lesson.sequential)).flatMap(module => module.lessons).find(item => item.id === lesson.id)
    if (target?.locked) throw new ApiError(403, 'Complete the earlier lessons to unlock this one.')
    await run('INSERT INTO lesson_progress (student_id, lesson_id, completed_at) VALUES ($1, $2, CASE WHEN $3 THEN now() END) ON CONFLICT (student_id, lesson_id) DO UPDATE SET completed_at = CASE WHEN $3 THEN COALESCE(lesson_progress.completed_at, now()) END', [context.user.id, lesson.id, completed])
    if (completed) await evaluateCompletion(context.user.id, lesson.courseId)
    return { courseCompleted: Boolean(await one("SELECT 1 FROM enrollments WHERE student_id = $1 AND course_id = $2 AND status = 'completed'", [context.user.id, lesson.courseId])) }
  })
  // Sent every 30 seconds while a lesson is visible. Time is measured by the server, so a client cannot claim extra minutes.
  add('POST', 'lessons/:id/heartbeat', async context => {
    const lesson = await lessonForStudent(context)
    await run(`INSERT INTO learning_activity AS a (student_id, course_id, seconds) VALUES ($1, $2, 0) ON CONFLICT (student_id, course_id, day) DO UPDATE SET
      seconds = a.seconds + CASE WHEN now() - a.last_beat_at <= interval '75 seconds' THEN extract(epoch FROM now() - a.last_beat_at)::int ELSE 0 END, last_beat_at = now()`, [context.user.id, lesson.courseId])
    return { ok: true }
  })
  add('PUT', 'lessons/:id/note', async context => {
    const { body } = await context.body(z.object({ body: field.optionalText('Notes', 20_000) }))
    const lesson = await lessonForStudent(context)
    if (body) await run('INSERT INTO lesson_notes (student_id, lesson_id, body) VALUES ($1, $2, $3) ON CONFLICT (student_id, lesson_id) DO UPDATE SET body = $3, updated_at = now()', [context.user.id, lesson.id, body])
    else await run('DELETE FROM lesson_notes WHERE student_id = $1 AND lesson_id = $2', [context.user.id, lesson.id])
    return { ok: true }
  })

  add('GET', 'assignments', async context => ({ assignments: await studentAssignments(context.user.id) }))
  add('GET', 'assignments/:id', async context => {
    const assignment = (await studentAssignments(context.user.id)).find(item => item.id === context.params.id)
    if (!assignment) throw notFound('Assignment')
    const [detail, submission] = await Promise.all([
      one(`SELECT a.instructions, a.allow_resubmit AS "allowResubmit", f.id AS "attachmentId", f.name AS "attachmentName" FROM assignments a LEFT JOIN files f ON f.id = a.attachment_file_id WHERE a.id = $1`, [context.params.id]),
      one(`SELECT s.body, s.attempt, s.status, f.id AS "fileId", f.name AS "fileName" FROM assignment_submissions s LEFT JOIN files f ON f.id = s.file_id WHERE s.assignment_id = $1 AND s.student_id = $2`, [context.params.id, context.user.id]),
    ])
    return { assignment: { ...assignment, ...detail }, submission }
  })
  add('POST', 'assignments/:id/submission', async context => {
    const input = await context.body(z.object({ body: field.optionalText('Your answer', 50_000), fileId: field.id.nullable().default(null) }))
    const assignment = await one<{ title: string; course_id: string; teacher_id: string | null; submission_type: string; allow_late: boolean; allow_resubmit: boolean; late: boolean }>(`SELECT a.title, a.course_id, c.teacher_id, a.submission_type, a.allow_late, a.allow_resubmit, COALESCE(a.due_at < now(), false) AS late FROM assignments a JOIN courses c ON c.id = a.course_id WHERE a.id = $1 AND a.status = 'published'`, [context.params.id])
    if (!assignment) throw notFound('Assignment')
    await activeEnrollment(context.user.id, assignment.course_id)
    if (assignment.submission_type === 'text' && !input.body) throw new ApiError(400, 'Write your answer before submitting.', { body: 'Write your answer before submitting.' })
    if (assignment.submission_type === 'file' && !input.fileId) throw new ApiError(400, 'Upload a file before submitting.', { fileId: 'Upload a file before submitting.' })
    if (!input.body && !input.fileId) throw new ApiError(400, 'Write an answer or upload a file before submitting.')
    if (assignment.submission_type === 'text' && input.fileId) throw new ApiError(400, 'This assignment accepts a written answer only.')
    await assertOwnFile(context.user, input.fileId, 'submission')
    await transaction(async () => {
      const existing = await one<{ status: string }>('SELECT status FROM assignment_submissions WHERE assignment_id = $1 AND student_id = $2 FOR UPDATE', [context.params.id, context.user.id])
      if (existing?.status === 'graded') throw new ApiError(409, 'This assignment has already been graded.')
      if (existing?.status === 'submitted' && !assignment.allow_resubmit) throw new ApiError(409, 'Resubmission is not allowed for this assignment.')
      if (assignment.late && !assignment.allow_late && existing?.status !== 'returned') throw new ApiError(409, 'The deadline has passed and late work is not accepted.')
      await run(`INSERT INTO assignment_submissions (assignment_id, student_id, body, file_id, is_late) VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (assignment_id, student_id) DO UPDATE SET body = $3, file_id = $4, is_late = $5, status = 'submitted', attempt = assignment_submissions.attempt + 1, submitted_at = now(), marks = NULL, graded_at = NULL, graded_by = NULL`, [context.params.id, context.user.id, input.body, input.fileId, assignment.late])
      if (assignment.teacher_id) await notify([assignment.teacher_id], { type: 'submission', title: 'New submission', body: `${context.user.name} submitted ${assignment.title}.`, link: `/teacher/submissions?assignment=${context.params.id}` })
    })
    return { ok: true, late: assignment.late }
  })

  add('GET', 'quizzes', async context => { await closeExpired(context.user.id); return { quizzes: await studentQuizzes(context.user.id) } })
  add('GET', 'quizzes/:id', async context => {
    await closeExpired(context.user.id, context.params.id)
    const quiz = (await studentQuizzes(context.user.id)).find(item => item.id === context.params.id)
    if (!quiz) throw notFound('Quiz')
    return { quiz, history: await rows(`SELECT id, submitted_at AS "submittedAt", score, max_score AS "maxScore", percent, passed FROM quiz_attempts WHERE quiz_id = $1 AND student_id = $2 AND submitted_at IS NOT NULL ORDER BY submitted_at DESC`, [quiz.id, context.user.id]) }
  })
  add('POST', 'quizzes/:id/attempts', async context => {
    await closeExpired(context.user.id, context.params.id)
    return transaction(async () => {
      const quiz = await one<{ course_id: string; max_attempts: number | null; time_limit_minutes: number | null; shuffle: boolean; overdue: boolean }>("SELECT course_id, max_attempts, time_limit_minutes, shuffle, COALESCE(due_at < now(), false) AS overdue FROM quizzes WHERE id = $1 AND status = 'published'", [context.params.id])
      if (!quiz) throw notFound('Quiz')
      await activeEnrollment(context.user.id, quiz.course_id)
      await one('SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2 FOR UPDATE', [context.user.id, quiz.course_id])
      const open = await one<{ id: string }>('SELECT id FROM quiz_attempts WHERE quiz_id = $1 AND student_id = $2 AND submitted_at IS NULL', [context.params.id, context.user.id])
      if (open) return { attemptId: open.id }
      if (quiz.overdue) throw new ApiError(409, 'This quiz has closed.')
      const used = (await one<{ count: number }>('SELECT count(*)::int AS count FROM quiz_attempts WHERE quiz_id = $1 AND student_id = $2', [context.params.id, context.user.id]))!.count
      if (quiz.max_attempts !== null && used >= quiz.max_attempts) throw new ApiError(409, 'You have used all your attempts for this quiz.')
      const attempt = await one<{ id: string }>(`INSERT INTO quiz_attempts (quiz_id, student_id, question_order, expires_at) SELECT $1, $2, array_agg(id ORDER BY CASE WHEN $3 THEN random() ELSE position END), now() + make_interval(mins => $4) FROM quiz_questions WHERE quiz_id = $1 RETURNING id`, [context.params.id, context.user.id, quiz.shuffle, quiz.time_limit_minutes])
      return { attemptId: attempt!.id }
    })
  })
  add('GET', 'attempts/:id', async context => {
    await closeExpired(context.user.id)
    const attempt = await ownAttempt(context)
    const quiz = (await one<{ id: string; title: string; showAnswers: boolean }>(`SELECT q.id, q.title, q.course_id AS "courseId", c.title AS "courseTitle", q.passing_percent AS "passingPercent", q.show_answers AS "showAnswers", q.time_limit_minutes AS "timeLimitMinutes" FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = $1`, [attempt.quiz_id]))!
    const reveal = attempt.submitted_at !== null && quiz.showAnswers
    const questions = await rows<{ id: string }>(`SELECT q.id, q.prompt, q.marks, (SELECT count(*) > 1 FROM quiz_options WHERE question_id = q.id AND is_correct) AS multiple, COALESCE(a.option_ids, '{}') AS selected,
      CASE WHEN $3 THEN q.explanation END AS explanation, CASE WHEN $3 THEN COALESCE(a.is_correct, false) END AS correct,
      (SELECT json_agg(CASE WHEN $3 THEN json_build_object('id', o.id, 'label', o.label, 'isCorrect', o.is_correct) ELSE json_build_object('id', o.id, 'label', o.label) END ORDER BY o.position) FROM quiz_options o WHERE o.question_id = q.id) AS options
      FROM quiz_questions q LEFT JOIN quiz_answers a ON a.question_id = q.id AND a.attempt_id = $1 WHERE q.quiz_id = $2 ORDER BY array_position($4::uuid[], q.id)`, [attempt.id, attempt.quiz_id, reveal, attempt.question_order])
    return {
      quiz, questions: attempt.submitted_at && !reveal ? [] : questions,
      attempt: { id: attempt.id, submittedAt: attempt.submitted_at, remainingSeconds: attempt.expires_at && !attempt.submitted_at ? Math.max(0, Math.round((attempt.expires_at.getTime() - Date.now()) / 1000)) : null, score: attempt.score, maxScore: attempt.max_score, percent: attempt.percent, passed: attempt.passed },
    }
  })
  add('PUT', 'attempts/:id/answers', async context => {
    const { answers } = await context.body(z.object({ answers: answerList }))
    await transaction(async () => {
      const attempt = await ownAttempt(context, true)
      if (attempt.submitted_at || (attempt.expires_at && attempt.expires_at.getTime() + submitGraceSeconds * 1000 < Date.now())) throw new ApiError(409, 'This attempt is already finished.')
      await saveAnswers(attempt, answers)
    })
    return { ok: true }
  })
  add('POST', 'attempts/:id/submit', async context => {
    const { answers } = await context.body(z.object({ answers: answerList }))
    const courseId = await transaction(async () => {
      const attempt = await ownAttempt(context, true)
      if (attempt.submitted_at) throw new ApiError(409, 'This attempt was already submitted.')
      if (!attempt.expires_at || attempt.expires_at.getTime() + submitGraceSeconds * 1000 >= Date.now()) await saveAnswers(attempt, answers)
      return scoreAttempt(attempt)
    })
    await evaluateCompletion(context.user.id, courseId)
    return { ok: true }
  })

  add('GET', 'results', async context => ({ results: await studentResults(context.user.id) }))
  add('GET', 'analytics', async context => analytics(context.user.id))
  add('GET', 'achievements', async context => {
    await awardAchievements(context.user.id)
    const [items, metrics] = await Promise.all([studentAchievements(context.user.id), achievementMetrics(context.user.id)])
    return { achievements: items.map(item => ({ ...item, current: Math.min(item.target, Math.floor(metrics[item.metric])) })) }
  })
  add('GET', 'live-sessions', async context => ({ sessions: await studentSessions(context.user.id) }))
  // A certificate's code is what proves it, so it is only given out once an administrator has approved it.
  add('GET', 'certificates', async context => ({ certificates: await rows(`SELECT id, CASE WHEN status = 'approved' THEN code END AS code, status, level, review_note AS "reviewNote", course_id AS "courseId", kind, program_level AS "programLevel", credits, student_name AS "studentName", course_title AS "courseTitle", completed_at AS "completedAt", issued_at AS "issuedAt" FROM certificates WHERE student_id = $1 ORDER BY issued_at DESC`, [context.user.id]), platform: (await getSettings()).name }))
  add('GET', 'announcements', async context => ({ announcements: await studentAnnouncements(context.user.id, 'Student') }))

  add('GET', 'bookmarks', async context => ({ bookmarks: await rows(`SELECT b.id, b.created_at AS "createdAt", CASE WHEN b.course_id IS NOT NULL THEN 'course' WHEN b.lesson_id IS NOT NULL THEN 'lesson' ELSE 'resource' END AS kind, COALESCE(c.title, l.title, r.title) AS title, lc.title AS "courseTitle",
    c.id AS "courseId", COALESCE(l.id, r.lesson_id) AS "lessonId", r.id AS "resourceId", r.url, r.file_id AS "fileId"
    FROM bookmarks b LEFT JOIN courses c ON c.id = b.course_id LEFT JOIN lesson_resources r ON r.id = b.resource_id LEFT JOIN lessons l ON l.id = b.lesson_id LEFT JOIN lessons rl ON rl.id = r.lesson_id LEFT JOIN courses lc ON lc.id = COALESCE(l.course_id, rl.course_id) WHERE b.student_id = $1 ORDER BY b.created_at DESC`, [context.user.id]) }))
  add('PUT', 'bookmarks', async context => {
    const input = await context.body(z.object({ kind: z.enum(['course', 'lesson', 'resource']), id: field.id, saved: z.boolean() }))
    const column = { course: 'course_id', lesson: 'lesson_id', resource: 'resource_id' }[input.kind]
    if (!input.saved) { await run(`DELETE FROM bookmarks WHERE student_id = $1 AND ${column} = $2`, [context.user.id, input.id]); return { saved: false } }
    if (input.kind === 'course') { if (!await one("SELECT 1 FROM courses WHERE id = $1 AND (status = 'approved' OR EXISTS (SELECT 1 FROM enrollments WHERE course_id = $1 AND student_id = $2))", [input.id, context.user.id])) throw notFound('Course') }
    else {
      const source = await one<{ course_id: string }>(input.kind === 'lesson' ? 'SELECT course_id FROM lessons WHERE id = $1' : 'SELECT l.course_id FROM lesson_resources r JOIN lessons l ON l.id = r.lesson_id WHERE r.id = $1', [input.id])
      if (!source) throw notFound('Item')
      await activeEnrollment(context.user.id, source.course_id)
    }
    await run(`INSERT INTO bookmarks (student_id, ${column}) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [context.user.id, input.id])
    return { saved: true }
  })

  add('GET', 'parents', async context => {
    const me = (await one<{ managed: boolean }>('SELECT managed_by IS NOT NULL AS managed FROM users WHERE id = $1', [context.user.id]))!
    const [links, requests] = await Promise.all([
      rows(`SELECT l.id, l.status, l.created_at AS "createdAt", p.name, p.email, p.id IS NOT DISTINCT FROM (SELECT managed_by FROM users WHERE id = $1) AS manages FROM parent_child_links l JOIN users p ON p.id = l.parent_id
        WHERE (l.status = 'pending' AND l.requested_by = 'parent' AND l.student_email = lower($2)) OR (l.status = 'approved' AND l.student_id = $1) ORDER BY l.status DESC, l.created_at DESC`, [context.user.id, context.user.email]),
      rows(`SELECT id, parent_email AS email, status, created_at AS "createdAt" FROM parent_child_links WHERE student_id = $1 AND requested_by = 'student' AND status IN ('pending', 'rejected') ORDER BY created_at DESC LIMIT 20`, [context.user.id]),
    ])
    return { links, requests, managed: me.managed }
  })
  // The request stays unanswered if no parent uses that email, so it never reveals who has an account.
  add('POST', 'parents', async context => {
    const { email } = await context.body(z.object({ email: field.email }))
    await rateLimit(`link:${context.user.id}`, 20, 3600)
    const own = context.user.email?.toLowerCase()
    if (!own) throw new ApiError(403, 'Your parent looks after this account. Ask them to add another family member.')
    if (email === own) throw new ApiError(400, "Enter your parent's email address, not your own.", { email: "Enter your parent's email address, not your own." })
    const known = await one<{ status: string }>("SELECT l.status FROM parent_child_links l JOIN users p ON p.id = l.parent_id WHERE lower(p.email) = $1 AND ((l.status = 'approved' AND l.student_id = $2) OR (l.status = 'pending' AND l.requested_by = 'parent' AND l.student_email = $3)) LIMIT 1", [email, context.user.id, own])
    if (known) { const message = known.status === 'approved' ? 'You are already connected to this parent.' : 'This parent has already asked to connect. Approve their request instead.'; throw new ApiError(409, message, { email: message }) }
    if (!await one("INSERT INTO parent_child_links (requested_by, student_id, student_email, parent_email) VALUES ('student', $1, $2, $3) ON CONFLICT (student_id, parent_email) WHERE requested_by = 'student' AND status = 'pending' DO NOTHING RETURNING id", [context.user.id, own, email])) throw new ApiError(409, 'You have already asked this parent.', { email: 'You have already asked this parent.' })
    const parent = await one<{ id: string }>("SELECT id FROM users WHERE lower(email) = $1 AND role = 'Parent' AND is_active", [email])
    if (parent) await notify([parent.id], { type: 'link', title: 'Family link request', body: `${context.user.name} asked you to follow their learning.`, link: '/parent/children' })
    return { message: 'Request sent. If a parent account uses that email, they can approve it from their dashboard.' }
  })
  add('DELETE', 'parents/:id', async context => {
    if (!await run("UPDATE parent_child_links SET status = 'revoked', responded_at = now() WHERE id = $1 AND student_id = $2 AND requested_by = 'student' AND status = 'pending'", [context.params.id, context.user.id])) throw notFound('Request')
    return { ok: true }
  })
  add('POST', 'parents/:id', async context => {
    const { decision } = await context.body(z.object({ decision: z.enum(['approve', 'reject', 'remove']) }))
    if (decision === 'remove' && await one('SELECT 1 FROM users u JOIN parent_child_links l ON l.parent_id = u.managed_by WHERE u.id = $1 AND l.id = $2', [context.user.id, context.params.id])) throw new ApiError(403, 'This parent looks after your account and cannot be removed.')
    await transaction(async () => {
      const link = decision === 'remove'
        ? await one<{ parent_id: string }>("UPDATE parent_child_links SET status = 'revoked', responded_at = now() WHERE id = $1 AND student_id = $2 AND status = 'approved' RETURNING parent_id", [context.params.id, context.user.id])
        : await one<{ parent_id: string }>("UPDATE parent_child_links SET status = $3, student_id = CASE WHEN $3 = 'approved' THEN $2::uuid END, responded_at = now() WHERE id = $1 AND requested_by = 'parent' AND student_email = lower($4) AND status = 'pending' RETURNING parent_id", [context.params.id, context.user.id, decision === 'approve' ? 'approved' : 'rejected', context.user.email])
      if (!link) throw notFound('Request')
      if (decision === 'approve') await run("UPDATE parent_child_links SET status = 'revoked', responded_at = now() WHERE student_id = $1 AND requested_by = 'student' AND status = 'pending' AND parent_email = (SELECT lower(email) FROM users WHERE id = $2)", [context.user.id, link.parent_id])
      const outcome = { approve: 'approved', reject: 'denied', remove: 'removed' }[decision]
      await notify([link.parent_id], { type: 'link', title: `Family link ${outcome}`, body: decision === 'reject' ? `Your request for ${context.user.email} was denied.` : `${context.user.name} ${outcome} the family link.`, link: '/parent/children' })
    })
    return { ok: true }
  })
}
