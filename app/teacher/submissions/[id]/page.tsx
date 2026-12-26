'use client'

import Link from 'next/link'
import { use } from 'react'
import { Download } from 'lucide-react'
import { api, fileUrl, formatDateTime, useAction, useApi } from '../../../../lib/client'
import { Alert, Badge, Button, Card, Load, PageHead, Status, TextArea, TextField, useFeedback } from '../../../../components/ui'

type Submission = { id: string; status: string; isLate: boolean; submittedAt: string; gradedAt: string | null; marks: number | null; feedback: string; body: string; attempt: number; fileId: string | null; fileName: string | null; title: string; instructions: string; totalMarks: number; dueAt: string | null; courseTitle: string; studentId: string; studentName: string; studentEmail: string }
export default function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const data = useApi<{ submission: Submission }>(`teacher/submissions/${id}`)
  return <Load from={data}>{({ submission: item }) => <div className="stack"><PageHead crumbs={[{ label: 'Submissions', href: '/teacher/submissions' }]} title={item.title} text={item.courseTitle}><Status value={item.status} label={item.status === 'submitted' ? 'To grade' : undefined} />{item.isLate && <Badge tone="warning">Late</Badge>}</PageHead>
    <div className="grid-main"><div className="stack"><Card title="Student work" action={<span className="muted small">Version {item.attempt} · {formatDateTime(item.submittedAt)}</span>}><div className="stack-md"><div><Link className="strong" href={`/teacher/students/${item.studentId}`}>{item.studentName}</Link><div className="muted small">{item.studentEmail}</div></div>{item.body && <p className="prose">{item.body}</p>}{item.fileId && <div><a className="btn btn-secondary btn-sm" href={fileUrl(item.fileId, true)}><Download size={16} aria-hidden />{item.fileName}</a></div>}</div></Card><Card title="Instructions"><p className="prose">{item.instructions || 'No instructions were written.'}</p><p className="muted small" style={{ marginTop: 12 }}>Due: {formatDateTime(item.dueAt)}</p></Card></div><GradeForm key={`${item.attempt}-${item.gradedAt}`} item={item} onDone={data.reload} /></div></div>}</Load>
}
function GradeForm({ item, onDone }: { item: Submission; onDone: () => void }) {
  const { toast } = useFeedback()
  const save = useAction(async (form: HTMLFormElement, action: 'grade' | 'return') => {
    const values = new FormData(form)
    const marks = String(values.get('marks'))
    await api(`teacher/submissions/${item.id}/grade`, { method: 'PUT', body: { action, marks: action === 'return' || marks === '' ? null : Number(marks), feedback: values.get('feedback'), attempt: item.attempt } })
    toast(action === 'grade' ? 'Grade published. The student has been notified.' : 'Returned to the student for changes.'); onDone()
  })
  return <Card title={item.status === 'graded' ? 'Update grade' : 'Grade this work'}><form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run(event.currentTarget, 'grade') }}><TextField name="marks" label={`Marks out of ${item.totalMarks}`} type="number" min={0} max={item.totalMarks} step="0.5" defaultValue={item.marks ?? ''} error={save.fields.marks} /><TextArea name="feedback" label="Feedback" rows={7} maxLength={10000} hint="The student and their linked parents can read this." defaultValue={item.feedback} error={save.fields.feedback} />{save.error && <Alert tone="error">{save.error}</Alert>}<div className="row"><Button type="submit" busy={save.busy}>{item.status === 'graded' ? 'Update grade' : 'Publish grade'}</Button><Button variant="secondary" disabled={save.busy} onClick={event => void save.run(event.currentTarget.form!, 'return')}>Return for changes</Button></div></form></Card>
}
