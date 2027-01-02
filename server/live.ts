import { z } from 'zod'
import { one, rows, run } from './db'
import { ApiError, field, notFound, isUuid, type SessionUser } from './http'
import { courseStudentIds, notify, ownedCourse } from './services'

export const liveInput = z.object({
  courseId: field.id, title: field.text('Title', 150, 3), link: field.link,
  startsAt: z.iso.datetime({ offset: true, error: 'Choose the date and time.' }),
  durationMinutes: z.number({ error: 'Enter the length in minutes.' }).int('Use whole minutes.').min(5, 'Use at least 5 minutes.').max(480, 'Use 480 minutes or fewer.'),
})

const columns = `s.id, s.title, s.link, s.starts_at AS "startsAt", s.duration_minutes AS "durationMinutes", c.id AS "courseId", c.title AS "courseTitle", c.student_group AS "studentGroup", t.name AS instructor,
  s.starts_at + make_interval(mins => s.duration_minutes) < now() AS ended, s.starts_at <= now() AS started`
const source = 'FROM live_sessions s JOIN courses c ON c.id = s.course_id LEFT JOIN users t ON t.id = c.teacher_id'
// Sessions still to finish come first, soonest on top, followed by the most recent past ones.
const order = `ORDER BY ended, CASE WHEN s.starts_at + make_interval(mins => s.duration_minutes) >= now() THEN s.starts_at END, s.starts_at DESC LIMIT 60`

export const teacherSessions = (teacherId: string) => rows(`SELECT ${columns} ${source} WHERE c.teacher_id = $1 ${order}`, [teacherId])
export const studentSessions = (studentId: string) => rows(`SELECT ${columns} ${source} JOIN enrollments e ON e.course_id = c.id AND e.student_id = $1 AND e.status IN ('active', 'completed') ${order}`, [studentId])

export async function scheduleSession(teacher: SessionUser, input: z.infer<typeof liveInput>) {
  const course = await ownedCourse(teacher, input.courseId)
  if (course.status !== 'approved') throw new ApiError(409, 'Live classes can be scheduled once the course is approved.')
  if (new Date(input.startsAt).getTime() <= Date.now()) throw new ApiError(400, 'Choose a time in the future.', { startsAt: 'Choose a time in the future.' })
  const session = await one('INSERT INTO live_sessions (course_id, title, starts_at, duration_minutes, link) VALUES ($1, $2, $3, $4, $5) RETURNING id', [course.id, input.title, input.startsAt, input.durationMinutes, input.link])
  await notify(await courseStudentIds(course.id), { type: 'course', title: `Live class: ${input.title}`, body: `A live class was scheduled for ${course.title}.`, link: '/student/live' })
  return { session }
}

export async function cancelSession(teacherId: string, id: string) {
  if (!isUuid(id) || !await run('DELETE FROM live_sessions s USING courses c WHERE s.id = $1 AND c.id = s.course_id AND c.teacher_id = $2', [id, teacherId])) throw notFound('Live class')
  return { ok: true }
}
