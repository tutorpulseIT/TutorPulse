import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'

const COOKIE_NAME = 'oneon-session'
const secret = new TextEncoder().encode(process.env.AUTH_SECRET || 'local-development-secret-change-me')
export async function createSession(userId: string) {
  const token = await new SignJWT({ userId }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('7d').sign(secret)
  ;(await cookies()).set(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 * 7, path: '/' })
}
export async function destroySession() { (await cookies()).delete(COOKIE_NAME) }
export async function getSessionUserId() {
  const token = (await cookies()).get(COOKIE_NAME)?.value
  if (!token) return null
  try { return (await jwtVerify(token, secret)).payload.userId as string } catch { return null }
}
