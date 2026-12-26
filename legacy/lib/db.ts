import { Pool } from 'pg'

declare global { var oneonPool: Pool | undefined }
const connectionString = (() => {
  if (!process.env.DATABASE_URL || !process.env.DATABASE_NAME) return process.env.DATABASE_URL
  const url = new URL(process.env.DATABASE_URL)
  url.pathname = `/${process.env.DATABASE_NAME}`
  return url.toString()
})()
export const db = globalThis.oneonPool ?? new Pool({
  connectionString,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
})
if (process.env.NODE_ENV !== 'production') globalThis.oneonPool = db
