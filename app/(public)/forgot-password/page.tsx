'use client'

import Link from 'next/link'
import { useState } from 'react'
import { api, useAction } from '../../../lib/client'
import { Alert, Button, TextField } from '../../../components/ui'

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState('')
  const request = useAction(async (form: HTMLFormElement) => setMessage((await api<{ message: string }>('auth/forgot-password', { method: 'POST', body: Object.fromEntries(new FormData(form)) })).message))
  return <div className="auth"><title>Forgot password | TutorPulse</title><div className="card stack"><div><h1>Reset your password</h1><p className="muted">Enter your email and we will send a link that works for one hour.</p></div>
    {message ? <Alert tone="success">{message}</Alert> : <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void request.run(event.currentTarget) }}>{request.error && !request.fields.email && <Alert tone="error">{request.error}</Alert>}<TextField name="email" type="email" label="Email" autoComplete="email" error={request.fields.email} required /><Button type="submit" size="lg" busy={request.busy}>Send reset link</Button></form>}
    <p className="center"><Link href="/login" className="strong">Back to login</Link></p></div></div>
}
