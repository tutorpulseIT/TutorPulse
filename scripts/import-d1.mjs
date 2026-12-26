// Copies users, courses and enrollments from the old Cloudflare D1 database into PostgreSQL. It never changes D1.
// 1. npx wrangler d1 execute tutorpulse-db --remote --json --command "SELECT * FROM users; SELECT * FROM courses; SELECT * FROM enrollments" > d1-export.json
// 2. node scripts/import-d1.mjs d1-export.json            (preview only)
// 3. node scripts/import-d1.mjs d1-export.json --apply
// Demo accounts are skipped because their passwords are public. --include-demo keeps them.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { connectionConfig, loadEnv } from './env.mjs'

const file = process.argv.slice(2).find(value => !value.startsWith('--'))
if (!file) { console.error('Usage: node scripts/import-d1.mjs <d1-export.json> [--apply] [--include-demo]'); process.exit(1) }
const apply = process.argv.includes('--apply')
const [users = [], courses = [], enrollments = []] = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).map(part => part.results)
const isUuid = value => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
// The same D1 id always becomes the same uuid, so running the import twice cannot create duplicates.
const uuid = value => { if (isUuid(value)) return value.toLowerCase(); const hex = createHash('sha256').update(`tutorpulse-d1:${value}`).digest('hex'); return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}` }
const date = value => new Date(/Z|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(' ', 'T')}Z`)

loadEnv()
const client = new pg.Client(connectionConfig())
await client.connect()
const report = { users: 0, courses: 0, enrollments: 0, skipped: [] }
const people = new Map()
const catalog = new Map()
await client.query('BEGIN')
try {
  for (const user of users) {
    if (user.id.startsWith('demo-') && !process.argv.includes('--include-demo')) { report.skipped.push(`user ${user.id}: demo account`); continue }
    const email = user.email.trim().toLowerCase()
    const existing = (await client.query('SELECT id, role FROM users WHERE lower(email) = $1', [email])).rows[0]
    if (existing) { if (existing.role === user.role) people.set(user.id, existing.id); report.skipped.push(`user ${user.id}: ${existing.role === user.role ? 'already exists' : 'an account with another role uses this email'}`); continue }
    await client.query('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES ($1, $2, $3, $4, $5, $6)', [uuid(user.id), user.name, email, user.password_hash, user.role, date(user.created_at)])
    if (user.role === 'Student' || user.role === 'Teacher') await client.query(`INSERT INTO ${user.role.toLowerCase()}_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [uuid(user.id)])
    people.set(user.id, uuid(user.id)); report.users++
  }
  for (const course of courses) {
    const status = ['pending', 'approved', 'rejected'].includes(course.status) ? course.status : 'draft'
    const saved = await client.query("INSERT INTO courses (id, teacher_id, title, description, price_cents, status, published_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 = 'approved' THEN $7::timestamptz END, $7) ON CONFLICT (id) DO NOTHING", [uuid(course.id), people.get(course.teacher_id) ?? null, course.title, course.description, course.price_cents, status, date(course.created_at)])
    catalog.set(course.id, uuid(course.id))
    if (saved.rowCount) report.courses++; else report.skipped.push(`course ${course.id}: already imported`)
  }
  for (const item of enrollments) {
    const student = people.get(item.student_id)
    const course = catalog.get(item.course_id)
    if (!student || !course) { report.skipped.push(`enrollment ${item.id}: its student or course was not imported`); continue }
    const paid = item.payment_status === 'paid'
    const saved = await client.query('INSERT INTO enrollments (id, course_id, student_id, payment_status, status, created_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (course_id, student_id) DO NOTHING', [uuid(item.id), course, student, paid ? 'paid' : 'pending', paid ? 'active' : 'pending', date(item.created_at)])
    if (saved.rowCount) report.enrollments++; else report.skipped.push(`enrollment ${item.id}: duplicate`)
  }
  await client.query(apply ? 'COMMIT' : 'ROLLBACK')
} catch (error) { await client.query('ROLLBACK'); throw error }
finally { await client.end() }
console.log(`${apply ? 'Imported' : 'Preview, nothing saved. Would import'}: ${report.users} users, ${report.courses} courses, ${report.enrollments} enrollments.`)
if (report.skipped.length) console.log(`Skipped ${report.skipped.length}:\n  ${report.skipped.join('\n  ')}`)
