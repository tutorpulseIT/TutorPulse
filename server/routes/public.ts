import { one, rows } from '../db'
import { isUuid, like, notFound, paged, type Router } from '../http'
import { getSettings } from '../services'
import { studentGroups } from '../../lib/models'

export const courseCardColumns = `c.id, c.title, c.description, c.difficulty, c.duration_minutes AS "durationMinutes", c.price_cents AS "priceCents", c.thumbnail_file_id AS "thumbnailFileId", c.credits, c.student_group AS "studentGroup", COALESCE(k.extracurricular, false) AS extracurricular,
  c.category_id AS "categoryId", k.name AS category, t.name AS instructor,
  (SELECT count(*)::int FROM lessons l WHERE l.course_id = c.id) AS "lessonCount",
  (SELECT count(*)::int FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('active', 'completed')) AS "enrollmentCount",
  (SELECT round(avg(rating), 1)::float FROM course_reviews r WHERE r.course_id = c.id) AS rating,
  (SELECT count(*)::int FROM course_reviews r WHERE r.course_id = c.id) AS "reviewCount"`
export const courseCardJoins = 'LEFT JOIN categories k ON k.id = c.category_id LEFT JOIN users t ON t.id = c.teacher_id'

export const curriculum = async (courseId: string) => {
  const modules = await rows<{ id: string; title: string; description: string }>('SELECT id, title, description FROM course_modules WHERE course_id = $1 ORDER BY position, created_at', [courseId])
  const lessons = await rows<{ id: string; moduleId: string; title: string; description: string; contentType: string; durationMinutes: number | null }>(`SELECT id, module_id AS "moduleId", title, description, content_type AS "contentType", duration_minutes AS "durationMinutes" FROM lessons WHERE course_id = $1 ORDER BY position, created_at`, [courseId])
  return modules.map(module => ({ ...module, lessons: lessons.filter(lesson => lesson.moduleId === module.id) }))
}

