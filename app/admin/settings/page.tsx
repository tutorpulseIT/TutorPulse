'use client'

import { useState } from 'react'
import type { PublicSettings } from '../../../lib/types'
import { api, useAction, useApi } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { Alert, Button, ButtonLink, Card, Checkbox, FileUpload, imageTypes, Load, PageHead, TextArea, TextField, useFeedback } from '../../../components/ui'

type Settings = PublicSettings & { moderation: boolean; notifyAdmins: boolean; notifyParents: boolean }
export default function SettingsPage() {
  const settings = useApi<{ settings: Settings }>('admin/settings')
  return <div className="stack"><PageHead title="Platform settings" text="These apply to everyone. Every change is recorded in the audit logs."><ButtonLink variant="secondary" href="/admin/account">My account</ButtonLink></PageHead><Load from={settings}>{data => <SettingsForm initial={data.settings} />}</Load></div>
}
function SettingsForm({ initial }: { initial: Settings }) {
  const { refresh } = useSession()
  const { toast } = useFeedback()
  const [draft, setDraft] = useState(initial)
  const set = (values: Partial<Settings>) => setDraft({ ...draft, ...values })
  const save = useAction(async () => {
    const { name, description, supportEmail, logoFileId, registration, moderation, notifyAdmins, notifyParents } = draft
    await api('admin/settings', { method: 'PUT', body: { name, description, supportEmail, logoFileId, registration, moderation, notifyAdmins, notifyParents } })
    await refresh(); toast('Settings saved.')
  })
  return <form className="stack" noValidate onSubmit={event => { event.preventDefault(); void save.run() }}><Card title="Branding"><div className="stack-md"><TextField label="Platform name" maxLength={60} value={draft.name} onChange={event => set({ name: event.target.value })} error={save.fields.name} /><TextArea label="Description" rows={3} maxLength={400} hint="Shown in the website footer." value={draft.description} onChange={event => set({ description: event.target.value })} error={save.fields.description} /><FileUpload label="Logo" purpose="branding" accept={imageTypes} hint="A square image up to 2 MB" value={draft.logoFileId ? { id: draft.logoFileId, name: 'Current logo' } : null} onChange={file => set({ logoFileId: file?.id ?? null })} /><TextField label="Support email" optional type="email" hint="Shown on the contact page. Leave empty to show only the contact form." value={draft.supportEmail} onChange={event => set({ supportEmail: event.target.value })} error={save.fields.supportEmail} /></div></Card>
    <Card title="Registration"><div className="stack-md">{(['Student', 'Teacher', 'Parent'] as const).map(role => <Checkbox key={role} label={`Allow new ${role.toLowerCase()} accounts`} checked={draft.registration[role]} onChange={event => set({ registration: { ...draft.registration, [role]: event.target.checked } })} />)}<p className="muted small">Administrator accounts can never be registered publicly. Promote an existing account from Users.</p></div></Card>
    <Card title="Moderation and notifications"><div className="stack-md"><Checkbox label="Review courses before publishing" hint="When off, teachers publish directly to the catalog." checked={draft.moderation} onChange={event => set({ moderation: event.target.checked })} /><Checkbox label="Notify administrators about submitted courses" checked={draft.notifyAdmins} onChange={event => set({ notifyAdmins: event.target.checked })} /><Checkbox label="Send learning updates to linked parents" checked={draft.notifyParents} onChange={event => set({ notifyParents: event.target.checked })} /></div></Card>{save.error && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Save settings</Button></div></form>
}
