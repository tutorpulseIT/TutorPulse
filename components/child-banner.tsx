'use client'

import { useState } from 'react'
import { api, useAction } from '../lib/client'
import { Alert, Button, Modal, PasswordField } from './ui'

// Shown while a parent is using a young child's profile.
export function ChildBanner({ name, parent }: { name: string; parent: string }) {
  const [leaving, setLeaving] = useState(false)
  const back = useAction(async (form: HTMLFormElement) => {
    await api('auth/return', { method: 'POST', body: { password: new FormData(form).get('password') } })
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/parent/children')
  })
  return <div className="child-banner" role="region" aria-label="Child profile"><span>You are learning as <b>{name}</b></span><Button size="sm" variant="secondary" onClick={() => setLeaving(true)}>Back to parent account</Button>
    {leaving && <Modal title="Back to the parent account" onClose={() => setLeaving(false)}><form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void back.run(event.currentTarget) }}><p className="muted">{parent}, enter your password to continue.</p><PasswordField name="password" label="Parent’s password" autoComplete="current-password" error={back.fields.password} />{back.error && !back.fields.password && <Alert tone="error">{back.error}</Alert>}<div><Button type="submit" busy={back.busy}>Continue</Button></div></form></Modal>}</div>
}
