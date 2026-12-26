export type Role = 'Student' | 'Parent' | 'Teacher' | 'Admin'
export type AuthUser = { id: string; name: string; email: string; role: Role }

export async function backendRequest<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`/api/backend${path}`, { ...options, headers })
  const data = await response.json().catch(() => null) as T & { error?: string } | null
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`)
  return data as T
}
