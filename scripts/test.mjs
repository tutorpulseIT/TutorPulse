// Runs API or browser tests against a throwaway database. Usage: node scripts/test.mjs api|e2e|controls [file prefix] [--dev | --worker] [--keep]
// --worker tests the built Cloudflare Worker (run `npx opennextjs-cloudflare build` first).
import { spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import pg from 'pg'
import { connectionConfig, loadEnv, root } from './env.mjs'
import { migrate } from './migrate.mjs'

loadEnv()
const suite = ['e2e', 'controls'].includes(process.argv[2]) ? process.argv[2] : 'api'
const only = process.argv[3]?.startsWith('--') ? undefined : process.argv[3]
const database = `tutorpulse_test_${suite}`
const admin = new pg.Client(connectionConfig('postgres'))
await admin.connect()
const recreate = async () => { await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`); await admin.query(`CREATE DATABASE ${database}`) }
await recreate()
await migrate(connectionConfig(database), { log: () => {} })

const port = await new Promise(resolve => { const probe = createServer().listen(0, () => { const { port } = probe.address(); probe.close(() => resolve(port)) }) })
const base = `http://${process.argv.includes('--worker') ? '127.0.0.1' : 'localhost'}:${port}`
// Email variables are blanked so a test run can never send real mail.
const env = { ...process.env, DATABASE_NAME: database, RESEND_API_KEY: '', APP_URL: '', NEXT_TELEMETRY_DISABLED: '1', CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: connectionConfig(database).connectionString }
const worker = process.argv.includes('--worker')
let secrets
if (worker) {
  secrets = mkdtempSync(path.join(os.tmpdir(), 'tutorpulse-'))
  writeFileSync(path.join(secrets, 'worker.env'), ['DATABASE_URL', 'DATABASE_SSL'].map(name => `${name}="${name === 'DATABASE_URL' ? connectionConfig(database).connectionString : env[name] ?? 'false'}"`).join('\n') + `\nDATABASE_NAME="${database}"\nRESEND_API_KEY=""\nAPP_URL=""\n`)
}
const command = worker ? ['node_modules/wrangler/wrangler-dist/cli.js', 'dev', '--port', String(port), '--ip', '127.0.0.1', '--env-file', path.join(secrets, 'worker.env'), '--persist-to', path.join(secrets, 'state')]
  : ['node_modules/next/dist/bin/next', process.argv.includes('--dev') ? 'dev' : 'start', '-p', String(port)]
const server = spawn(process.execPath, [path.join(root, command[0]), ...command.slice(1)], { cwd: root, env: { ...env, ...(worker && { CI: '1', WRANGLER_SEND_METRICS: 'false' }) }, stdio: ['ignore', 'pipe', 'pipe'] })
let log = ''
for (const stream of [server.stdout, server.stderr]) stream.on('data', chunk => { log += chunk })

let code = 1
try {
  const deadline = Date.now() + 90_000
  for (;;) {
    if (server.exitCode !== null) throw new Error(`The server stopped early.\n${log}`)
    if (await fetch(`${base}/api/backend/health`).then(response => response.ok, () => false)) break
    if (Date.now() > deadline) throw new Error(`The server did not become ready.\n${log}`)
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  const files = readdirSync(path.join(root, 'tests', suite)).filter(name => name.endsWith('.test.mjs') && (!only || name.startsWith(only))).map(name => path.join('tests', suite, name))
  const tests = spawn(process.execPath, ['--test', '--test-concurrency=4', '--test-reporter=spec', ...files], { cwd: root, stdio: 'inherit', env: { ...env, TEST_BASE_URL: base, TEST_DATABASE_URL: connectionConfig(database).connectionString } })
  code = await new Promise(resolve => tests.on('exit', resolve))
} catch (error) { console.error(error.message) }
finally {
  const errors = log.split('\n').filter(line => /api error|⨯|Error:/.test(line))
  if (errors.length) console.log(`\nServer errors:\n${errors.slice(0, 20).join('\n')}`)
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/t', '/f'], { stdio: 'ignore' }); else server.kill()
  await new Promise(resolve => { if (server.exitCode !== null) resolve(); else server.on('exit', resolve) })
  if (secrets) {
    rmSync(path.join(secrets, 'worker.env'), { force: true })
    try { rmSync(secrets, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }) } catch { console.log(`Could not remove the temporary Worker state in ${secrets}.`) }
  }
  if (!process.argv.includes('--keep')) await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`)
  await admin.end()
}
process.exit(code ?? 1)
