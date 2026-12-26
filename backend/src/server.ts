import './config/env.js'
import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import Stripe from 'stripe'
import { Expo } from 'expo-server-sdk'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { z } from 'zod'
import crypto from 'node:crypto'
import { env } from './config/env.js'

const { Pool } = pg
const port = env.port
const demoMode = env.demoMode
const jwtSecret = env.jwtSecret
const app = express()
const connectionString = (() => {
  if (!env.databaseUrl || !env.databaseName) return env.databaseUrl
  const url = new URL(env.databaseUrl)
  url.pathname = `/${env.databaseName}`
  return url.toString()
})()
const pool = demoMode ? null : new Pool({ connectionString, ssl: env.databaseSsl ? { rejectUnauthorized: false } : undefined })
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null
const expo = process.env.EXPO_ACCESS_TOKEN ? new Expo({ accessToken: process.env.EXPO_ACCESS_TOKEN }) : new Expo()

type Role = 'Student' | 'Parent' | 'Teacher' | 'Admin'
type User = { id: string; name: string; email: string; passwordHash: string; role: Role; expoPushToken?: string }
type Course = { id: string; teacherId?: string; title: string; description: string; priceCents: number; status: 'pending' | 'approved' | 'rejected' }
type Enrollment = { id: string; courseId: string; studentId: string; parentId?: string; paymentStatus: 'pending' | 'paid' | 'failed'; stripeSessionId?: string }
const users: User[] = [
  { id: 'demo-student', name: 'Maya Kim', email: 'maya@tutorpulse.school', passwordHash: bcrypt.hashSync('Student@123', 10), role: 'Student' },
  { id: 'demo-parent', name: 'Alex Morgan', email: 'alex@tutorpulse.school', passwordHash: bcrypt.hashSync('Parent@123', 10), role: 'Parent' },
  { id: 'demo-teacher', name: 'Olivia Chen', email: 'olivia@tutorpulse.school', passwordHash: bcrypt.hashSync('Teacher@123', 10), role: 'Teacher' },
  { id: 'demo-admin', name: 'Jordan Davis', email: 'admin@tutorpulse.school', passwordHash: bcrypt.hashSync('Admin@123', 10), role: 'Admin' }
]
const courses: Course[] = [
  { id: 'math-mastery', teacherId: 'demo-teacher', title: 'Mathematics Mastery', description: 'Build confidence with algebra, geometry and real-world challenges.', priceCents: 2999, status: 'approved' },
  { id: 'english-communication', teacherId: 'demo-teacher', title: 'English Communication', description: 'Find your voice through stories, conversation and creative projects.', priceCents: 2499, status: 'approved' },
  { id: 'science-explorers', teacherId: 'demo-teacher', title: 'Science Explorers', description: 'Ask big questions, run experiments and understand the world around us.', priceCents: 3499, status: 'approved' }
]
const enrollments: Enrollment[] = []

app.use(cors({ origin: env.frontendOrigin, credentials: true }))
app.use((req, res, next) => { if (req.path === '/api/payments/webhook') next(); else express.json()(req, res, next) })

function sign(user: User) { return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '7d' }) }
async function currentUser(req: Request) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  try {
    const payload = jwt.verify(header.slice(7), jwtSecret) as jwt.JwtPayload
    const demoUser = users.find(user => user.id === payload.sub)
    if (demoUser) return demoUser
    if (!pool || typeof payload.sub !== 'string') return null
    const result = await query<{ id: string; name: string; email: string; role: Role }>('SELECT id,name,email,role FROM users WHERE id=$1', [payload.sub])
    const row = result?.rows[0]
    return row ? { ...row, passwordHash: '' } : null
  } catch { return null }
}
async function requireAuth(req: Request, res: Response, next: NextFunction) { const user = await currentUser(req); if (!user) return res.status(401).json({ error: 'Sign in required.' }); res.locals.user = user; next() }
function requireRole(...roles: Role[]) { return (req: Request, res: Response, next: NextFunction) => { if (!roles.includes(res.locals.user?.role)) return res.status(403).json({ error: 'You do not have permission for this action.' }); next() } }
async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) { if (!pool) return null; return pool.query<T>(text, params) }

