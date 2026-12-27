'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { roleHome, roleOnboarding, type CurrentUser } from '../../../lib/types'
import { api, safeNext, useAction } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { Alert, Button, Checkbox, PasswordField, TextField } from '../../../components/ui'

const destination = (user: CurrentUser, next: string | null) => !user.onboarded ? roleOnboarding[user.role]! : next && (!/^\/(student|teacher|parent|admin)(\/|$|\?)/.test(next) || next.startsWith(`/${user.role.toLowerCase()}/`)) ? next : roleHome[user.role]

export default function LoginPage() {
  const params = useSearchParams()
  const router = useRouter()
  const { user, setUser } = useSession()
  const next = safeNext(params.get('next'))
  useEffect(() => { if (user) router.replace(destination(user, next)) }, [user, next, router])
  const login = useAction(async (form: HTMLFormElement) => {
    const data = new FormData(form)
    setUser((await api<{ user: CurrentUser }>('auth/login', { method: 'POST', body: { email: data.get('email'), password: data.get('password'), remember: data.get('remember') === 'on' } })).user)
  })
  return <div className="auth"><title>Login | TutorPulse</title><div className="card stack"><div><h1>Welcome back</h1><p className="muted">Sign in to continue where you left off.</p></div>
    {params.get('reset') === '1' && <Alert tone="success">Your password was changed. Sign in with the new one.</Alert>}{login.error && !Object.keys(login.fields).length && <Alert tone="error">{login.error}</Alert>}
    <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void login.run(event.currentTarget) }}><TextField name="email" label="Email or username" autoComplete="username" autoCapitalize="none" spellCheck={false} error={login.fields.email} required /><PasswordField name="password" label="Password" autoComplete="current-password" error={login.fields.password} required /><div className="spread"><Checkbox name="remember" label="Remember me" /><Link href="/forgot-password" className="small strong">Forgot password?</Link></div><Button type="submit" size="lg" busy={login.busy}>{login.busy ? 'Signing in…' : 'Login'}</Button></form>
    <p className="center muted">New here? <Link href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'} className="strong">Create an account</Link></p></div></div>
}
