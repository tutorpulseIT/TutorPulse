import { one, rows } from './db'
import type { SessionUser } from './http'
import { notify } from './services'
import { achievements, streak } from './progress'

export type StudentCourse = { id: string; title: string; status: string; progress: number; completedLessons: number; totalLessons: number; seconds: number; credits: number; creditsEarned: number | null; lastAccessedAt: Date | null }

export const studentCourses = (studentId: string) => rows<StudentCourse>(`SELECT c.id, c.title, c.description, c.thumbnail_file_id AS "thumbnailFileId", k.name AS category, t.name AS instructor, c.credits, e.credits_earned AS "creditsEarned", COALESCE(k.extracurricular, false) AS extracurricular, e.status, e.created_at AS "enrolledAt", e.completed_at AS "completedAt", e.last_accessed_at AS "lastAccessedAt",
    e.last_lesson_id AS "lastLessonId", (SELECT title FROM lessons WHERE id = e.last_lesson_id) AS "lastLessonTitle",
    (SELECT l.id FROM lessons l JOIN course_modules m ON m.id = l.module_id LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = $1 WHERE l.course_id = c.id AND p.completed_at IS NULL ORDER BY m.position, m.created_at, l.position, l.created_at LIMIT 1) AS "nextLessonId",
    s.total AS "totalLessons", s.done AS "completedLessons", CASE WHEN s.total = 0 THEN 0 ELSE round(100.0 * s.done / s.total)::int END AS progress,
    COALESCE((SELECT sum(seconds)::int FROM learning_activity a WHERE a.student_id = $1 AND a.course_id = c.id), 0) AS seconds
  FROM enrollments e JOIN courses c ON c.id = e.course_id LEFT JOIN categories k ON k.id = c.category_id LEFT JOIN users t ON t.id = c.teacher_id
  CROSS JOIN LATERAL (SELECT count(*)::int AS total, count(p.completed_at)::int AS done FROM lessons l LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = $1 WHERE l.course_id = c.id) s
  WHERE e.student_id = $1 AND e.status <> 'cancelled' ORDER BY e.last_accessed_at DESC NULLS LAST, e.created_at DESC`, [studentId])

export const courseModules = (studentId: string) => rows(`SELECT m.id, m.course_id AS "courseId", m.title, count(l.id)::int AS "totalLessons", count(p.completed_at)::int AS "completedLessons"
  FROM enrollments e JOIN course_modules m ON m.course_id = e.course_id LEFT JOIN lessons l ON l.module_id = m.id LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = $1
  WHERE e.student_id = $1 AND e.status IN ('active', 'completed') GROUP BY m.id ORDER BY m.position, m.created_at`, [studentId])

export type StudentAssignment = { id: string; title: string; state: 'pending' | 'submitted' | 'graded' | 'overdue'; dueAt: Date | null; courseTitle: string }
export const studentAssignments = (studentId: string) => rows<StudentAssignment>(`SELECT a.id, a.title, a.description, a.course_id AS "courseId", c.title AS "courseTitle", t.name AS teacher, a.due_at AS "dueAt", a.total_marks AS "totalMarks", a.submission_type AS "submissionType", a.allow_late AS "allowLate",
    s.submitted_at AS "submittedAt", s.is_late AS "isLate", s.marks::float AS marks, s.feedback, s.graded_at AS "gradedAt",
    CASE WHEN s.status = 'graded' THEN 'graded' WHEN s.status = 'submitted' THEN 'submitted' WHEN a.due_at < now() THEN 'overdue' ELSE 'pending' END AS state, COALESCE(s.status = 'returned', false) AS "needsRevision"
  FROM assignments a JOIN courses c ON c.id = a.course_id JOIN enrollments e ON e.course_id = c.id AND e.student_id = $1 AND e.status IN ('active', 'completed') LEFT JOIN users t ON t.id = c.teacher_id
  LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = $1
  WHERE a.status = 'published' ORDER BY a.due_at NULLS LAST, a.created_at DESC`, [studentId])

export type StudentQuiz = { id: string; title: string; attempts: number; maxAttempts: number | null; passed: boolean; dueAt: Date | null; courseTitle: string }
export const studentQuizzes = (studentId: string) => rows<StudentQuiz>(`SELECT q.id, q.title, q.description, q.course_id AS "courseId", c.title AS "courseTitle", q.due_at AS "dueAt", q.time_limit_minutes AS "timeLimitMinutes", q.max_attempts AS "maxAttempts", q.passing_percent AS "passingPercent",
    (SELECT count(*)::int FROM quiz_questions x WHERE x.quiz_id = q.id) AS "questionCount", (SELECT COALESCE(sum(marks), 0)::int FROM quiz_questions x WHERE x.quiz_id = q.id) AS "totalMarks",
    count(a.submitted_at)::int AS attempts, max(a.percent) AS "bestPercent", COALESCE(bool_or(a.passed), false) AS passed, (array_agg(a.id) FILTER (WHERE a.id IS NOT NULL AND a.submitted_at IS NULL))[1] AS "openAttemptId"
  FROM quizzes q JOIN courses c ON c.id = q.course_id JOIN enrollments e ON e.course_id = c.id AND e.student_id = $1 AND e.status IN ('active', 'completed') LEFT JOIN quiz_attempts a ON a.quiz_id = q.id AND a.student_id = $1
  WHERE q.status = 'published' GROUP BY q.id, c.title ORDER BY q.due_at NULLS LAST, q.created_at DESC`, [studentId])

