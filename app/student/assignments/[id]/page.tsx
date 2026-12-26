'use client'

import { use, useState } from 'react'
import { Download } from 'lucide-react'
import type { Assignment } from '../../../../lib/models'
import { api, fileUrl, formatDateTime, useAction, useApi } from '../../../../lib/client'
import { AssignmentStatus } from '../../../../components/academic'
import { Alert, Button, Card, documentTypes, FileUpload, Load, PageHead, TextArea, useFeedback, type Uploaded } from '../../../../components/ui'

type Data = { assignment: Assignment & { instructions: string; allowResubmit: boolean; attachmentId: string | null; attachmentName: string | null }; submission: { body: string; attempt: number; status: string; fileId: string | null; fileName: string | null } | null }
export default function AssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const assignment = useApi<Data>(`student/assignments/${id}`)
  return <Load from={assignment}>{({ assignment: item, submission }) => {
    const open = submission?.status !== 'graded' && !(submission?.status === 'submitted' && !item.allowResubmit) && !(item.state === 'overdue' && !item.allowLate && !item.needsRevision)
    return <div className="stack"><PageHead crumbs={[{ label: 'Assignments', href: '/student/assignments' }]} title={item.title} text={`${item.courseTitle}${item.teacher ? ` · ${item.teacher}` : ''}`}><AssignmentStatus item={item} /></PageHead>
      <div className="grid-main"><div className="stack"><Card title="Instructions"><div className="stack-md">{item.description && <p className="prose">{item.description}</p>}<p className="prose">{item.instructions || 'No further instructions were given.'}</p>{item.attachmentId && <div><a className="btn btn-secondary btn-sm" href={fileUrl(item.attachmentId, true)}><Download size={16} aria-hidden />{item.attachmentName}</a></div>}</div></Card>
        {(item.state === 'graded' || item.needsRevision) && <Card title={item.needsRevision ? 'Your teacher asked for changes' : 'Feedback'}><div className="stack-sm">{item.marks !== null && <strong style={{ fontSize: 26, fontFamily: 'var(--heading)' }}>{item.marks} / {item.totalMarks}</strong>}<p className="prose">{item.feedback || 'No written feedback was given.'}</p><span className="muted small">Reviewed {formatDateTime(item.gradedAt, '')}</span></div></Card>}
        {submission && <Card title="Your submission"><div className="stack-md"><span className="muted small">Submitted {formatDateTime(item.submittedAt, '')} · Version {submission.attempt}</span>{submission.body && <p className="prose">{submission.body}</p>}{submission.fileId && <div><a className="btn btn-secondary btn-sm" href={fileUrl(submission.fileId, true)}><Download size={16} aria-hidden />{submission.fileName}</a></div>}</div></Card>}
        {open ? <SubmissionForm key={submission?.attempt ?? 0} id={id} item={item} submission={submission} onDone={assignment.reload} /> : submission?.status === 'submitted' ? <Alert>Your work is with your teacher. This assignment accepts one submission.</Alert> : item.state === 'overdue' && <Alert tone="error">The deadline has passed and late work is not accepted.</Alert>}</div>
        <Card title="Details"><dl className="stack-md">{[['Due', formatDateTime(item.dueAt)], ['Total marks', String(item.totalMarks)], ['Submit as', { text: 'Written answer', file: 'File upload', both: 'Written answer or file' }[item.submissionType]!], ['Late work', item.allowLate ? 'Accepted, and marked late' : 'Not accepted'], ['Resubmission', item.allowResubmit ? 'Allowed until graded' : 'Not allowed']].map(([label, value]) => <div key={label}><dt className="muted small">{label}</dt><dd className="strong">{value}</dd></div>)}</dl></Card></div></div>
  }}</Load>
}

function SubmissionForm({ id, item, submission, onDone }: { id: string; item: Data['assignment']; submission: Data['submission']; onDone: () => void }) {
  const { toast, confirm } = useFeedback()
  const [body, setBody] = useState(submission?.body ?? '')
  const [file, setFile] = useState<Uploaded | null>(submission?.fileId ? { id: submission.fileId, name: submission.fileName ?? 'File' } : null)
  const check = useAction(async () => {
    if (item.submissionType === 'text' && !body.trim()) throw new Error('Write your answer before submitting.')
    if (item.submissionType === 'file' && !file) throw new Error('Upload a file before submitting.')
    if (!body.trim() && !file) throw new Error('Write an answer or upload a file before submitting.')
    confirm({ title: submission ? 'Submit a new version?' : 'Submit this assignment?', text: item.allowResubmit ? 'You can replace it until your teacher grades it.' : 'You cannot change it after submitting.', confirm: 'Submit', action: async () => { const { late } = await api<{ late: boolean }>(`student/assignments/${id}/submission`, { method: 'POST', body: { body, fileId: file?.id ?? null } }); toast(late ? 'Submitted late. Your teacher has been notified.' : 'Submitted. Your teacher has been notified.'); onDone() } })
  })
  return <Card title={submission ? 'Submit again' : 'Submit your work'}><form className="stack-md" onSubmit={event => { event.preventDefault(); void check.run() }}>{item.state === 'overdue' && <Alert tone="warning">The deadline has passed. Your work will be marked as late.</Alert>}{item.submissionType !== 'file' && <TextArea label="Your answer" rows={9} maxLength={50000} value={body} onChange={event => setBody(event.target.value)} />}{item.submissionType !== 'text' && <FileUpload label="File" purpose="submission" accept={documentTypes} hint="PDF, Word, PowerPoint, Excel, text or image, up to 10 MB" value={file} onChange={setFile} />}{check.error && <Alert tone="error">{check.error}</Alert>}<div><Button type="submit">Submit assignment</Button></div></form></Card>
}
