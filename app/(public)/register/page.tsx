'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { GraduationCap, HeartHandshake, Presentation } from 'lucide-react'
import { roleHome, roleOnboarding, type CurrentUser } from '../../../lib/types'
import { api, safeNext, useAction } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { Alert, Button, Checkbox, PasswordField, TextField } from '../../../components/ui'

const roles = [{ value: 'Student', icon: GraduationCap }, { value: 'Teacher', icon: Presentation }, { value: 'Parent', icon: HeartHandshake }] as const
const strength = (password: string) => [password.length >= 8, /[a-z]/i.test(password) && /\d/.test(password), /[a-z]/.test(password) && /[A-Z]/.test(password), password.length >= 12 || /[^\w\s]/.test(password)].filter(Boolean).length

export default function RegisterPage() {
  const params = useSearchParams()
  const router = useRouter()
  const { user, setUser, settings } = useSession()
  const [password, setPassword] = useState('')
  const next = safeNext(params.get('next'))
  useEffect(() => {
    if (!user) return
    if (next) sessionStorage.setItem('after-onboarding', next)
    router.replace(user.onboarded ? roleHome[user.role] : roleOnboarding[user.role]!)
  }, [user, next, router])
  const register = useAction(async (form: HTMLFormElement) => {
    const data = Object.fromEntries(new FormData(form))
    setUser((await api<{ user: CurrentUser }>('auth/register', { method: 'POST', body: { ...data, acceptTerms: data.acceptTerms === 'on' } })).user)
  })
  const open = roles.filter(role => settings.registration[role.value])
  const score = password ? strength(password) : 0
  if (!open.length) return <div className="auth"><div className="card stack"><h1>Registration is closed</h1><Alert>New accounts are not being accepted right now. <Link href="/contact">Contact us</Link> if you need access.</Alert></div></div>
  const preferred = open.find(role => role.value === params.get('role'))?.value ?? (open.some(role => role.value === 'Student') ? 'Student' : open[0].value)
  return <div className="auth"><title>Create an account | TutorPulse</title><div className="card stack"><div><h1>Create your account</h1><p className="muted">Choose how you will use TutorPulse.</p></div>{register.error && !Object.keys(register.fields).length && <Alert tone="error">{register.error}</Alert>}
    <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void register.run(event.currentTarget) }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="sr-only">Account type</legend><div className="role-choice">{open.map(role => <label key={role.value}><input type="radio" name="role" value={role.value} defaultChecked={role.value === preferred} className="sr-only" /><role.icon size={22} aria-hidden />{role.value}</label>)}</div></fieldset>
      <TextField name="name" label="Full name" autoComplete="name" error={register.fields.name} required /><TextField name="email" type="email" label="Email" autoComplete="email" error={register.fields.email} required />
      <div className="stack-sm"><PasswordField name="password" label="Password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={register.fields.password} value={password} onChange={event => setPassword(event.target.value)} required />{password && <><div className={`meter ${score <= 1 ? 'weak' : score <= 3 ? 'fair' : ''}`} aria-hidden>{[1, 2, 3, 4].map(step => <i key={step} className={step <= score ? 'on' : ''} />)}</div><span className="small muted" aria-live="polite">Password strength: {['too weak', 'too weak', 'fair', 'good', 'strong'][score]}</span></>}</div>
      <PasswordField name="confirmPassword" label="Confirm password" autoComplete="new-password" error={register.fields.confirmPassword} required />
      <div className="field"><Checkbox name="acceptTerms" label={<>I accept the <Link href="/terms" target="_blank">terms of use</Link> and <Link href="/privacy" target="_blank">privacy notice</Link>.</>} />{register.fields.acceptTerms && <span className="error" role="alert">{register.fields.acceptTerms}</span>}</div>
      <Button type="submit" size="lg" busy={register.busy}>{register.busy ? 'Creating your account…' : 'Create account'}</Button></form>
    <p className="center muted">Already have an account? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="strong">Login</Link></p></div></div>
}
