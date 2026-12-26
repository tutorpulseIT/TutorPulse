// Creates an Admin, because admins cannot register publicly.
//   node scripts/create-admin.mjs "Full Name" name@example.com
//   node scripts/create-admin.mjs "Full Name" name@example.com --reset    (new password for an existing Admin, signs them out everywhere)
// The password is generated and shown once. Change it in Admin > Account after signing in.
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import pg from 'pg'
import { connectionConfig, loadEnv } from './env.mjs'

const [name, address] = process.argv.slice(2).filter(value => !value.startsWith('--')).map(value => value.trim())
const reset = process.argv.includes('--reset')
if (!name || name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address ?? '')) { console.error('Usage: node scripts/create-admin.mjs "Full Name" name@example.com [--reset]'); process.exit(1) }
const email = address.toLowerCase()
const password = `${randomBytes(15).toString('base64url')}a1`

loadEnv()
const client = new pg.Client(connectionConfig())
await client.connect()
try {
  await client.query('BEGIN')
  const existing = (await client.query('SELECT id, role FROM users WHERE lower(email) = $1 FOR UPDATE', [email])).rows[0]
  if (existing && existing.role !== 'Admin') throw new Error(`${email} already belongs to a ${existing.role} account.`)
  if (existing && !reset) throw new Error(`${email} is already an Admin. Add --reset to give it a new password.`)
  if (!existing && reset) throw new Error(`No Admin uses ${email}.`)
  const hash = await bcrypt.hash(password, 12)
  if (existing) {
    await client.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [existing.id, hash])
    await client.query('DELETE FROM sessions WHERE user_id = $1', [existing.id])
  } else await client.query("INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'Admin')", [name, email, hash])
  await client.query('COMMIT')
  console.log(`${existing ? 'New password set for' : 'Admin created:'} ${email}\nPassword (shown once): ${password}`)
} catch (error) {
  await client.query('ROLLBACK')
  console.error(error.message)
  process.exitCode = 1
} finally { await client.end() }