export function publicRoutes(router: Router) {
  router.add('GET', 'health', 'public', async () => { await one('SELECT 1'); return { ok: true, service: 'tutor-pulse-api', database: 'postgresql' } })

  router.add('GET', 'settings', 'public', async () => {
    const { name, description, supportEmail, logoFileId, registration } = await getSettings()
    return { name, description, supportEmail, logoFileId, registration }
  })

  router.add('GET', 'categories', 'public', async () => ({
    categories: await rows(`SELECT k.id, k.name, k.description, k.extracurricular, (SELECT count(*)::int FROM courses c WHERE c.category_id = k.id AND c.status = 'approved' AND c.visibility = 'public') AS "courseCount",
      COALESCE((SELECT json_agg(json_build_object('id', s.id, 'name', s.name) ORDER BY s.name) FROM subjects s WHERE s.category_id = k.id), '[]') AS subjects FROM categories k ORDER BY k.name`),
  }))

  router.add('GET', 'courses', 'public', async context => {
    const page = context.page(12)
    const sort = context.choice('sort', ['newest', 'title', 'popular', 'rating', 'price-low', 'price-high'] as const) ?? 'newest'
    const order = { newest: 'c.published_at DESC NULLS LAST', title: 'lower(c.title)', popular: '"enrollmentCount" DESC', rating: 'rating DESC NULLS LAST', 'price-low': 'c.price_cents', 'price-high': 'c.price_cents DESC' }[sort]
    const duration = context.choice('duration', ['short', 'medium', 'long'] as const)
    const price = context.choice('price', ['free', 'paid'] as const)
    const kind = context.choice('kind', ['academic', 'activity'] as const)
    const group = context.choice('group', studentGroups)
    const result = await rows<{ total: number }>(`SELECT ${courseCardColumns}, count(*) OVER ()::int AS total FROM courses c ${courseCardJoins}
      WHERE c.status = 'approved' AND c.visibility = 'public'
        AND ($1::text IS NULL OR c.title ILIKE $1 OR c.description ILIKE $1 OR t.name ILIKE $1 OR k.name ILIKE $1)
        AND ($2::uuid IS NULL OR c.category_id = $2) AND ($3::text IS NULL OR c.difficulty = $3)
        AND ($4::text IS NULL OR ($4 = 'short' AND c.duration_minutes < 180) OR ($4 = 'medium' AND c.duration_minutes BETWEEN 180 AND 600) OR ($4 = 'long' AND c.duration_minutes > 600))
        AND ($5::text IS NULL OR ($5 = 'free') = (c.price_cents = 0))
        AND ($8::text IS NULL OR ($8 = 'activity') = COALESCE(k.extracurricular, false)) AND ($9::text IS NULL OR c.student_group IN ('All', $9))
      ORDER BY ${order}, c.id LIMIT $6 OFFSET $7`,
    [like(context.text('q')), context.uuid('category'), context.choice('difficulty', ['Beginner', 'Intermediate', 'Advanced']), duration, price, page.size, page.offset, kind, group])
    return { ...paged(result, page) }
  })

  router.add('GET', 'courses/:id', 'public', async context => {
    if (!isUuid(context.params.id)) throw notFound('Course')
    const user = context.optionalUser
    const course = await one<{ id: string; status: string; teacherId: string | null }>(`SELECT ${courseCardColumns}, c.status, c.teacher_id AS "teacherId", c.objectives, c.prerequisites, c.enrollment_open AS "enrollmentOpen", c.sequential_lessons AS "sequentialLessons", c.require_assessments AS "requireAssessments", c.updated_at AS "updatedAt",
      t.avatar_file_id AS "instructorAvatar", p.biography AS "instructorBio", p.expertise AS "instructorExpertise",
      (SELECT count(*)::int FROM assignments a WHERE a.course_id = c.id AND a.status = 'published') AS "assignmentCount",
      (SELECT count(*)::int FROM quizzes q WHERE q.course_id = c.id AND q.status = 'published') AS "quizCount",
      (SELECT count(*)::int FROM lesson_resources r JOIN lessons l ON l.id = r.lesson_id WHERE l.course_id = c.id) AS "resourceCount"
      FROM courses c ${courseCardJoins} LEFT JOIN teacher_profiles p ON p.user_id = c.teacher_id WHERE c.id = $1`, [context.params.id])
    const enrollment = user?.role === 'Student' ? await one<{ status: string }>(`SELECT status, completed_at AS "completedAt", (SELECT id FROM certificates x WHERE x.course_id = e.course_id AND x.student_id = e.student_id AND x.status = 'approved') AS "certificateId" FROM enrollments e WHERE student_id = $1 AND course_id = $2`, [user.id, context.params.id]) : null
    const mayPreview = user?.role === 'Admin' || (user && course?.teacherId === user.id) || (enrollment && enrollment.status !== 'cancelled')
    if (!course || (course.status !== 'approved' && !mayPreview)) throw notFound('Course')
    const reviews = await rows(`SELECT r.rating, r.comment, r.created_at AS "createdAt", split_part(u.name, ' ', 1) AS author FROM course_reviews r JOIN users u ON u.id = r.student_id WHERE r.course_id = $1 ORDER BY r.created_at DESC LIMIT 20`, [course.id])
    const children = user?.role === 'Parent' ? await rows(`SELECT u.id, u.name, (SELECT class_group FROM student_profiles WHERE user_id = u.id) AS "classGroup", (SELECT status FROM enrollments e WHERE e.student_id = u.id AND e.course_id = $2) AS status FROM parent_child_links l JOIN users u ON u.id = l.student_id WHERE l.parent_id = $1 AND l.status = 'approved' ORDER BY u.name`, [user.id, course.id]) : []
    const bookmarked = user?.role === 'Student' && Boolean(await one('SELECT 1 FROM bookmarks WHERE student_id = $1 AND course_id = $2', [user.id, course.id]))
    return { course: { ...course, teacherId: undefined }, modules: await curriculum(course.id), reviews, enrollment, bookmarked, children }
  })

  router.add('GET', 'instructors', 'public', async () => ({
    instructors: await rows(`SELECT u.id, u.name, u.avatar_file_id AS "avatarFileId", p.biography, p.subjects, count(c.id)::int AS "courseCount" FROM users u JOIN teacher_profiles p ON p.user_id = u.id JOIN courses c ON c.teacher_id = u.id AND c.status = 'approved' AND c.visibility = 'public'
      WHERE u.is_active AND p.biography IS NOT NULL GROUP BY u.id, p.user_id ORDER BY count(c.id) DESC, u.name LIMIT 3`),
  }))

  router.add('GET', 'certificates/:code', 'public', async context => {
    const certificate = await one(`SELECT code, kind, level, program_level AS "programLevel", credits, student_name AS "studentName", course_title AS "courseTitle", completed_at AS "completedAt", issued_at AS "issuedAt" FROM certificates WHERE code = $1 AND status = 'approved'`, [context.params.code.toUpperCase()])
    if (!certificate) throw notFound('Certificate')
    return { certificate }
  })
}
