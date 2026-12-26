import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { after, test } from 'node:test'
import { Client, closeDatabase, password, register, sha256, sql, uniqueEmail } from '../helpers.mjs'

after(closeDatabase)
const signup = (extra = {}) => ({ name: 'Sam Student', email: uniqueEmail('signup'), password, confirmPassword: password, role: 'Student', acceptTerms: true, ...extra })

test('registration validates input and refuses Admin and duplicates', async () => {
  const guest = new Client()
  await guest.post('auth/register', signup({ role: 'Admin' }), 400)
  await guest.post('auth/register', signup({ password: 'short1', confirmPassword: 'short1' }), 400)
  await guest.post('auth/register', signup({ confirmPassword: 'Different123' }), 400)
  await guest.post('auth/register', signup({ acceptTerms: false }), 400)
  const input = signup()
  const { user } = await guest.post('auth/register', input)
  assert.equal(user.role, 'Student')
  assert.equal(user.onboarded, false)
  assert.equal('password_hash' in user, false)
  await new Client().post('auth/register', { ...input, email: input.email.toUpperCase() }, 409)
  const [stored] = await sql('SELECT password_hash FROM users WHERE id = $1', [user.id])
  assert.match(stored.password_hash, /^\$2[aby]\$/)
})

test('sessions are HttpOnly, revocable and expire', async () => {
  const user = await register('Student')
  const session = new Client()
  const response = await session.raw('POST', 'auth/login', { email: user.email, password, remember: true })
  assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Max-Age=2592000/)
  assert.equal((await session.get('auth/me')).user.id, user.id)
  await sql("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE token_hash = $1", [sha256(session.cookie.split('=')[1])])
  assert.equal((await session.get('auth/me')).user, null)
  await session.get('student/dashboard', 401)
  const copy = Object.assign(new Client(), { cookie: user.cookie })
  await user.post('auth/logout')
  await copy.get('student/dashboard', 401)
})

test('login gives one message for unknown email and wrong password, then rate limits', async () => {
  const user = await register('Student')
  const guest = new Client()
  const wrong = await guest.post('auth/login', { email: user.email, password: 'Wrong12345' }, 401)
  const unknown = await guest.post('auth/login', { email: uniqueEmail('nobody'), password: 'Wrong12345' }, 401)
  assert.equal(wrong.error, unknown.error)
  for (let index = 0; index < 7; index++) await guest.post('auth/login', { email: user.email, password: 'Wrong12345' }, 401)
  await guest.post('auth/login', { email: user.email, password }, 429)
})

test('password reset tokens work once, expire, and end existing sessions', async () => {
  const user = await register('Teacher')
  await new Client().post('auth/forgot-password', { email: user.email }, 503)
  await new Client().post('auth/forgot-password', { email: uniqueEmail('nobody') }, 503)
  const issue = async interval => { const token = randomBytes(32).toString('hex'); await sql(`INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${interval}')`, [sha256(token), user.id]); return token }
  const next = { password: 'Changed12345', confirmPassword: 'Changed12345' }
  await new Client().post('auth/reset-password', { ...next, token: 'f'.repeat(64) }, 400)
  await new Client().post('auth/reset-password', { ...next, token: await issue('-1 minute') }, 400)
  const token = await issue('1 hour')
  await new Client().post('auth/reset-password', { ...next, token })
  await new Client().post('auth/reset-password', { ...next, token }, 400)
  await user.get('teacher/dashboard', 401)
  await new Client().post('auth/login', { email: user.email, password: 'Changed12345' })
})

test('changing a password needs the current one and signs out other devices', async () => {
  const user = await register('Parent')
  const other = new Client()
  await other.post('auth/login', { email: user.email, password })
  const next = { password: 'Changed12345', confirmPassword: 'Changed12345' }
  await user.put('account/password', { ...next, currentPassword: 'Nope12345' }, 400)
  await user.put('account/password', { ...next, currentPassword: password })
  await other.get('account/profile', 401)
  await user.get('account/profile')
})

test('requests from other sites and wrong roles are refused', async () => {
  const student = await register('Student')
  assert.equal((await student.raw('POST', 'auth/logout', {}, { origin: 'https://evil.example' })).status, 403)
  for (const path of ['teacher/dashboard', 'parent/children', 'admin/dashboard', 'admin/users', 'admin/audit-logs', 'conversations']) await student.get(path, 403)
  for (const path of ['student/dashboard', 'teacher/dashboard', 'parent/children', 'admin/dashboard', 'notifications']) await new Client().get(path, 401)
  await new Client().get('nothing/here', 404)
  await student.del('student/dashboard', 405)
})

test('contact form validates and stores messages', async () => {
  const guest = new Client()
  const { fields } = await guest.post('contact', { name: 'A', email: 'bad', subject: '', message: 'short' }, 400)
  assert.deepEqual(Object.keys(fields).sort(), ['email', 'message', 'name', 'subject'])
  const email = uniqueEmail('contact')
  await guest.post('contact', { name: 'Casey Lee', email, subject: 'A question', message: 'How do I link my child?' })
  assert.equal((await sql('SELECT * FROM contact_requests WHERE email = $1', [email])).length, 1)
})
