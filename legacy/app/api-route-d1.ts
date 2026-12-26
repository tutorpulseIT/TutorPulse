import bcrypt from 'bcryptjs'
import { jwtVerify, SignJWT } from 'jose'
import { getCloudflareContext } from '@opennextjs/cloudflare'

type Role = 'Student' | 'Parent' | 'Teacher' | 'Admin'
type User = { id: string; name: string; email: string; password_hash: string; role: Role }
type Course = { id: string; title: string; description: string; priceCents: number; status: string }

const json = (body: unknown, status = 200) => Response.json(body, { status })
const roles: Role[] = ['Student', 'Parent', 'Teacher', 'Admin']
const courses: Course[] = [
  { id: 'math-mastery', title: 'Mathematics Mastery', description: 'Build confidence with algebra, geometry and real-world challenges.', priceCents: 2999, status: 'approved' },
  { id: 'english-communication', title: 'English Communication', description: 'Find your voice through stories, conversation and creative projects.', priceCents: 2499, status: 'approved' },
  { id: 'science-explorers', title: 'Science Explorers', description: 'Ask big questions, run experiments and understand the world around us.', priceCents: 3499, status: 'approved' },
]

async function context() {
  const { env } = await getCloudflareContext({ async: true })
  if (!env.TUTORPULSE_DB) throw new Error('TUTORPULSE_DB is not configured.')
  return env
}

