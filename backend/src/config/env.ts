import { config } from 'dotenv'
import path from 'node:path'

// Load backend/.env first. During local development, fall back to the
// frontend environment file so both applications can use the same database.
config({ path: path.resolve(process.cwd(), '.env') })
config({ path: path.resolve(process.cwd(), '../.env.local') })

const isProduction = process.env.NODE_ENV === 'production'
const jwtSecret = process.env.JWT_SECRET || 'local-tutor-pulse-secret-change-me'
if (isProduction) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required in production.')
  if (jwtSecret.length < 32 || jwtSecret === 'local-tutor-pulse-secret-change-me') throw new Error('JWT_SECRET must be a strong production secret of at least 32 characters.')
  if (!process.env.FRONTEND_ORIGIN || process.env.FRONTEND_ORIGIN.includes('localhost')) throw new Error('FRONTEND_ORIGIN must be set to the deployed frontend origin in production.')
}

export const env = {
  port: Number(process.env.PORT || 4001),
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL,
  databaseName: process.env.DATABASE_NAME,
  databaseSsl: process.env.DATABASE_SSL === 'true',
  demoMode: process.env.DEMO_MODE === 'true' || !process.env.DATABASE_URL,
  jwtSecret,
}
