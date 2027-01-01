'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { classLabel, type TeacherCourse } from '../lib/models'
import { api, fromLocalInput, toLocalInput, useAction, useApi, useQuery } from '../lib/client'
import { Alert, Button, ButtonLink, Checkbox, documentTypes, Empty, FileUpload, Load, PageHead, SelectField, TextArea, TextField, useFeedback } from './ui'

type Saved = { id?: string; courseId: string; title: string; description: string; instructions: string; totalMarks: number; dueAt: string | null; submissionType: string; allowLate: boolean; allowResubmit: boolean; attachmentFileId: string | null; attachmentName: string | null; status: string }
export function AssignmentEditor({ id }: { id?: string }) {
  const query = useQuery()
  const courses = useApi<{ courses: TeacherCourse[] }>('teacher/courses')
  const existing = useApi<{ assignment: Saved }>(id ? `teacher/assignments/${id}` : null)
  const blank: Saved = { courseId: query.get('course'), title: '', description: '', instructions: '', totalMarks: 100, dueAt: null, submissionType: 'both', allowLate: true, allowResubmit: true, attachmentFileId: null, attachmentName: null, status: 'draft' }
  return <div className="stack" style={{ maxWidth: 860 }}><PageHead crumbs={[{ label: 'Assignments', href: '/teacher/assignments' }]} title={id ? 'Edit assignment' : 'New assignment'} /><Load from={courses}>{({ courses: list }) => !list.length ? <div className="card"><Empty title="Create a course first" text="Assignments belong to a course."><ButtonLink href="/teacher/courses/new">Create course</ButtonLink></Empty></div> : id ? <Load from={existing}>{data => <AssignmentForm initial={data.assignment} courses={list} />}</Load> : <AssignmentForm initial={blank} courses={list} />}</Load></div>
}
function AssignmentForm({ initial, courses }: { initial: Saved; courses: TeacherCourse[] }) {
  const router = useRouter()
  const { toast } = useFeedback()
  const [draft, setDraft] = useState(initial)
  const [due, setDue] = useState(() => toLocalInput(initial.dueAt))
  const set = (values: Partial<Saved>) => setDraft({ ...draft, ...values })
  const save = useAction(async (status: string) => {
    if (!draft.courseId) throw new Error('Choose a course.')
    const { courseId, title, description, instructions, totalMarks, submissionType, allowLate, allowResubmit, attachmentFileId } = draft
    // An untouched deadline is sent back exactly as stored, because the input drops its seconds.
    const dueAt = due === toLocalInput(initial.dueAt) ? initial.dueAt : fromLocalInput(due)
    await api(initial.id ? `teacher/assignments/${initial.id}` : 'teacher/assignments', { method: initial.id ? 'PUT' : 'POST', body: { courseId, title, description, instructions, totalMarks, submissionType, allowLate, allowResubmit, attachmentFileId, dueAt, status } })
    toast(status === 'draft' ? 'Draft saved.' : initial.status === 'published' ? 'Assignment updated.' : 'Assignment published. Students have been notified.')
    router.push('/teacher/assignments')
  })
  const published = initial.status === 'published'
  return <form className="card stack" noValidate onSubmit={event => { event.preventDefault(); void save.run('published') }}><SelectField label="Course" placeholder="Choose a course" options={courses.map(course => ({ value: course.id, label: classLabel(course.title, course.studentGroup) }))} value={draft.courseId} onChange={event => set({ courseId: event.target.value })} error={save.fields.courseId} /><TextField label="Title" maxLength={150} value={draft.title} onChange={event => set({ title: event.target.value })} error={save.fields.title} /><TextArea label="Summary" optional rows={2} maxLength={2000} value={draft.description} onChange={event => set({ description: event.target.value })} /><TextArea label="Instructions" rows={8} maxLength={20000} hint="Explain the task and how it will be marked." value={draft.instructions} onChange={event => set({ instructions: event.target.value })} /><FileUpload label="Attachment" purpose="course" accept={documentTypes} hint="Optional worksheet or reference, up to 10 MB" value={draft.attachmentFileId ? { id: draft.attachmentFileId, name: draft.attachmentName ?? 'Attachment' } : null} onChange={file => set({ attachmentFileId: file?.id ?? null, attachmentName: file?.name ?? null })} />
    <div className="grid-3" style={{ gap: 16 }}><TextField label="Total marks" type="number" min={1} max={1000} value={Number.isNaN(draft.totalMarks) ? '' : draft.totalMarks} onChange={event => set({ totalMarks: event.target.valueAsNumber })} error={save.fields.totalMarks} /><TextField label="Deadline" optional type="datetime-local" value={due} onChange={event => setDue(event.target.value)} error={save.fields.dueAt} hint="In your local time" /><SelectField label="Students submit" options={[{ value: 'both', label: 'Text or a file' }, { value: 'text', label: 'Text' }, { value: 'file', label: 'A file' }]} value={draft.submissionType} onChange={event => set({ submissionType: event.target.value })} /></div>
    <Checkbox label="Accept late work" hint="Late submissions are clearly marked." checked={draft.allowLate} onChange={event => set({ allowLate: event.target.checked })} /><Checkbox label="Allow resubmission" hint="Students can replace their work until you grade it." checked={draft.allowResubmit} onChange={event => set({ allowResubmit: event.target.checked })} />{save.error && <Alert tone="error">{save.error}</Alert>}<div className="row"><Button type="submit" busy={save.busy}>{published ? 'Save changes' : 'Publish assignment'}</Button><Button variant="secondary" disabled={save.busy} onClick={() => void save.run('draft')}>{published ? 'Move to drafts' : 'Save draft'}</Button></div></form>
}
