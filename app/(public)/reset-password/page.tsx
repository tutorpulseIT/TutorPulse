'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { api, useAction } from '../../../lib/client'
import { Alert, Button, ButtonLink, PasswordField } from '../../../components/ui'

export default function ResetPasswordPage() {
  const token = useSearchParams().get('token')
  const router = useRouter()
  const reset = useAction(async (form: HTMLFormElement) => { await api('auth/reset-password', { method: 'POST', body: { ...Object.fromEntries(new FormData(form)), token } }); router.replace('/login?reset=1') })
  const invalid = !token || !/^[0-9a-f]{64}$/.test(token)
  return <div className="auth"><title>Choose a new password | TutorPulse</title><div className="card stack"><div><h1>Choose a new password</h1><p className="muted">This signs you out on every device.</p></div>
    {invalid ? <><Alert tone="error">This reset link is invalid or has expired.</Alert><ButtonLink href="/forgot-password">Request a new link</ButtonLink></> : <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void reset.run(event.currentTarget) }}>{reset.error && !reset.fields.password && !reset.fields.confirmPassword && <Alert tone="error">{reset.error}</Alert>}<PasswordField name="password" label="New password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={reset.fields.password} required /><PasswordField name="confirmPassword" label="Confirm new password" autoComplete="new-password" error={reset.fields.confirmPassword} required /><Button type="submit" size="lg" busy={reset.busy}>Change password</Button></form>}</div></div>
}
