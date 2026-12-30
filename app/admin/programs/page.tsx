'use client'

import { useState } from 'react'
import { GraduationCap, Plus } from 'lucide-react'
import { api, plural, useAction, useApi } from '../../../lib/client'
import { programLevels, studentGroups } from '../../../lib/models'
import { Alert, Badge, Button, Checkbox, Empty, Load, Modal, PageHead, SelectField, TextArea, TextField, useFeedback } from '../../../components/ui'

type Item = { id: string; title: string; description: string; level: keyof typeof programLevels; studentGroup: string; published: boolean; studentCount: number; credits: number; courses: Array<{ id: string; title: string }> }
type Option = { id: string; title: string; credits: number; studentGroup: string }

export default function ProgramsAdminPage() {
  const { confirm, toast } = useFeedback()
  const [editing, setEditing] = useState<{ item?: Item } | null>(null)
  const data = useApi<{ programs: Item[]; courses: Option[] }>('admin/programs')
  return <div className="stack"><PageHead title="Programs" text="Group published courses into a program for a class, from Nursery to Class 12, or a Diploma."><Button onClick={() => setEditing({})}><Plus size={16} aria-hidden />Add program</Button></PageHead>
    <Load from={data}>{({ programs, courses }) => <>{programs.length ? <div className="grid-2">{programs.map(item => <article key={item.id} className="card stack-md">
      <div className="spread"><h2 style={{ fontSize: 17 }}>{item.title}</h2><Badge tone={item.published ? 'success' : 'neutral'}>{item.published ? 'Published' : 'Draft'}</Badge></div>
      <span className="muted small">{programLevels[item.level]} · {item.studentGroup === 'All' ? 'All classes' : item.studentGroup} · {plural(item.courses.length, 'course')} · {plural(item.credits, 'credit')} · {plural(item.studentCount, 'student')}</span>
      <ul className="bullets">{item.courses.map(course => <li key={course.id}>{course.title}</li>)}</ul>
      <div className="row-tight"><Button size="sm" variant="secondary" onClick={() => setEditing({ item })}>Edit</Button>{!item.studentCount && <Button size="sm" variant="ghost" className="danger" onClick={() => confirm({ title: `Delete ${item.title}?`, text: 'The courses in it are kept.', confirm: 'Delete', danger: true, action: async () => { await api(`admin/programs/${item.id}`, { method: 'DELETE' }); toast('Program deleted.'); data.reload() } })}>Delete</Button>}</div></article>)}</div>
      : <div className="card"><Empty icon={<GraduationCap size={20} />} title="No programs yet" text="Publish some courses, then group them into a program." /></div>}
      {editing && <Modal wide title={editing.item ? 'Edit program' : 'Add program'} onClose={() => setEditing(null)}><ProgramForm item={editing.item} courses={courses} onDone={() => { setEditing(null); toast('Program saved.'); data.reload() }} /></Modal>}</>}</Load></div>
}

function ProgramForm({ item, courses, onDone }: { item?: Item; courses: Option[]; onDone: () => void }) {
  const [draft, setDraft] = useState({ title: item?.title ?? '', description: item?.description ?? '', level: item?.level ?? '', studentGroup: item?.studentGroup ?? 'All', published: item?.published ?? false, courseIds: item?.courses.map(course => course.id) ?? [] })
  const set = (values: Partial<typeof draft>) => setDraft({ ...draft, ...values })
  const locked = Boolean(item?.studentCount)
  // A course that was unpublished after being added is still listed, so it can be seen and removed.
  const options = [...courses, ...(item?.courses ?? []).filter(course => !courses.some(option => option.id === course.id)).map(course => ({ ...course, credits: 0, studentGroup: 'not published' }))]
  // Keeps the list short: the chosen class, courses open to everyone, and whatever is already ticked.
  const listed = options.filter(course => draft.studentGroup === 'All' || ['All', draft.studentGroup].includes(course.studentGroup) || draft.courseIds.includes(course.id))
  const save = useAction(async () => { await api(item ? `admin/programs/${item.id}` : 'admin/programs', { method: item ? 'PUT' : 'POST', body: draft }); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run() }}>
    <TextField label="Program title" placeholder="For example: Class 8 Foundation Program" maxLength={120} value={draft.title} onChange={event => set({ title: event.target.value })} error={save.fields.title} />
    <SelectField label="Level" placeholder="Choose a level" options={Object.entries(programLevels).map(([value, label]) => ({ value, label }))} value={draft.level} onChange={event => set({ level: event.target.value as Item['level'] })} error={save.fields.level} />
    <SelectField label="Class" hint="Choosing a class narrows the course list below." options={[{ value: 'All', label: 'All classes' }, ...studentGroups.map(value => ({ value, label: value }))]} value={draft.studentGroup} onChange={event => set({ studentGroup: event.target.value })} />
    <TextArea label="Description" optional rows={3} maxLength={1000} value={draft.description} onChange={event => set({ description: event.target.value })} />
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}><legend className="field-label">Courses</legend>{locked && <span className="hint">Students have joined, so the course list is fixed.</span>}
      {listed.length ? <div className="stack-sm">{listed.map(course => <Checkbox key={course.id} label={course.title} hint={course.credits ? `${plural(course.credits, 'credit')} · ${course.studentGroup}` : course.studentGroup} disabled={locked} checked={draft.courseIds.includes(course.id)} onChange={event => set({ courseIds: event.target.checked ? [...draft.courseIds, course.id] : draft.courseIds.filter(id => id !== course.id) })} />)}</div> : <span className="muted small">No published courses for this class yet.</span>}
      {save.fields.courseIds && <span className="error">{save.fields.courseIds}</span>}</fieldset>
    <Checkbox label="Published" hint="Students can see and join it." checked={draft.published} onChange={event => set({ published: event.target.checked })} />
    {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Save program</Button></div></form>
}
