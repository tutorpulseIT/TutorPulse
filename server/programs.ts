import { eligibleFor, notEligible } from '../lib/models'
import { one, rows, run, transaction } from './db'
import { ApiError, notFound, type SessionUser } from './http'
import { adminIds, enroll, notify, notifyParents } from './services'

export const certificateCode = () => `TP-${crypto.randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`

// Every program with its courses, as one student sees it. Unpublished programs stay visible to students who already joined.
export const studentPrograms = (studentId: string) => rows(`SELECT p.id, p.title, p.description, p.level, p.student_group AS "studentGroup", m.enrolled_at AS "enrolledAt", m.completed_at AS "completedAt",
    (SELECT code FROM certificates x WHERE x.program_id = p.id AND x.student_id = $1 AND x.status = 'approved') AS "certificateCode",
    sum(c.credits)::int AS "totalCredits", COALESCE(sum(e.credits_earned) FILTER (WHERE e.status = 'completed'), 0)::int AS "earnedCredits",
    json_agg(json_build_object('id', c.id, 'title', c.title, 'credits', c.credits, 'priceCents', c.price_cents, 'status', e.status,
      'available', c.status = 'approved' AND c.enrollment_open) ORDER BY pc.position) AS courses
  FROM programs p JOIN program_courses pc ON pc.program_id = p.id JOIN courses c ON c.id = pc.course_id
  LEFT JOIN program_enrollments m ON m.program_id = p.id AND m.student_id = $1
  LEFT JOIN enrollments e ON e.course_id = c.id AND e.student_id = $1 AND e.status <> 'cancelled'
  WHERE p.published OR m.student_id IS NOT NULL
  GROUP BY p.id, m.enrolled_at, m.completed_at
  ORDER BY array_position(ARRAY['preprimary', 'school', 'intermediate', 'diploma'], p.level), p.title`, [studentId])

// Awards every joined program whose courses are now all complete. The update claims each one, so it is awarded once.
export async function evaluatePrograms(studentId: string) {
  await transaction(async () => {
    const finished = await rows<{ id: string; title: string; level: string; name: string; credits: number }>(`UPDATE program_enrollments m SET completed_at = now() FROM programs p, users u
      WHERE m.student_id = $1 AND m.completed_at IS NULL AND p.id = m.program_id AND u.id = m.student_id
        AND EXISTS (SELECT 1 FROM program_courses WHERE program_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM program_courses pc WHERE pc.program_id = p.id AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = pc.course_id AND e.student_id = $1 AND e.status = 'completed'))
      RETURNING p.id, p.title, p.level, u.name,
        (SELECT sum(e.credits_earned)::int FROM program_courses pc JOIN enrollments e ON e.course_id = pc.course_id AND e.student_id = $1 WHERE pc.program_id = p.id) AS credits`, [studentId])
    for (const program of finished) {
      await run(`INSERT INTO certificates (code, student_id, program_id, kind, program_level, credits, student_name, course_title, completed_at)
        VALUES ($1, $2, $3, 'program', $4, $5, $6, $7, now()) ON CONFLICT (student_id, program_id) DO NOTHING`, [certificateCode(), studentId, program.id, program.level, program.credits, program.name, program.title])
      await notify([studentId], { type: 'course', title: 'Program completed', body: `You completed ${program.title}. Your certificate is waiting for approval.`, link: '/student/certificates' })
      await notify(await adminIds(), { type: 'course', title: 'Certificate to approve', body: `${program.name} completed ${program.title}.`, link: '/admin/certificates' })
      await notifyParents(studentId, { type: 'course', title: 'Program completed', body: `${program.name} completed ${program.title}.`, link: `/parent/progress?child=${studentId}` })
    }
  })
}

// Joins a program and every course in it that the student does not already have. Paid courses wait for confirmation as usual.
export async function joinProgram(user: SessionUser, programId: string) {
  const result = await transaction(async () => {
    const program = await one<{ published: boolean; student_group: string; joined: boolean; class_group: string | null }>(`SELECT published, student_group, EXISTS (SELECT 1 FROM program_enrollments WHERE program_id = p.id AND student_id = $2) AS joined,
      (SELECT class_group FROM student_profiles WHERE user_id = $2) AS class_group FROM programs p WHERE id = $1 FOR SHARE`, [programId, user.id])
    if (!program?.published) throw notFound('Program')
    if (!program.joined && !eligibleFor(program.student_group, program.class_group)) throw new ApiError(403, notEligible('program', program.student_group, program.class_group))
    const missing = await rows<{ id: string; title: string; available: boolean }>(`SELECT c.id, c.title, c.status = 'approved' AND c.enrollment_open AS available FROM program_courses pc JOIN courses c ON c.id = pc.course_id
      WHERE pc.program_id = $1 AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $2 AND e.status <> 'cancelled') ORDER BY pc.position`, [programId, user.id])
    const closed = missing.filter(course => !course.available)
    if (closed.length) throw new ApiError(409, `This program cannot be joined right now because enrollment is closed for ${closed.map(course => course.title).join(', ')}.`)
    await run('INSERT INTO program_enrollments (program_id, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [programId, user.id])
    let waiting = 0
    for (const course of missing) if ((await enroll(user, user, course.id)).enrollment.status === 'pending') waiting++
    return { joined: missing.length, waiting }
  })
  await evaluatePrograms(user.id)
  return result
}
