'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { LiveSessions, type LiveSession } from '../../../components/live-sessions'
import { api, fromLocalInput, useAction, useApi } from '../../../lib/client'
import { classLabel } from '../../../lib/models'
import { Alert, Button, Load, Modal, PageHead, SelectField, TextField, useFeedback } from '../../../components/ui'

type Course = { id: string; title: string; status: string; studentGroup: string }

export default function TeacherLivePage() {
  const { confirm, toast } = useFeedback()
  const [adding, setAdding] = useState(false)
  const data = useApi<{ sessions: LiveSession[] }>('teacher/live-sessions')
  const courses = useApi<{ courses: Course[] }>('teacher/courses')
  return <div className="stack"><PageHead title="Live classes" text="Schedule an online class and share its meeting link with the students of a course."><Button onClick={() => setAdding(true)}><Plus size={16} aria-hidden />Schedule a class</Button></PageHead>
    <Load from={data}>{({ sessions }) => <LiveSessions sessions={sessions} empty="Schedule your first class. Students of the course are notified." actions={session => <Button size="sm" variant="ghost" className="danger" onClick={() => confirm({ title: `Remove ${session.title}?`, text: 'Students will no longer see it.', confirm: 'Remove', danger: true, action: async () => { await api(`teacher/live-sessions/${session.id}`, { method: 'DELETE' }); toast('Live class removed.'); data.reload() } })}>Remove<span className="sr-only"> {session.title}</span></Button>} />}</Load>
    {adding && <Modal title="Schedule a live class" onClose={() => setAdding(false)}><SessionForm courses={(courses.data?.courses ?? []).filter(course => course.status === 'approved')} onDone={() => { setAdding(false); toast('Live class scheduled.'); data.reload() }} /></Modal>}</div>
}

function SessionForm({ courses, onDone }: { courses: Course[]; onDone: () => void }) {
  const [draft, setDraft] = useState({ courseId: '', title: '', startsAt: '', durationMinutes: 45, link: '' })
  const set = (values: Partial<typeof draft>) => setDraft({ ...draft, ...values })
  const save = useAction(async () => { await api('teacher/live-sessions', { method: 'POST', body: { ...draft, startsAt: fromLocalInput(draft.startsAt) ?? '' } }); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run() }}>
    <SelectField label="Course" hint="Only approved courses are listed." placeholder="Choose a course" options={courses.map(course => ({ value: course.id, label: classLabel(course.title, course.studentGroup) }))} value={draft.courseId} onChange={event => set({ courseId: event.target.value })} error={save.fields.courseId} />
    <TextField label="Title" placeholder="For example: Doubt clearing class" maxLength={150} value={draft.title} onChange={event => set({ title: event.target.value })} error={save.fields.title} />
    <div className="grid-2" style={{ gap: 16 }}><TextField label="Date and time" type="datetime-local" value={draft.startsAt} onChange={event => set({ startsAt: event.target.value })} error={save.fields.startsAt} /><TextField label="Length in minutes" type="number" min={5} max={480} value={Number.isNaN(draft.durationMinutes) ? '' : draft.durationMinutes} onChange={event => set({ durationMinutes: event.target.valueAsNumber })} error={save.fields.durationMinutes} /></div>
    <TextField label="Meeting link" type="url" hint="Paste a Google Meet, Zoom, Teams or Jitsi link." placeholder="https://" value={draft.link} onChange={event => set({ link: event.target.value })} error={save.fields.link} />
    {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Schedule class</Button></div></form>
}
