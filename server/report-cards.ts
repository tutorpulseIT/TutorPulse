import { z } from 'zod'
import { gradeFor, overallScore, reportAreas, reportGrades, reportRatings, reportTerms, type ReportScores } from '../lib/models'
import { one, rows, run } from './db'
import { ApiError, field, notFound, type SessionUser } from './http'
import { notify, notifyParents } from './services'

const select = `SELECT r.id, r.student_id AS "studentId", s.name AS "studentName", p.class_group AS "classGroup", r.course_id AS "courseId", c.title AS "courseTitle", t.name AS "teacherName", r.term,
  r.lessons_done AS "lessonsDone", r.lessons_total AS "lessonsTotal", r.quiz_percent AS "quizPercent", r.assignment_percent AS "assignmentPercent", r.exam_percent AS "examPercent", r.overall_percent AS "overallPercent",
  r.grade, r.ratings, r.strengths, r.improvements, r.remarks, r.published_at AS "publishedAt", r.updated_at AS "updatedAt"
  FROM report_cards r JOIN users s ON s.id = r.student_id JOIN courses c ON c.id = r.course_id LEFT JOIN users t ON t.id = r.teacher_id LEFT JOIN student_profiles p ON p.user_id = r.student_id`

// Students and parents see only what the teacher has published.
export const publishedReportCards = (studentId: string) => rows(`${select} WHERE r.student_id = $1 AND r.published_at IS NOT NULL ORDER BY r.published_at DESC`, [studentId])

const scores = (studentId: string, courseId: string) => one<ReportScores>(`SELECT
  (SELECT count(*)::int FROM lessons l JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = $1 AND p.completed_at IS NOT NULL WHERE l.course_id = $2) AS "lessonsDone",
  (SELECT count(*)::int FROM lessons WHERE course_id = $2) AS "lessonsTotal",
  (SELECT round(avg(best))::int FROM (SELECT max(a.percent) AS best FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.course_id = $2 AND a.student_id = $1 AND a.submitted_at IS NOT NULL GROUP BY q.id) x) AS "quizPercent",
  (SELECT round(avg(100.0 * s.marks / a.total_marks))::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE a.course_id = $2 AND s.student_id = $1 AND s.status = 'graded') AS "assignmentPercent"`, [studentId, courseId])

// The teacher's own courses that this student has joined, with today's scores and any report cards already written.
export async function teacherReportCards(teacherId: string, studentId: string) {
  const courses = await rows<{ id: string; title: string }>("SELECT c.id, c.title FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = $1 AND e.student_id = $2 AND e.status IN ('active', 'completed') ORDER BY lower(c.title)", [teacherId, studentId])
  if (!courses.length) throw notFound('Student')
  return {
    courses: await Promise.all(courses.map(async course => ({ ...course, ...await scores(studentId, course.id) }))),
    cards: await rows(`${select} WHERE r.student_id = $1 AND c.teacher_id = $2 ORDER BY r.updated_at DESC`, [studentId, teacherId]),
  }
}

const rating = z.enum(reportRatings).optional()
export const reportInput = z.object({
  courseId: field.id, term: z.enum(reportTerms, { error: 'Choose a term.' }),
  examPercent: z.number().int('Use whole marks.').min(0, 'Use 0 to 100.').max(100, 'Use 0 to 100.').nullable().default(null),
  grade: z.enum(reportGrades).nullable().default(null),
  ratings: z.object(Object.fromEntries(Object.keys(reportAreas).map(key => [key, rating])) as Record<keyof typeof reportAreas, typeof rating>).default({}),
  strengths: field.optionalText('Strengths', 1000), improvements: field.optionalText('Areas to improve', 1000), remarks: field.text('Remarks', 2000, 3),
  publish: z.boolean(),
})

export async function saveReportCard(teacher: SessionUser, studentId: string, input: z.infer<typeof reportInput>) {
  const course = await one<{ title: string; name: string }>("SELECT c.title, u.name FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN users u ON u.id = e.student_id WHERE c.id = $1 AND c.teacher_id = $2 AND e.student_id = $3 AND e.status IN ('active', 'completed')", [input.courseId, teacher.id, studentId])
  if (!course) throw notFound('Student')
  const now = (await scores(studentId, input.courseId))!
  const overall = overallScore(now.quizPercent, now.assignmentPercent, input.examPercent)
  const grade = input.grade ?? (overall === null ? null : gradeFor(overall))
  if (!grade) throw new ApiError(400, 'There are no marks yet. Choose a grade or enter test marks.', { grade: 'Choose a grade.' })
  await run(`INSERT INTO report_cards AS r (student_id, course_id, teacher_id, term, lessons_done, lessons_total, quiz_percent, assignment_percent, exam_percent, overall_percent, grade, ratings, strengths, improvements, remarks, published_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, CASE WHEN $16 THEN now() END)
    ON CONFLICT (student_id, course_id, term) DO UPDATE SET teacher_id = $3, lessons_done = $5, lessons_total = $6, quiz_percent = $7, assignment_percent = $8, exam_percent = $9, overall_percent = $10, grade = $11, ratings = $12, strengths = $13, improvements = $14, remarks = $15,
      published_at = CASE WHEN $16 THEN now() END, updated_at = now()`,
    [studentId, input.courseId, teacher.id, input.term, now.lessonsDone, now.lessonsTotal, now.quizPercent, now.assignmentPercent, input.examPercent, overall, grade, JSON.stringify(input.ratings), input.strengths, input.improvements, input.remarks, input.publish])
  if (input.publish) {
    await notify([studentId], { type: 'grade', title: `Report card: ${course.title}`, body: `Your ${input.term} report card is ready.`, link: '/student/report-cards' })
    await notifyParents(studentId, { type: 'grade', title: `Report card: ${course.title}`, body: `${course.name}'s ${input.term} report card is ready.`, link: `/parent/report-cards?child=${studentId}` })
  }
  return { ok: true }
}
