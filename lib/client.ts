'use client'

import { useCallback, useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

export class RequestError extends Error {
  constructor(readonly status: number, message: string, readonly fields: Record<string, string> = {}) { super(message) }
}

export async function api<T = unknown>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const form = options.body instanceof FormData
  let response: Response
  try {
    response = await fetch(`/api/backend/${path}`, {
      method: options.method ?? 'GET', signal: options.signal,
      headers: options.body !== undefined && !form ? { 'content-type': 'application/json' } : undefined,
      body: form ? options.body as FormData : options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new RequestError(0, 'We could not reach the server. Check your connection and try again.')
  }
  const data = await response.json().catch(() => null) as { error?: string; fields?: Record<string, string> } | null
  if (!response.ok) throw new RequestError(response.status, data?.error ?? 'Something went wrong. Please try again.', data?.fields)
  return data as T
}

const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.'

export function useApi<T>(path: string | null) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<{ path: string | null; version: number; data?: T; error?: string; status?: number }>({ path: null, version: -1 })
  useEffect(() => {
    if (path === null) return
    const controller = new AbortController()
    api<T>(path, { signal: controller.signal }).then(
      data => setState({ path, version, data }),
      (error: unknown) => { if (!controller.signal.aborted) setState(previous => ({ path, version, data: previous.path === path ? previous.data : undefined, error: messageOf(error), status: error instanceof RequestError ? error.status : 0 })) },
    )
    return () => controller.abort()
  }, [path, version])
  const current = state.path === path
  // A new filter or page keeps the previous results on screen until the next ones arrive.
  const refining = !current && path !== null && state.path?.split('?')[0] === path.split('?')[0]
  const reload = useCallback(() => setVersion(value => value + 1), [])
  return { data: current || refining ? state.data : undefined, error: current && state.version === version ? state.error : undefined, status: current ? state.status : undefined, loading: path !== null && (!current || state.version !== version), reload }
}

export function useAction<A extends unknown[]>(work: (...args: A) => Promise<unknown>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const run = async (...args: A) => {
    setBusy(true); setError(''); setFields({})
    try { await work(...args); return true }
    catch (failure) { setError(messageOf(failure)); setFields(failure instanceof RequestError ? failure.fields : {}); return false }
    finally { setBusy(false) }
  }
  return { run, busy, error, fields }
}

// Keeps filters, tabs and page numbers in the URL so they survive reloads and can be shared.
export function useQuery() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const set = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    if (!('page' in changes)) next.delete('page')
    for (const [key, value] of Object.entries(changes)) { if (value) next.set(key, value); else next.delete(key) }
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false })
  }
  return { get: (name: string) => params.get(name) ?? '', set, text: params.toString() }
}

export const safeNext = (value: string | null) => value && /^\/(?![/\\])/.test(value) ? value : null

export const formatDate = (value: string | null | undefined, fallback = '—') => value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : fallback
export const formatDateTime = (value: string | null | undefined, fallback = 'No deadline') => value ? new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : fallback
export const formatDay = (day: string, style: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, style)
export const formatMinutes = (minutes: number | null | undefined) => { if (!minutes) return '0 min'; const hours = Math.floor(minutes / 60); const rest = Math.round(minutes % 60); return [hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(' ') }
export const formatPrice = (cents: number) => cents === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
export const formatPercent = (value: number | null | undefined) => value === null || value === undefined ? '—' : `${value}%`
export const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`
export const toLocalInput = (value: string | null) => { if (!value) return ''; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) }
export const fromLocalInput = (value: string) => value ? new Date(value).toISOString() : null
export const fileUrl = (id: string, download = false) => `/api/backend/files/${id}${download ? '?download=1' : ''}`
