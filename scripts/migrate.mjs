import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import pg from 'pg'
import { connectionConfig, loadEnv, root } from './env.mjs'

export async function migrate(config, { statusOnly = false, log = console.log } = {}) {
  const client = new pg.Client(config)
  await client.connect()
  try {
    await client.query('SELECT pg_advisory_lock(727401)')
    const tracked = (await client.query("SELECT to_regclass('public.schema_migrations') AS name")).rows[0].name
    if (!tracked && !statusOnly) await client.query('CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
    const applied = new Set(tracked ? (await client.query('SELECT name FROM schema_migrations')).rows.map(row => row.name) : [])
    const directory = path.join(root, 'db', 'migrations')
    for (const name of (await readdir(directory)).filter(file => file.endsWith('.sql')).sort()) {
      if (applied.has(name)) { log(`applied  ${name}`); continue }
      if (statusOnly) { log(`pending  ${name}`); continue }
      await client.query('BEGIN')
      try {
        await client.query(await readFile(path.join(directory, name), 'utf8'))
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
        await client.query('COMMIT')
        log(`migrated ${name}`)
      } catch (error) {
        await client.query('ROLLBACK')
        throw new Error(`${name} failed and was rolled back: ${error.message}`, { cause: error })
      }
    }
  } finally { await client.end() }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadEnv()
  await migrate(connectionConfig(), { statusOnly: process.argv.includes('--status') })
}