app.get('/api/health', async (_req, res) => {
  let database = demoMode ? 'demo' : 'postgres'
  if (pool) {
    try { await pool.query('SELECT 1') } catch { database = 'unavailable' }
  }
  const healthy = database !== 'unavailable'
  return res.status(healthy ? 200 : 503).json({ ok: healthy, service: 'tutor-pulse-api', mode: demoMode ? 'demo' : 'postgres', database, integrations: { stripe: Boolean(stripe), daily: Boolean(process.env.DAILY_API_KEY), storage: Boolean(process.env.S3_ACCESS_KEY_ID), notifications: Boolean(process.env.EXPO_ACCESS_TOKEN) } })
})

app.post('/api/auth/register', async (req, res) => {
  const parsed = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8), role: z.enum(['Student', 'Parent', 'Teacher']) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Enter a name, valid email, password of at least 8 characters, and a valid role.' })
  const email = parsed.data.email.toLowerCase()
  if (demoMode) { if (users.some(user => user.email === email)) return res.status(409).json({ error: 'An account with this email already exists.' }); const user: User = { id: crypto.randomUUID(), name: parsed.data.name, email, passwordHash: await bcrypt.hash(parsed.data.password, 12), role: parsed.data.role }; users.push(user); return res.status(201).json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, token: sign(user) }) }
  const passwordHash = await bcrypt.hash(parsed.data.password, 12)
  try { const result = await query<{ id: string; name: string; email: string; role: Role }>('INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id,name,email,role', [parsed.data.name, email, passwordHash, parsed.data.role]); const user = result!.rows[0]; return res.status(201).json({ user, token: sign({ ...user, passwordHash } as User) }) } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Registration failed.' }) }
})

app.post('/api/auth/login', async (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(8) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email and password.' }); const email = parsed.data.email.toLowerCase(); let user: User | undefined
  if (demoMode) user = users.find(item => item.email === email)
  else { const result = await query<{ id: string; name: string; email: string; password_hash: string; role: Role }>('SELECT id,name,email,password_hash,role FROM users WHERE email=$1', [email]); const row = result?.rows[0]; if (row) user = { id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash, role: row.role } }
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' }); return res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, token: sign(user) })
})
app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: res.locals.user }))

app.get('/api/courses', async (req, res) => { const status = req.query.status || 'approved'; if (demoMode) return res.json({ courses: courses.filter(course => course.status === status) }); const result = await query('SELECT id,teacher_id AS "teacherId",title,description,price_cents AS "priceCents",status FROM courses WHERE status=$1 ORDER BY created_at DESC', [status]); return res.json({ courses: result?.rows || [] }) })
app.post('/api/courses', requireAuth, requireRole('Teacher'), async (req, res) => { const parsed = z.object({ title: z.string().min(3), description: z.string().min(10), priceCents: z.number().int().min(0) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'Course title, description, and a non-negative price are required.' }); const user: User = res.locals.user; if (demoMode) { const course: Course = { id: crypto.randomUUID(), teacherId: user.id, ...parsed.data, status: 'pending' }; courses.push(course); return res.status(201).json({ course }) } const result = await query('INSERT INTO courses (teacher_id,title,description,price_cents) VALUES ($1,$2,$3,$4) RETURNING id,teacher_id AS "teacherId",title,description,price_cents AS "priceCents",status', [user.id, parsed.data.title, parsed.data.description, parsed.data.priceCents]); return res.status(201).json({ course: result?.rows[0] }) })
app.patch('/api/courses/:id/status', requireAuth, requireRole('Admin'), async (req, res) => { const status = z.enum(['approved', 'rejected', 'pending']).safeParse(req.body.status); if (!status.success) return res.status(400).json({ error: 'Invalid course status.' }); if (demoMode) { const course = courses.find(item => item.id === req.params.id); if (!course) return res.status(404).json({ error: 'Course not found.' }); course.status = status.data; return res.json({ course }) } await query('UPDATE courses SET status=$1 WHERE id=$2', [status.data, req.params.id]); return res.json({ ok: true }) })

