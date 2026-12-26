import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

export type LocalUser = {
  id: string
  name: string
  email: string
  password_hash: string
  role: 'Student' | 'Parent' | 'Teacher' | 'Admin'
}

const filePath = path.join(process.cwd(), '.local-data', 'users.json')
const demoUser: LocalUser = {
  id: 'local-maya',
  name: 'Maya Sharma',
  email: 'maya@oneondigital.school',
  password_hash: '$2b$12$T9uvx5.RaZk0BQ3Pkqelp.NF7sGNl8vnuMXb9fYG4wxXC2rVXScpG',
  role: 'Student',
}

async function loadUsers(): Promise<LocalUser[]> {
  try {
    return JSON.parse(await readFile(filePath, 'utf8')) as LocalUser[]
  } catch {
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, JSON.stringify([demoUser], null, 2))
    return [demoUser]
  }
}

async function saveUsers(users: LocalUser[]) {
  await mkdir(path.dirname(filePath), { recursive: true })
  await writeFile(filePath, JSON.stringify(users, null, 2))
}

export async function findLocalUser(email: string) {
  const users = await loadUsers()
  return users.find(user => user.email === email) ?? null
}

export async function createLocalUser(input: Omit<LocalUser, 'id'>) {
  const users = await loadUsers()
  const user: LocalUser = { id: randomUUID(), ...input }
  users.push(user)
  await saveUsers(users)
  return user
}
