'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { CurrentUser, PublicSettings } from '../lib/types'
import { api } from '../lib/client'

const fallbackSettings: PublicSettings = { name: 'TutorPulse', description: '', supportEmail: '', logoFileId: null, registration: { Student: true, Teacher: true, Parent: true } }
type Session = { user: CurrentUser | null; settings: PublicSettings; loading: boolean; error: boolean; setUser: (user: CurrentUser | null) => void; refresh: () => Promise<void>; signOut: () => Promise<void> }
// A full page load clears everything the signed-in person had on screen.
// eslint-disable-next-line @next/next/no-location-assign-relative-destination
const leave = () => window.location.assign('/')
const SessionContext = createContext<Session | null>(null)
export function useSession() { const session = useContext(SessionContext); if (!session) throw new Error('SessionProvider is missing.'); return session }

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ user: CurrentUser | null; loading: boolean; error: boolean }>({ user: null, loading: true, error: false })
  const [settings, setSettings] = useState(fallbackSettings)
  const setUser = useCallback((user: CurrentUser | null) => setState({ user, loading: false, error: false }), [])
  const refresh = useCallback(() => Promise.all([
    api<{ user: CurrentUser | null }>('auth/me').then(me => setState({ user: me.user, loading: false, error: false }), () => setState(previous => ({ ...previous, loading: false, error: !previous.user }))),
    api<PublicSettings>('settings').then(setSettings, () => undefined),
  ]).then(() => undefined), [])
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [refresh])
  const signOut = useCallback(async () => { await api('auth/logout', { method: 'POST' }); leave() }, [])
  const value = useMemo(() => ({ ...state, settings, setUser, refresh, signOut }), [state, settings, setUser, refresh, signOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
