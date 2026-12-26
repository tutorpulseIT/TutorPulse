import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { Client, closeDatabase, sql, uniqueEmail } from '../helpers.mjs'

const folder = mkdtempSync(path.join(os.tmpdir(), 'tp-import-'))
after(async () => { rmSync(folder, { recursive: true, force: true }); await closeDatabase() })

test('the D1 import previews, keeps passwords working, skips demo accounts and can run twice', async () => {
  const email = uniqueEmail('d1')
  const source = new Client()
  await source.post('auth/register', { name: 'Old Learner', email: uniqueEmail('hash'), password: 'Learning123', confirmPassword: 'Learning123', role: 'Student', acceptTerms: true })
  const [{ password_hash }] = await sql("SELECT password_hash FROM users WHERE name = 'Old Learner' LIMIT 1")
  const created_at = '2026-01-05 10:00:00'
  const results = [
    [{ id: 'old-1', name: 'Imported Learner', email: email.toUpperCase(), password_hash, role: 'Student', created_at }, { id: 'demo-admin', name: 'Demo', email: 'demo@example.test', password_hash, role: 'Admin', created_at }],
    [{ id: 'math', teacher_id: 'demo-teacher', title: 'Imported course', description: 'From D1', price_cents: 2999, status: 'approved', created_at }],
    [{ id: 'e1', course_id: 'math', student_id: 'old-1', payment_status: 'pending', created_at }, { id: 'e2', course_id: 'math', student_id: 'old-1', payment_status: 'pending', created_at }],
  ]
  const file = path.join(folder, 'export.json')
  writeFileSync(file, JSON.stringify(results.map(rows => ({ results: rows, success: true }))))
  const run = (...flags) => execFileSync(process.execPath, ['scripts/import-d1.mjs', file, ...flags], { encoding: 'utf8' })
  assert.match(run(), /Preview, nothing saved\. Would import: 1 users, 1 courses, 1 enrollments/)
  assert.equal((await sql('SELECT 1 FROM users WHERE email = $1', [email])).length, 0)
  assert.match(run('--apply'), /Imported: 1 users, 1 courses, 1 enrollments/)
  assert.match(run('--apply'), /Imported: 0 users, 0 courses, 0 enrollments/)
  assert.equal((await sql("SELECT 1 FROM users WHERE email = 'demo@example.test'")).length, 0)
  const learner = new Client()
  await learner.post('auth/login', { email, password: 'Learning123' })
  const { courses } = await learner.get('student/courses')
  assert.deepEqual(courses.map(course => [course.title, course.status]), [['Imported course', 'pending']])
})
