import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function loadEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(root, name)
    if (!existsSync(file)) continue
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2')
    }
  }
}

export function connectionConfig(databaseName = process.env.DATABASE_NAME) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured.')
  const url = new URL(process.env.DATABASE_URL)
  if (databaseName) url.pathname = `/${databaseName}`
  return { connectionString: url.toString(), ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: process.env.DATABASE_SSL_ALLOW_SELF_SIGNED !== 'true' } : undefined }
}