export type Result = { kind: 'quiz' | 'assignment'; id: string; title: string; courseId: string; courseTitle: string; percent: number; date: Date; passed: boolean | null }
export const studentResults = (studentId: string) => rows<Result>(`SELECT * FROM (
    SELECT 'quiz' AS kind, a.id, q.title, c.id AS "courseId", c.title AS "courseTitle", a.score::float AS score, a.max_score::float AS "maxScore", a.percent, a.passed, NULL AS feedback, a.submitted_at AS date
      FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id JOIN courses c ON c.id = q.course_id WHERE a.student_id = $1 AND a.submitted_at IS NOT NULL
    UNION ALL
    SELECT 'assignment', s.assignment_id, a.title, c.id, c.title, s.marks::float, a.total_marks::float, round(100 * s.marks / a.total_marks)::int, NULL, s.feedback, s.graded_at
      FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id WHERE s.student_id = $1 AND s.status = 'graded') r ORDER BY date DESC`, [studentId])

export const averages = (studentId: string) => one<{ quiz: number | null; assignment: number | null }>(`SELECT
  (SELECT round(avg(best))::int FROM (SELECT max(percent) AS best FROM quiz_attempts WHERE student_id = $1 AND submitted_at IS NOT NULL GROUP BY quiz_id) q) AS quiz,
  (SELECT round(avg(100 * s.marks / a.total_marks))::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE s.student_id = $1 AND s.status = 'graded') AS assignment`, [studentId])

export const dailyActivity = (studentId: string, days: number) => rows<{ day: string; minutes: number }>(`SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(round(sum(a.seconds) / 60.0), 0)::int AS minutes
  FROM generate_series(current_date - ($2::int - 1), current_date, '1 day') d LEFT JOIN learning_activity a ON a.day = d::date AND a.student_id = $1 GROUP BY d ORDER BY d`, [studentId, days])

export const recentActivity = (studentId: string) => rows(`SELECT * FROM (
    SELECT 'lesson' AS kind, l.title, c.title AS detail, p.completed_at AS date FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id JOIN courses c ON c.id = l.course_id WHERE p.student_id = $1 AND p.completed_at IS NOT NULL
    UNION ALL SELECT 'quiz', q.title, a.percent || '% scored', a.submitted_at FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.student_id = $1 AND a.submitted_at IS NOT NULL
    UNION ALL SELECT 'assignment', a.title, 'Assignment submitted', s.submitted_at FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE s.student_id = $1
    UNION ALL SELECT 'enrollment', c.title, CASE WHEN e.status = 'pending' THEN 'Waiting for payment confirmation' ELSE 'Enrolled in course' END, e.created_at FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = $1 AND e.status <> 'cancelled') x ORDER BY date DESC LIMIT 8`, [studentId])

export const studentAchievements = async (studentId: string) => {
  const earned = await rows<{ code: string; earned_at: Date }>('SELECT code, earned_at FROM student_achievements WHERE student_id = $1', [studentId])
  return achievements.map(item => ({ ...item, earnedAt: earned.find(row => row.code === item.code)?.earned_at ?? null }))
}

export async function overview(studentId: string) {
  const [courses, assignments, quizzes, average, weekly, recent, earned, profile, streakDays] = await Promise.all([
    studentCourses(studentId), studentAssignments(studentId), studentQuizzes(studentId), averages(studentId), dailyActivity(studentId, 7), recentActivity(studentId), studentAchievements(studentId),
    one<{ weekly_goal_minutes: number; learning_goals: string | null }>('SELECT weekly_goal_minutes, learning_goals FROM student_profiles WHERE user_id = $1', [studentId]),
    streak(studentId),
  ])
  const enrolled = courses.filter(course => course.status !== 'pending')
  return {
    stats: { enrolled: enrolled.length, completed: enrolled.filter(course => course.status === 'completed').length, creditsEarned: enrolled.reduce((sum, course) => sum + (course.status === 'completed' ? course.creditsEarned ?? 0 : 0), 0), creditsInProgress: enrolled.reduce((sum, course) => sum + (course.status === 'active' ? course.credits : 0), 0), minutes: Math.round(enrolled.reduce((sum, course) => sum + course.seconds, 0) / 60), averageQuiz: average!.quiz, averageAssignment: average!.assignment },
    courses,
    assignments: assignments.filter(item => item.state === 'pending' || item.state === 'overdue').slice(0, 5),
    quizzes: quizzes.filter(quiz => !quiz.passed && (quiz.maxAttempts === null || quiz.attempts < quiz.maxAttempts)).slice(0, 5),
    streak: streakDays, weekly, recent, achievements: earned.filter(item => item.earnedAt).slice(0, 4),
    goal: { targetMinutes: profile?.weekly_goal_minutes ?? 120, minutes: weekly.reduce((sum, day) => sum + day.minutes, 0), text: profile?.learning_goals ?? null },
  }
}

