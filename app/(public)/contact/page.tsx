'use client'

import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { api, useAction } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { Alert, Button, Empty, TextArea, TextField } from '../../../components/ui'

export default function ContactPage() {
  const { user, settings } = useSession()
  const [sent, setSent] = useState(false)
  const send = useAction(async (form: HTMLFormElement) => { await api('contact', { method: 'POST', body: Object.fromEntries(new FormData(form)) }); setSent(true) })
  return <div className="container"><title>Contact | TutorPulse</title><header className="page-banner"><h1>Contact and support</h1><p>Tell us what you need. Your message goes straight to the support team’s queue, and we reply by email.</p></header>
    <div className="detail-grid" style={{ paddingBottom: 88 }}><div className="card">{sent ? <Empty icon={<CheckCircle2 size={20} />} title="Your message has been received" text="We will reply to the email address you gave us."><Button variant="secondary" onClick={() => setSent(false)}>Send another message</Button></Empty> : <form key={user?.id ?? 'guest'} className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void send.run(event.currentTarget) }}>
      {send.error && !Object.keys(send.fields).length && <Alert tone="error">{send.error}</Alert>}
      <div className="grid-2" style={{ gap: 16 }}><TextField name="name" label="Name" autoComplete="name" defaultValue={user?.name} error={send.fields.name} required /><TextField name="email" type="email" label="Email" autoComplete="email" defaultValue={user?.email ?? undefined} error={send.fields.email} required /></div>
      <TextField name="subject" label="Subject" maxLength={150} error={send.fields.subject} required /><TextArea name="message" label="Message" rows={7} maxLength={4000} error={send.fields.message} required />
      <div><Button type="submit" busy={send.busy}>{send.busy ? 'Sending…' : 'Send message'}</Button></div></form>}</div>
      <aside className="stack-md"><h2>Before you write</h2><p className="muted">For questions about a course, students can check the course page and parents can message the teacher from their portal.</p>{settings.supportEmail && <p>You can also email <a href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>.</p>}</aside></div></div>
}
