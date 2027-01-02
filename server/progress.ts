import { one, rows, run, transaction } from './db'
import { adminIds, notify, notifyParents } from './services'
import { certificateCode, evaluatePrograms } from './programs'

export const achievements = [
  { code: 'first-lesson', title: 'First step', requirement: 'Complete your first lesson', metric: 'lessons', target: 1 },
  { code: 'ten-lessons', title: 'Steady learner', requirement: 'Complete 10 lessons', metric: 'lessons', target: 10 },
  { code: 'fifty-lessons', title: 'Deep diver', requirement: 'Complete 50 lessons', metric: 'lessons', target: 50 },
  { code: 'first-course', title: 'Course finisher', requirement: 'Complete your first course', metric: 'courses', target: 1 },
  { code: 'three-courses', title: 'Well rounded', requirement: 'Complete 3 courses', metric: 'courses', target: 3 },
  { code: 'first-pass', title: 'Quiz passed', requirement: 'Pass your first quiz', metric: 'passes', target: 1 },
  { code: 'perfect-score', title: 'Full marks', requirement: 'Score 100% on a quiz', metric: 'perfect', target: 1 },
  { code: 'five-hours', title: 'Five focused hours', requirement: 'Spend 5 hours learning', metric: 'hours', target: 5 },
  { code: 'week-streak', title: 'Seven-day rhythm', requirement: 'Learn on 7 days in a row', metric: 'streak', target: 7 },
] as const

export async function streak(studentId: string) {
  const days = (await rows<{ ago: number }>('SELECT DISTINCT current_date - day AS ago FROM learning_activity WHERE student_id = $1 ORDER BY 1', [studentId])).map(row => row.ago)
  let next = days[0] === 1 ? 1 : 0
  let length = 0
  for (const ago of days) { if (ago !== next) break; length++; next++ }
  return length
}

export async function achievementMetrics(studentId: string) {
  const counts = await one<{ lessons: number; courses: number; passes: number; perfect: number; hours: number }>(`SELECT
    (SELECT count(*)::int FROM lesson_progress WHERE student_id = $1 AND completed_at IS NOT NULL) AS lessons,
    (SELECT count(*)::int FROM enrollments WHERE student_id = $1 AND completed_at IS NOT NULL) AS courses,
    (SELECT count(DISTINCT quiz_id)::int FROM quiz_attempts WHERE student_id = $1 AND passed) AS passes,
    (SELECT count(*)::int FROM quiz_attempts WHERE student_id = $1 AND percent = 100) AS perfect,
    (SELECT COALESCE(sum(seconds), 0)::float / 3600 FROM learning_activity WHERE student_id = $1) AS hours`, [studentId])
  return { ...counts!, streak: await streak(studentId) }
}

export async function awardAchievements(studentId: string) {
  const metrics = await achievementMetrics(studentId)
  for (const item of achievements) {
    if (metrics[item.metric] < item.target) continue
    if (await run('INSERT INTO student_achievements (student_id, code) VALUES ($1, $2) ON CONFLICT DO NOTHING', [studentId, item.code])) {
      await notify([studentId], { type: 'achievement', title: `Achievement earned: ${item.title}`, body: item.requirement, link: '/student/achievements' })
    }
  }
}

// Marks the course complete and issues the certificate once every completion requirement is met.
export async function evaluateCompletion(studentId: string, courseId: string) {
  await transaction(async () => {
    const enrollment = await one<{ status: string }>("SELECT status FROM enrollments WHERE student_id = $1 AND course_id = $2 AND status = 'active' FOR UPDATE", [studentId, courseId])
    if (!enrollment) return
    const state = await one<{ title: string; credits: number; level: string | null; activity: boolean; name: string; lessons: number; done: number; required: boolean; open_quizzes: number; open_assignments: number }>(`SELECT c.title, c.credits, c.difficulty AS level, COALESCE((SELECT extracurricular FROM categories WHERE id = c.category_id), false) AS activity, u.name, c.require_assessments AS required,
      (SELECT count(*)::int FROM lessons WHERE course_id = c.id) AS lessons,
      (SELECT count(*)::int FROM lessons l JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = u.id AND p.completed_at IS NOT NULL WHERE l.course_id = c.id) AS done,
      (SELECT count(*)::int FROM quizzes q WHERE q.course_id = c.id AND q.status = 'published' AND NOT EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.student_id = u.id AND a.passed)) AS open_quizzes,
      (SELECT count(*)::int FROM assignments a WHERE a.course_id = c.id AND a.status = 'published' AND NOT EXISTS (SELECT 1 FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.student_id = u.id AND s.status = 'graded')) AS open_assignments
      FROM courses c, users u WHERE c.id = $2 AND u.id = $1`, [studentId, courseId])
    if (!state || state.lessons === 0 || state.done < state.lessons) return
    if (state.required && (state.open_quizzes > 0 || state.open_assignments > 0)) return
    await run("UPDATE enrollments SET status = 'completed', completed_at = now(), credits_earned = $3 WHERE student_id = $1 AND course_id = $2", [studentId, courseId, state.credits])
    await run('INSERT INTO certificates (code, student_id, course_id, student_name, course_title, completed_at, kind, credits, level) VALUES ($1, $2, $3, $4, $5, now(), $6, $7, $8) ON CONFLICT (student_id, course_id) DO NOTHING', [certificateCode(), studentId, courseId, state.name, state.title, state.activity ? 'activity' : 'course', state.credits, state.level])
    await notify([studentId], { type: 'course', title: 'Course completed', body: `You completed ${state.title}. Your certificate is waiting for approval.`, link: '/student/certificates' })
    await notify(await adminIds(), { type: 'course', title: 'Certificate to approve', body: `${state.name} completed ${state.title}.`, link: '/admin/certificates' })
    await notifyParents(studentId, { type: 'course', title: 'Course completed', body: `${state.name} completed ${state.title}.`, link: `/parent/progress?child=${studentId}` })
  })
  await evaluatePrograms(studentId)
  await awardAchievements(studentId)
}
