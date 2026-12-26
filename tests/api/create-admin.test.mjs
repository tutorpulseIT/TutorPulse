import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { after, test } from 'node:test'
import { Client, closeDatabase, uniqueEmail } from '../helpers.mjs'

after(closeDatabase)
const run = (...args) => spawnSync(process.execPath, ['scripts/create-admin.mjs', ...args], { encoding: 'utf8' })
const passwordFrom = result => /shown once\): (\S+)/.exec(result.stdout)?.[1]

test('the admin script creates an admin, resets only admins and signs them out', async () => {
  const email = uniqueEmail('owner')
  const created = run('Site Owner', email)
  assert.equal(created.status, 0, created.stderr)
  const admin = new Client()
  await admin.post('auth/login', { email, password: passwordFrom(created) })
  await admin.get('admin/users')

  assert.equal(run('Site Owner', email).status, 1)
  const reset = run('Site Owner', email, '--reset')
  assert.equal(reset.status, 0, reset.stderr)
  await assert.rejects(admin.get('admin/users'))
  await assert.rejects(new Client().post('auth/login', { email, password: passwordFrom(created) }))
  await new Client().post('auth/login', { email, password: passwordFrom(reset) })

  const student = uniqueEmail('not-admin')
  await new Client().post('auth/register', { name: 'A Student', email: student, password: 'Learning123', confirmPassword: 'Learning123', role: 'Student', acceptTerms: true })
  assert.equal(run('A Student', student, '--reset').status, 1)
  assert.equal(run('Nobody').status, 1)
})
