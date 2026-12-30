import bcrypt from 'bcryptjs'
import { one, run } from './db'
import { ApiError, type Context, type SessionUser } from './http'

export const SESSION_COOKIE = 'tp_session'
const encoder = new TextEncoder()

export const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
export async function hashToken(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export const hashPassword = (password: string) => bcrypt.hash(password, 10)
// Compared against when the account does not exist, so response time does not reveal which emails are registered.
const absentHash = '$2b$10$oUzgGG722ajlfvW9hcN5I.gTe4sn9PrUBWNVKHt3wK2Kn49hB9QrK'
export const checkPassword = async (password: string, hash: string | undefined) => (await bcrypt.compare(password, hash ?? absentHash)) && hash !== undefined

function sessionToken(request: Request) {
  return request.headers.get('cookie')?.split(/;\s*/).find(part => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1)
}
function writeCookie(context: Context, value: string, maxAge?: number) {
  const secure = new URL(context.request.url).protocol === 'https:' || context.request.headers.get('x-forwarded-proto') === 'https'
  context.headers.append('set-cookie', [`${SESSION_COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', secure && 'Secure', maxAge !== undefined && `Max-Age=${maxAge}`].filter(Boolean).join('; '))
}

export async function startSession(context: Context, userId: string, remember: boolean, openedBy: string | null = null) {
  const token = randomToken()
  const seconds = remember ? 30 * 86_400 : 12 * 3_600
  await run("INSERT INTO sessions (token_hash, user_id, expires_at, opened_by) VALUES ($1, $2, now() + make_interval(secs => $3), $4)", [await hashToken(token), userId, seconds, openedBy])
  await run('DELETE FROM sessions WHERE user_id = $1 AND expires_at < now()', [userId])
  writeCookie(context, token, remember ? seconds : undefined)
}
// Ends the current session without touching the cookie, for when another session takes its place in the same response.
export async function dropSession(context: Context) {
  const token = sessionToken(context.request)
  if (token) await run('DELETE FROM sessions WHERE token_hash = $1', [await hashToken(token)])
}
export async function endSession(context: Context) {
  await dropSession(context)
  writeCookie(context, '', 0)
}
export async function endOtherSessions(context: Context, userId: string) {
  const token = sessionToken(context.request)
  await run('DELETE FROM sessions WHERE (user_id = $1 OR opened_by = $1) AND token_hash <> $2', [userId, token ? await hashToken(token) : ''])
}

export async function sessionUser(request: Request): Promise<SessionUser | null> {
  const token = sessionToken(request)
  if (!token) return null
  const user = await one<SessionUser & { stale: boolean }>(`SELECT u.id, u.name, u.email, u.role, p.id AS "openedBy", p.name AS "openedByName", (u.last_active_at IS NULL OR u.last_active_at < now() - interval '5 minutes') AS stale
    FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN users p ON p.id = s.opened_by WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active
    AND (s.opened_by IS NULL OR (p.is_active AND u.managed_by = p.id AND EXISTS (SELECT 1 FROM parent_child_links l WHERE l.parent_id = p.id AND l.student_id = u.id AND l.status = 'approved')))`, [await hashToken(token)])
  if (user?.stale) await run('UPDATE users SET last_active_at = now() WHERE id = $1', [user.id])
  return user && { id: user.id, name: user.name, email: user.email, role: user.role, openedBy: user.openedBy, openedByName: user.openedByName }
}

export async function rateLimit(key: string, max: number, windowSeconds: number) {
  const result = await one<{ hits: number; wait: number }>(`INSERT INTO rate_limits AS r (key, hits, resets_at) VALUES ($1, 1, now() + make_interval(secs => $2))
    ON CONFLICT (key) DO UPDATE SET hits = CASE WHEN r.resets_at < now() THEN 1 ELSE r.hits + 1 END, resets_at = CASE WHEN r.resets_at < now() THEN excluded.resets_at ELSE r.resets_at END
    RETURNING hits, ceil(extract(epoch FROM resets_at - now()))::int AS wait`, [await hashToken(key), windowSeconds])
  if (result && result.hits > max) throw new ApiError(429, `Too many attempts. Try again in ${Math.max(1, Math.ceil(result.wait / 60))} minute(s).`)
}
export async function clearRateLimit(key: string) { await run('DELETE FROM rate_limits WHERE key = $1', [await hashToken(key)]) }