app.post('/api/enrollments', requireAuth, async (req, res) => { const parsed = z.object({ courseId: z.string(), studentId: z.string().optional() }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'courseId is required.' }); const user: User = res.locals.user; const studentId = user.role === 'Student' ? user.id : parsed.data.studentId; if (!studentId) return res.status(400).json({ error: 'A studentId is required for this account.' }); if (demoMode) { const enrollment: Enrollment = { id: crypto.randomUUID(), courseId: parsed.data.courseId, studentId, parentId: user.role === 'Parent' ? user.id : undefined, paymentStatus: 'pending' }; enrollments.push(enrollment); return res.status(201).json({ enrollment }) } const result = await query('INSERT INTO enrollments (course_id,student_id,parent_id) VALUES ($1,$2,$3) RETURNING *', [parsed.data.courseId, studentId, user.role === 'Parent' ? user.id : null]); return res.status(201).json({ enrollment: result?.rows[0] }) })
app.get('/api/enrollments', requireAuth, async (req, res) => { const user: User = res.locals.user; if (demoMode) return res.json({ enrollments: enrollments.filter(item => user.role === 'Admin' || item.studentId === user.id || item.parentId === user.id) }); const result = await query('SELECT e.*, c.title AS course_name FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.student_id=$1 OR e.parent_id=$1', [user.id]); return res.json({ enrollments: result?.rows || [] }) })

app.get('/api/student/dashboard', requireAuth, requireRole('Student'), async (_req, res) => {
  const user: User = res.locals.user
  if (demoMode) {
    const studentEnrollments = enrollments.filter(item => item.studentId === user.id)
    const enrolledIds = new Set(studentEnrollments.map(item => item.courseId))
    const toDashboardCourse = (course: Course, enrolled: boolean) => ({ id: course.id, title: course.title, description: course.description, instructor: users.find(item => item.id === course.teacherId)?.name || 'TutorPulse instructor', progress: 0, completedLessons: 0, totalLessons: 0, currentModule: null, lastAccessedLesson: null, lastAccessedAt: null, enrolled })
    const activeCourses = courses.filter(course => enrolledIds.has(course.id)).map(course => toDashboardCourse(course, true))
    const recommendedCourses = courses.filter(course => course.status === 'approved' && !enrolledIds.has(course.id)).map(course => toDashboardCourse(course, false))
    return res.json({ stats: { enrolledCourses: activeCourses.length, completedCourses: 0, learningHours: 0, averageScore: null }, activeCourses, recommendedCourses, weeklyActivity: [], upcomingTasks: [], learningGoal: { targetHours: 0, completedHours: 0, remainingHours: 0 }, achievements: [], recentActivity: [] })
  }
  const result = await query<{
    id: string; title: string; description: string; teacher_name: string | null; enrolled: boolean
  }>(`SELECT c.id, c.title, c.description, teacher.name AS teacher_name, true AS enrolled
      FROM enrollments e JOIN courses c ON c.id=e.course_id LEFT JOIN users teacher ON teacher.id=c.teacher_id
      WHERE e.student_id=$1 AND c.status='approved'
      ORDER BY e.created_at DESC`, [user.id])
  const recommended = await query<{ id: string; title: string; description: string; teacher_name: string | null }>(`SELECT c.id, c.title, c.description, teacher.name AS teacher_name
      FROM courses c LEFT JOIN users teacher ON teacher.id=c.teacher_id
      WHERE c.status='approved' AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id=c.id AND e.student_id=$1)
      ORDER BY c.created_at DESC LIMIT 6`, [user.id])
  const mapCourse = (course: { id: string; title: string; description: string; teacher_name: string | null }, enrolled: boolean) => ({ id: course.id, title: course.title, description: course.description, instructor: course.teacher_name || 'TutorPulse instructor', progress: 0, completedLessons: 0, totalLessons: 0, currentModule: null, lastAccessedLesson: null, lastAccessedAt: null, enrolled })
  const activeCourses = (result?.rows || []).map(course => mapCourse(course, true))
  const recommendedCourses = (recommended?.rows || []).map(course => mapCourse(course, false))
  return res.json({ stats: { enrolledCourses: activeCourses.length, completedCourses: 0, learningHours: 0, averageScore: null }, activeCourses, recommendedCourses, weeklyActivity: [], upcomingTasks: [], learningGoal: { targetHours: 0, completedHours: 0, remainingHours: 0 }, achievements: [], recentActivity: [] })
})