export async function analytics(studentId: string) {
  const [courses, average, daily, results, weeks, streakDays] = await Promise.all([
    studentCourses(studentId), averages(studentId), dailyActivity(studentId, 14), studentResults(studentId),
    rows(`SELECT to_char(w, 'YYYY-MM-DD') AS week, (SELECT count(*)::int FROM lesson_progress p WHERE p.student_id = $1 AND p.completed_at >= w AND p.completed_at < w + interval '7 days') AS lessons,
      (SELECT round(COALESCE(sum(seconds), 0) / 60.0)::int FROM learning_activity a WHERE a.student_id = $1 AND a.day >= w::date AND a.day < w::date + 7) AS minutes
      FROM generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), '7 days') w ORDER BY w`, [studentId]),
    streak(studentId),
  ])
  const active = courses.filter(course => course.status !== 'pending')
  const lessons = active.reduce((sum, course) => ({ done: sum.done + course.completedLessons, total: sum.total + course.totalLessons }), { done: 0, total: 0 })
  const byCourse = active.map(course => {
    const scores = results.filter(result => result.courseId === course.id)
    return { id: course.id, title: course.title, progress: course.progress, minutes: Math.round(course.seconds / 60), average: scores.length ? Math.round(scores.reduce((sum, item) => sum + item.percent, 0) / scores.length) : null }
  })
  return { overall: lessons.total ? Math.round(100 * lessons.done / lessons.total) : 0, lessons, minutes: Math.round(active.reduce((sum, course) => sum + course.seconds, 0) / 60), average, streak: streakDays, daily, weeks, byCourse, scores: results.slice(0, 12).reverse() }
}

export const studentAnnouncements = (studentId: string, audience: 'Student' | 'Parent') => rows(`SELECT a.id, a.title, a.body, a.created_at AS "createdAt", c.title AS "courseTitle", u.name AS author
  FROM announcements a LEFT JOIN courses c ON c.id = a.course_id LEFT JOIN users u ON u.id = a.author_id
  WHERE (a.course_id IS NULL AND a.audience IN ('All', $2)) OR EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = a.course_id AND e.student_id = $1 AND e.status IN ('active', 'completed'))
  ORDER BY a.created_at DESC LIMIT 50`, [studentId, audience])

// There is no scheduler on the Worker, so due-soon reminders are created when the person opens the app. The dedupe key keeps each one unique.
export async function ensureReminders(user: SessionUser) {
  if (user.role !== 'Student' && user.role !== 'Parent') return
  const due = await rows<{ kind: 'assignment' | 'quiz'; id: string; title: string; course: string; student_id: string; name: string; due: string }>(`SELECT x.kind, x.id, x.title, c.title AS course, u.id AS student_id, u.name, x.due_at::text AS due FROM (
      SELECT 'assignment' AS kind, id, title, course_id, due_at FROM assignments WHERE status = 'published' UNION ALL SELECT 'quiz', id, title, course_id, due_at FROM quizzes WHERE status = 'published') x
    JOIN courses c ON c.id = x.course_id JOIN enrollments e ON e.course_id = c.id AND e.status IN ('active', 'completed') JOIN users u ON u.id = e.student_id
    WHERE x.due_at BETWEEN now() AND now() + interval '48 hours'
      AND (u.id = $1 OR EXISTS (SELECT 1 FROM parent_child_links l WHERE l.parent_id = $1 AND l.student_id = u.id AND l.status = 'approved'))
      AND NOT EXISTS (SELECT 1 FROM assignment_submissions s WHERE s.assignment_id = x.id AND s.student_id = u.id AND s.status <> 'returned')
      AND NOT EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.quiz_id = x.id AND a.student_id = u.id AND a.submitted_at IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = $1 AND n.dedupe_key = 'due:' || x.id || ':' || u.id || ':' || x.due_at::text)`, [user.id])
  for (const item of due) {
    await notify([user.id], {
      type: user.role === 'Parent' || item.kind === 'assignment' ? 'assignment' : 'quiz',
      title: `Due soon: ${item.title}`,
      body: user.role === 'Parent' ? `${item.name} has work due in ${item.course}.` : `This ${item.kind} in ${item.course} is due within 48 hours.`,
      link: user.role === 'Parent' ? `/parent/assignments?child=${item.student_id}` : item.kind === 'assignment' ? `/student/assignments/${item.id}` : `/student/quizzes/${item.id}`,
      dedupe: `due:${item.id}:${item.student_id}:${item.due}`,
    })
  }
}
