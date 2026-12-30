import { z } from 'zod'
import type { Role } from '../lib/types'

export type SessionUser = { id: string; name: string; email: string | null; role: Role; openedBy?: string | null; openedByName?: string | null }

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly fields?: Record<string, string>) { super(message) }
}
export const notFound = (what: string) => new ApiError(404, `${what} not found.`)

export class Context {
  constructor(readonly request: Request, readonly params: Record<string, string>, readonly search: URLSearchParams, private readonly sessionUser: SessionUser | null, readonly headers: Headers) {}
  get user(): SessionUser {
    if (!this.sessionUser) throw new ApiError(401, 'Please sign in to continue.')
    return this.sessionUser
  }
  get optionalUser() { return this.sessionUser }
  get ip() { return this.request.headers.get('cf-connecting-ip') ?? 'local' }
  async body<S extends z.ZodType>(schema: S): Promise<z.infer<S>> {
    const raw = await this.request.json().catch(() => { throw new ApiError(400, 'The request body is not valid JSON.') })
    const parsed = schema.safeParse(raw)
    if (parsed.success) return parsed.data
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message
    throw new ApiError(400, Object.values(fields)[0], fields)
  }
  page(defaultSize = 12) {
    const read = (name: string, fallback: number, max: number) => {
      const value = Number.parseInt(this.search.get(name) ?? '', 10)
      return Number.isFinite(value) && value > 0 ? Math.min(value, max) : fallback
    }
    const page = read('page', 1, 100_000)
    const size = read('pageSize', defaultSize, 100)
    return { page, size, offset: (page - 1) * size }
  }
  text(name: string) { return this.search.get(name)?.trim() || null }
  choice<T extends string>(name: string, allowed: readonly T[]): T | null {
    const value = this.search.get(name)
    return allowed.includes(value as T) ? value as T : null
  }
  uuid(name: string) {
    const value = this.search.get(name)
    if (!value) return null
    if (!isUuid(value)) throw new ApiError(400, `${name} is not valid.`)
    return value
  }
  date(name: string) {
    const value = this.search.get(name)
    if (!value) return null
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw new ApiError(400, `${name} is not a valid date.`)
    return value
  }
}

export const isUuid = (value: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
export const paged = <T extends { total: number }>(items: T[], page: { page: number; size: number }) => {
  const total = items[0]?.total ?? 0
  return { items: items.map(item => ({ ...item, total: undefined })), page: page.page, pageSize: page.size, total, pages: Math.max(1, Math.ceil(total / page.size)) }
}
export const like = (value: string | null) => value === null ? null : `%${value.replace(/[\\%_]/g, '\\$&')}%`

type Handler = (context: Context) => Promise<unknown>
type Access = 'public' | 'any' | Role[]
type Route = { method: string; segments: string[]; access: Access; handler: Handler }

export class Router {
  readonly routes: Route[] = []
  add(method: string, path: string, access: Access, handler: Handler) {
    this.routes.push({ method, segments: path.split('/').filter(Boolean), access, handler })
  }
  match(method: string, path: string[]) {
    let pathExists = false
    for (const route of this.routes) {
      if (route.segments.length !== path.length) continue
      const params: Record<string, string> = {}
      const matches = route.segments.every((segment, index) => {
        if (!segment.startsWith(':')) return segment === path[index]
        params[segment.slice(1)] = path[index]
        return true
      })
      if (!matches) continue
      pathExists = true
      if (route.method === method) return { route, params }
    }
    throw pathExists ? new ApiError(405, 'Method not allowed.') : new ApiError(404, 'Not found.')
  }
}

export const field = {
  id: z.string().refine(isUuid, 'Choose a valid item.'),
  name: z.string({ error: 'Enter your full name.' }).trim().min(2, 'Enter your full name.').max(120, 'Use 120 characters or fewer.'),
  email: z.string({ error: 'Enter your email address.' }).trim().toLowerCase().max(255, 'That email address is too long.').pipe(z.email('Enter a valid email address.')),
  username: z.string({ error: 'Choose a username.' }).trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,29}$/, 'Use 3 to 30 letters, numbers, dots, dashes or underscores, without spaces.'),
  password: z.string({ error: 'Enter a password.' }).min(8, 'Use at least 8 characters.').refine(value => new TextEncoder().encode(value).length <= 72, 'Use a password of 72 characters or fewer.').refine(value => /[a-z]/i.test(value) && /\d/.test(value), 'Include at least one letter and one number.'),
  text: (label: string, max: number, min = 1) => z.string({ error: `${label} is required.` }).trim().min(min, min > 1 ? `${label} must be at least ${min} characters.` : `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`),
  optionalText: (label: string, max: number) => z.string().trim().max(max, `${label} must be ${max} characters or fewer.`).default(''),
  tags: z.array(z.string().trim().min(1).max(60)).max(20, 'Choose 20 or fewer.').default([]),
  link: z.string().trim().max(2000, 'That link is too long.').refine(value => { try { return ['http:', 'https:'].includes(new URL(value).protocol) } catch { return false } }, 'Enter a full link starting with https://'),
  dueDate: z.iso.datetime({ offset: true, error: 'Enter a valid date and time.' }).nullable().default(null),
}