app.post('/api/payments/checkout', requireAuth, async (req, res) => { const parsed = z.object({ courseId: z.string(), enrollmentId: z.string().optional() }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'courseId is required.' }); const course = courses.find(item => item.id === parsed.data.courseId); if (demoMode || !stripe) return res.json({ mode: 'demo', checkoutUrl: `${process.env.FRONTEND_ORIGIN || 'http://localhost:3000'}/?payment=demo-success&course=${encodeURIComponent(course?.title || parsed.data.courseId)}` }); if (!course) return res.status(404).json({ error: 'Course not found.' }); const session = await stripe.checkout.sessions.create({ mode: 'payment', line_items: [{ price_data: { currency: 'inr', product_data: { name: course.title }, unit_amount: course.priceCents }, quantity: 1 }], success_url: process.env.STRIPE_SUCCESS_URL || 'http://localhost:3000/?payment=success', cancel_url: process.env.STRIPE_CANCEL_URL || 'http://localhost:3000/?payment=cancelled', metadata: { courseId: course.id, enrollmentId: parsed.data.enrollmentId || '' } }); return res.json({ mode: 'stripe', checkoutUrl: session.url }) })
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), async (req, res) => { if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.json({ received: true, mode: 'demo' }); try { const event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'] as string, process.env.STRIPE_WEBHOOK_SECRET); if (event.type === 'checkout.session.completed') { const session = event.data.object as Stripe.Checkout.Session; if (session.metadata?.enrollmentId && pool) await query('UPDATE enrollments SET payment_status=\'paid\', stripe_session_id=$1 WHERE id=$2', [session.id, session.metadata.enrollmentId]) } return res.json({ received: true }) } catch { return res.status(400).send('Invalid Stripe signature') } })

app.post('/api/live-classes/rooms', requireAuth, requireRole('Teacher', 'Admin'), async (req, res) => { const parsed = z.object({ startsAt: z.string(), endsAt: z.string(), courseId: z.string().optional() }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'startsAt and endsAt are required.' }); if (!process.env.DAILY_API_KEY) return res.json({ mode: 'demo', roomUrl: 'https://demo.daily.co/tutor-pulse-classroom', roomName: 'tutor-pulse-demo-room' }); const roomName = `tutor-pulse-${crypto.randomUUID()}`; const response = await fetch('https://api.daily.co/v1/rooms', { method: 'POST', headers: { Authorization: `Bearer ${process.env.DAILY_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: roomName, properties: { exp: Math.floor(new Date(parsed.data.endsAt).getTime() / 1000), start_video_off: false, start_audio_off: false } }) }); if (!response.ok) return res.status(502).json({ error: 'Daily could not create the room.' }); const room = await response.json() as { url: string; name: string }; return res.status(201).json({ mode: 'daily', roomUrl: room.url, roomName: room.name }) })

app.post('/api/uploads/presign', requireAuth, requireRole('Teacher', 'Admin'), async (req, res) => { const parsed = z.object({ fileName: z.string().min(1), contentType: z.string().min(1) }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'fileName and contentType are required.' }); if (!process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY || !process.env.S3_BUCKET) return res.json({ mode: 'demo', uploadUrl: null, key: `demo/${crypto.randomUUID()}-${parsed.data.fileName}`, message: 'Configure S3 credentials to enable uploads.' }); const client = new S3Client({ region: process.env.S3_REGION || 'auto', endpoint: process.env.S3_ENDPOINT, credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } }); const key = `uploads/${crypto.randomUUID()}-${parsed.data.fileName}`; const uploadUrl = await getSignedUrl(client, new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, ContentType: parsed.data.contentType }), { expiresIn: 900 }); return res.json({ mode: 's3', key, uploadUrl, publicUrl: process.env.S3_PUBLIC_BASE_URL ? `${process.env.S3_PUBLIC_BASE_URL}/${key}` : null }) })

app.post('/api/notifications/test', requireAuth, requireRole('Teacher', 'Admin'), async (req, res) => { const parsed = z.object({ to: z.string(), title: z.string(), body: z.string() }).safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'to, title, and body are required.' }); if (!Expo.isExpoPushToken(parsed.data.to)) return res.status(400).json({ error: 'Invalid Expo push token.' }); const ticket = await expo.sendPushNotificationsAsync([{ to: parsed.data.to, sound: 'default', title: parsed.data.title, body: parsed.data.body }]); return res.json({ ticket }) })

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => { console.error(error); res.status(500).json({ error: 'Unexpected server error.' }) })
app.listen(port, () => console.log(`Tutor Pulse API listening on http://localhost:${port} (${demoMode ? 'demo mode' : 'PostgreSQL mode'})`))
