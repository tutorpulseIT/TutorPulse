import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '../../../lib/db'
import { createLocalUser, findLocalUser } from '../../../lib/local-db'
import { createSession, destroySession } from '../../../lib/auth'

const roles = ['Student', 'Parent', 'Teacher', 'Admin'] as const
type Role = typeof roles[number]
const message = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(request: Request) {
  const useLocalDb = process.env.LOCAL_DB === 'true'
  if (!useLocalDb && !process.env.DATABASE_URL) return message('DATABASE_URL is not configured on the server.', 500)
  const body = await request.json().catch(() => null) as { action?: string; name?: string; email?: string; password?: string; role?: Role } | null
  if (!body?.action) return message('Invalid request.')
  if (body.action === 'logout') { await destroySession(); return NextResponse.json({ ok: true }) }
  const email = body.email?.trim().toLowerCase()
  const password = body.password || ''
  if (!email || !email.includes('@') || password.length < 8) return message('Use a valid email and a password with at least 8 characters.')
  if (body.action === 'register') {
    const name = body.name?.trim()
    if (!name || name.length < 2) return message('Enter your full name.')
    const role: Role = roles.includes(body.role as Role) ? body.role as Role : 'Student'
    if (role === 'Admin') return message('Admin accounts are created by the platform owner.', 403)
    if (useLocalDb) {
      if (await findLocalUser(email)) return message('An account with this email already exists.', 409)
    } else {
      let existing
      try { existing = await db.query('SELECT id FROM users WHERE email = $1', [email]) } catch { return message('Database connection failed. Check DATABASE_URL in .env.local.', 503) }
      if (existing.rowCount) return message('An account with this email already exists.', 409)
    }
    const passwordHash = await bcrypt.hash(password, 12)
    if (useLocalDb) {
      const created = await createLocalUser({ name, email, password_hash: passwordHash, role })
      await createSession(created.id)
      return NextResponse.json({ role: created.role })
    }
    let created
    try { created = await db.query('INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, role', [name, email, passwordHash, role]) } catch { return message('Database connection failed. Check DATABASE_URL in .env.local.', 503) }
    await createSession(created.rows[0].id)
    return NextResponse.json({ role: created.rows[0].role })
  }
  if (body.action === 'login') {
    if (useLocalDb) {
      const user = await findLocalUser(email)
      if (!user || !(await bcrypt.compare(password, user.password_hash))) return message('Email or password is incorrect.', 401)
      await createSession(user.id)
      return NextResponse.json({ role: user.role })
    }
    let result
    try { result = await db.query('SELECT id, password_hash, role FROM users WHERE email = $1', [email]) } catch { return message('Database connection failed. Check DATABASE_URL in .env.local.', 503) }
    if (!result.rowCount || !(await bcrypt.compare(password, result.rows[0].password_hash))) return message('Email or password is incorrect.', 401)
    await createSession(result.rows[0].id)
    return NextResponse.json({ role: result.rows[0].role })
  }
  return message('Unsupported action.')
}