async function tokenFor(env: CloudflareEnv, user: Pick<User, 'id' | 'role'>) {
  const secret = new TextEncoder().encode(env.AUTH_SECRET || 'replace-this-secret-in-cloudflare')
  return new SignJWT({ sub: user.id, role: user.role }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('7d').sign(secret)
}

async function currentUser(request: Request, env: CloudflareEnv) {
  const header = request.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null
  try {
    const secret = new TextEncoder().encode(env.AUTH_SECRET || 'replace-this-secret-in-cloudflare')
    const payload = (await jwtVerify(header.slice(7), secret)).payload
    if (!payload.sub || !env.TUTORPULSE_DB) return null
    return await env.TUTORPULSE_DB.prepare('SELECT id,name,email,password_hash,role FROM users WHERE id = ?').bind(payload.sub).first<User>()
  } catch { return null }
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  try {
    const env = await context()
    if (path[0] === 'health') return json({ ok: true, service: 'tutor-pulse-api', mode: 'd1', database: 'd1' })
    if (path[0] === 'courses') {
      const result = await env.TUTORPULSE_DB!.prepare("SELECT id,title,description,price_cents AS priceCents,status FROM courses WHERE status = 'approved' ORDER BY created_at DESC").all<Course>()
      return json({ courses: result.results.length ? result.results : courses })
    }
    if (path[0] === 'enrollments') {
      const user = await currentUser(request, env)
      if (!user) return json({ error: 'Sign in required.' }, 401)
      const result = await env.TUTORPULSE_DB!.prepare('SELECT e.*, c.title AS course_name FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.student_id = ? OR e.parent_id = ?').bind(user.id, user.id).all()
      return json({ enrollments: result.results })
    }
    if (path[0] === 'student' && path[1] === 'dashboard') {
      const user = await currentUser(request, env)
      if (!user || user.role !== 'Student') return json({ error: 'Student access required.' }, user ? 403 : 401)
      const enrolled = await env.TUTORPULSE_DB!.prepare(`SELECT c.id,c.title,c.description,teacher.name AS instructor
        FROM enrollments e JOIN courses c ON c.id=e.course_id LEFT JOIN users teacher ON teacher.id=c.teacher_id
        WHERE e.student_id = ? AND c.status = 'approved' ORDER BY e.created_at DESC`).bind(user.id).all<{ id: string; title: string; description: string; instructor: string | null }>()
      const recommended = await env.TUTORPULSE_DB!.prepare(`SELECT c.id,c.title,c.description,teacher.name AS instructor
        FROM courses c LEFT JOIN users teacher ON teacher.id=c.teacher_id
        WHERE c.status = 'approved' AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id=c.id AND e.student_id=?)
        ORDER BY c.created_at DESC LIMIT 6`).bind(user.id).all<{ id: string; title: string; description: string; instructor: string | null }>()
      const mapCourse = (course: { id: string; title: string; description: string; instructor: string | null }, isEnrolled: boolean) => ({ ...course, instructor: course.instructor || 'TutorPulse instructor', progress: 0, completedLessons: 0, totalLessons: 0, currentModule: null, lastAccessedLesson: null, lastAccessedAt: null, enrolled: isEnrolled })
      const activeCourses = enrolled.results.map((course: { id: string; title: string; description: string; instructor: string | null }) => mapCourse(course, true))
      const recommendedCourses = recommended.results.map((course: { id: string; title: string; description: string; instructor: string | null }) => mapCourse(course, false))
      return json({ stats: { enrolledCourses: activeCourses.length, completedCourses: 0, learningHours: 0, averageScore: null }, activeCourses, recommendedCourses, weeklyActivity: [], upcomingTasks: [], learningGoal: { targetHours: 0, completedHours: 0, remainingHours: 0 }, achievements: [], recentActivity: [] })
    }
    return json({ error: 'Not found.' }, 404)
  } catch (error) { return json({ error: error instanceof Error ? error.message : 'API unavailable.' }, 503) }
}

export async function POST(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  try {
    const env = await context()
    const body = await request.json().catch(() => null) as Record<string, unknown> | null
    if (path[0] === 'auth' && (path[1] === 'login' || path[1] === 'register')) {
      const email = String(body?.email || '').trim().toLowerCase()
      const password = String(body?.password || '')
      if (!email.includes('@') || password.length < 8) return json({ error: 'Enter a valid email and password of at least 8 characters.' }, 400)
      if (path[1] === 'register') {
        const name = String(body?.name || '').trim()
        const role = roles.includes(body?.role as Role) && body?.role !== 'Admin' ? body?.role as Role : 'Student'
        if (name.length < 2) return json({ error: 'Enter your full name.' }, 400)
        const existing = await env.TUTORPULSE_DB!.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()
        if (existing) return json({ error: 'An account with this email already exists.' }, 409)
        const id = crypto.randomUUID()
        const hash = await bcrypt.hash(password, 12)
        await env.TUTORPULSE_DB!.prepare('INSERT INTO users (id,name,email,password_hash,role) VALUES (?,?,?,?,?)').bind(id, name, email, hash, role).run()
        return json({ user: { id, name, email, role }, token: await tokenFor(env, { id, role }) }, 201)
      }
      const user = await env.TUTORPULSE_DB!.prepare('SELECT id,name,email,password_hash,role FROM users WHERE email = ?').bind(email).first<User>()
      if (!user || !(await bcrypt.compare(password, user.password_hash))) return json({ error: 'Email or password is incorrect.' }, 401)
      return json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, token: await tokenFor(env, user) })
    }
    if (path[0] === 'enrollments') {
      const user = await currentUser(request, env)
      if (!user) return json({ error: 'Sign in required.' }, 401)
      const courseId = String(body?.courseId || '')
      if (!courseId) return json({ error: 'courseId is required.' }, 400)
      const id = crypto.randomUUID()
      await env.TUTORPULSE_DB!.prepare('INSERT INTO enrollments (id,course_id,student_id,payment_status) VALUES (?,?,?,?)').bind(id, courseId, user.id, 'pending').run()
      return json({ enrollment: { id, courseId, studentId: user.id, paymentStatus: 'pending' } }, 201)
    }
    return json({ error: 'Not found.' }, 404)
  } catch (error) { return json({ error: error instanceof Error ? error.message : 'API unavailable.' }, 503) }
}
