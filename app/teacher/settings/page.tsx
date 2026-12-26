'use client'

import { useState } from 'react'
import { api, useAction, useApi } from '../../../lib/client'
import { AccountCard, draftFrom, NotificationPreferences, PasswordCard, type ProfileData } from '../../../components/account'
import { Alert, ButtonLink, Card, Checkbox, Load, PageHead, useFeedback } from '../../../components/ui'

export default function TeacherSettings() {
  const profile = useApi<ProfileData>('account/profile')
  return <div className="stack"><PageHead title="Settings" text="Control your account and how you are contacted."><ButtonLink variant="secondary" href="/teacher/profile">Edit profile</ButtonLink></PageHead><Card title="Messages from parents"><Load from={profile}>{data => <Availability data={data} />}</Load></Card><NotificationPreferences /><PasswordCard /><AccountCard /></div>
}
function Availability({ data }: { data: ProfileData }) {
  const { toast } = useFeedback()
  const [open, setOpen] = useState(() => draftFrom(data).teacher!.acceptsMessages)
  const save = useAction(async (acceptsMessages: boolean) => {
    const draft = draftFrom(await api<ProfileData>('account/profile'))
    await api('account/profile', { method: 'PUT', body: { ...draft, teacher: { ...draft.teacher, acceptsMessages } } })
    setOpen(acceptsMessages); toast('Setting saved.')
  })
  return <>{save.error && <Alert tone="error">{save.error}</Alert>}<Checkbox label="Accept new conversations" hint="Parents of students in your courses can write to you. Existing conversations stay open." checked={open} disabled={save.busy} onChange={event => void save.run(event.target.checked)} /></>
}
