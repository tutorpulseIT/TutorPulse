import { z } from 'zod'
import { one, rows, run, transaction } from './db'
import { ApiError, field, like, notFound, paged, isUuid, type Context } from './http'
import { audit, notify, notifyParents } from './services'
import { studentGroups } from '../lib/models'

export const reviewInput = z.object({ decision: z.enum(['approve', 'reject']), note: field.optionalText('Reason', 500) })

// The administrator's queue, with the evidence needed to decide whether the work was really completed.
export async function certificateRequests(context: Context) {
  const page = context.page(15)
  const status = context.choice('status', ['pending', 'approved', 'rejected'] as const)
  return paged(await rows<{ total: number }>(`SELECT x.id, x.code, x.status, x.kind, x.level, x.program_level AS "programLevel", x.credits, x.student_name AS "studentName", x.course_title AS "courseTitle", x.completed_at AS "completedAt", x.review_note AS "reviewNote",
      COALESCE(c.student_group, p.student_group) AS "studentGroup", t.name AS instructor,
      CASE WHEN c.id IS NOT NULL THEN (SELECT count(*)::int FROM lessons WHERE course_id = c.id) END AS "lessonsTotal",
      CASE WHEN c.id IS NOT NULL THEN (SELECT count(*)::int FROM lessons l JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.student_id = x.student_id AND lp.completed_at IS NOT NULL WHERE l.course_id = c.id) END AS "lessonsDone",
      (SELECT round(avg(best))::int FROM (SELECT max(a.percent) AS best FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.course_id = c.id AND a.student_id = x.student_id AND a.submitted_at IS NOT NULL GROUP BY q.id) best) AS "quizPercent",
      (SELECT round(avg(100.0 * s.marks / a.total_marks))::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE a.course_id = c.id AND s.student_id = x.student_id AND s.status = 'graded') AS "assignmentPercent",
      count(*) OVER ()::int AS total
    FROM certificates x LEFT JOIN courses c ON c.id = x.course_id LEFT JOIN programs p ON p.id = x.program_id LEFT JOIN users t ON t.id = c.teacher_id
    WHERE ($1::text IS NULL OR x.status = $1) AND ($2::text IS NULL OR x.student_name ILIKE $2 OR x.course_title ILIKE $2) AND ($3::text IS NULL OR COALESCE(c.student_group, p.student_group) = $3)
    ORDER BY (x.status = 'pending') DESC, x.completed_at DESC, x.id LIMIT $4 OFFSET $5`,
  [status, like(context.text('q')), context.choice('class', ['All', ...studentGroups]), page.size, page.offset]), page)
}

export async function reviewCertificate(context: Context, { decision, note }: z.infer<typeof reviewInput>) {
  const { id } = context.params
  if (!isUuid(id)) throw notFound('Certificate')
  if (decision === 'reject' && !note) throw new ApiError(400, 'Tell the student why it was not approved.', { note: 'Give a reason.' })
  await transaction(async () => {
    const item = await one<{ status: string; student_id: string; student_name: string; course_title: string }>('SELECT status, student_id, student_name, course_title FROM certificates WHERE id = $1 FOR UPDATE', [id])
    if (!item) throw notFound('Certificate')
    // An approved certificate may already have been shared, so it is not taken back here.
    if (item.status === 'approved') throw new ApiError(409, 'This certificate is already approved.')
    const approved = decision === 'approve'
    await run('UPDATE certificates SET status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now(), issued_at = CASE WHEN $2 = \'approved\' THEN now() ELSE issued_at END WHERE id = $1', [id, approved ? 'approved' : 'rejected', approved ? '' : note, context.user.id])
    await audit(context.user, approved ? 'certificate.approve' : 'certificate.reject', { type: 'certificate', id, label: `${item.student_name}: ${item.course_title}` }, approved ? {} : { note })
    await notify([item.student_id], approved
      ? { type: 'course', title: 'Certificate approved', body: `Your certificate for ${item.course_title} is ready to download.`, link: '/student/certificates' }
      : { type: 'course', title: 'Certificate not approved', body: `${item.course_title}: ${note}`, link: '/student/certificates' })
    if (approved) await notifyParents(item.student_id, { type: 'course', title: 'Certificate approved', body: `${item.student_name} received a certificate for ${item.course_title}.`, link: `/parent/progress?child=${item.student_id}` })
  })
  return { ok: true }
}
