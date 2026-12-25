import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'
import pg from 'pg'
import bcrypt from 'bcryptjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(here, '..')
config({ path: path.join(backendRoot, '.env') })
config({ path: path.resolve(backendRoot, '../.env.local') })
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured.')
const databaseUrl = new URL(process.env.DATABASE_URL)
if (process.env.DATABASE_NAME) databaseUrl.pathname = `/${process.env.DATABASE_NAME}`
const pool = new pg.Pool({ connectionString: databaseUrl.toString(), ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined })
try {
  await pool.query(await fs.readFile(path.join(backendRoot, 'sql/schema.sql'), 'utf8'))
  const hashes = await Promise.all(['Student@123', 'Parent@123', 'Teacher@123', 'Admin@123'].map(password => bcrypt.hash(password, 12)))
  await pool.query(`INSERT INTO users (name,email,password_hash,role) VALUES ('Maya Kim','maya@tutorpulse.school',$1,'Student'),('Alex Morgan','alex@tutorpulse.school',$2,'Parent'),('Olivia Chen','olivia@tutorpulse.school',$3,'Teacher'),('Jordan Davis','admin@tutorpulse.school',$4,'Admin') ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name, role=EXCLUDED.role`, hashes)
  const teacherId = (await pool.query("SELECT id FROM users WHERE email='olivia@tutorpulse.school'")).rows[0].id
  await pool.query(`INSERT INTO courses (teacher_id,title,description,price_cents,status) VALUES ($1,'Mathematics Mastery','Build confidence with algebra, geometry and real-world challenges.',149900,'approved'),($1,'English Communication','Find your voice through stories, conversation and creative projects.',99900,'approved'),($1,'Science Explorers','Ask big questions, run experiments and understand the world around us.',129900,'approved') ON CONFLICT DO NOTHING`, [teacherId])
  console.log('Database schema and demo data are ready.')
} finally { await pool.end() }
