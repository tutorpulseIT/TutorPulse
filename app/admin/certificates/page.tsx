'use client'

import { useState } from 'react'
import { Award } from 'lucide-react'
import { certificateTitle, type CertificateData } from '../../../components/certificate'
import { useSession } from '../../../components/session'
import type { Page } from '../../../lib/types'
import { api, formatDate, useAction, useApi, useQuery } from '../../../lib/client'
import { studentGroups } from '../../../lib/models'
import { Alert, Badge, Button, ButtonLink, Empty, Load, Modal, PageHead, Pagination, SearchField, SelectField, Table, Tabs, TextArea, useFeedback } from '../../../components/ui'

type Row = { id: string; code: string; status: 'pending' | 'approved' | 'rejected'; kind: CertificateData['kind']; level: string | null; programLevel: string | null; studentName: string; courseTitle: string; completedAt: string; reviewNote: string; studentGroup: string; instructor: string | null; lessonsDone: number | null; lessonsTotal: number | null; quizPercent: number | null; assignmentPercent: number | null }

const evidence = (item: Row) => item.kind === 'program' ? 'Every course in the program completed' : [`${item.lessonsDone} of ${item.lessonsTotal} lessons`, item.quizPercent !== null && `quizzes ${item.quizPercent}%`, item.assignmentPercent !== null && `assignments ${item.assignmentPercent}%`].filter(Boolean).join(' · ')

export default function CertificatesAdminPage() {
  const query = useQuery()
  const { toast } = useFeedback()
  const { refresh } = useSession()
  const [rejecting, setRejecting] = useState<Row | null>(null)
  const status = query.get('status') || 'pending'
  const data = useApi<Page<Row>>(`admin/certificates?${new URLSearchParams({ status: status === 'all' ? '' : status, class: query.get('class'), q: query.get('q'), page: query.get('page') || '1' })}`)
  const done = (message: string) => { toast(message); setRejecting(null); data.reload(); void refresh() }
  const approve = useAction(async (item: Row) => { await api(`admin/certificates/${item.id}/review`, { method: 'POST', body: { decision: 'approve', note: '' } }); done(`Certificate issued to ${item.studentName}.`) })
  return <div className="stack"><PageHead title="Certificates" text="Check that each course was completed, then approve the certificate. Students can download it only after you approve." />
    <Tabs label="Certificate state" value={status} onChange={value => query.set({ status: value === 'pending' ? null : value, page: null })} tabs={[{ value: 'pending', label: 'To approve' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Not approved' }, { value: 'all', label: 'All' }]} />
    <div className="filters"><SearchField label="Search certificates" placeholder="Student or course" value={query.get('q')} onChange={value => query.set({ q: value, page: null })} /><SelectField label="Class" placeholder="All classes" options={studentGroups.map(value => ({ value, label: value }))} value={query.get('class')} onChange={event => query.set({ class: event.target.value, page: null })} /></div>
    {approve.error && <Alert tone="error">{approve.error}</Alert>}
    <Load from={data}>{result => <div className="card">{result.items.length ? <><Table caption="Certificates" head={['Student', 'Course or program', 'Completion', 'Status', '']}>{result.items.map(item => <tr key={item.id}>
      <td><b>{item.studentName}</b><div className="muted small">{item.studentGroup === 'All' ? 'Any class' : item.studentGroup}</div></td>
      <td>{item.courseTitle}<div className="muted small">{certificateTitle(item)}{item.instructor && ` · ${item.instructor}`}</div></td>
      <td>{evidence(item)}<div className="muted small">Completed {formatDate(item.completedAt)}</div></td>
      <td>{item.status === 'approved' ? <Badge tone="success">Approved</Badge> : item.status === 'rejected' ? <><Badge tone="error">Not approved</Badge><div className="muted small">{item.reviewNote}</div></> : <Badge tone="warning">To approve</Badge>}</td>
      <td><div className="row-tight">{item.status === 'approved' ? <ButtonLink size="sm" variant="secondary" href={`/verify/${item.code}`}>View<span className="sr-only"> certificate of {item.studentName}</span></ButtonLink> : <><Button size="sm" busy={approve.busy} onClick={() => void approve.run(item)}>Approve<span className="sr-only"> {item.courseTitle} for {item.studentName}</span></Button>{item.status === 'pending' && <Button size="sm" variant="secondary" onClick={() => setRejecting(item)}>Reject<span className="sr-only"> {item.courseTitle} for {item.studentName}</span></Button>}</>}</div></td></tr>)}</Table><Pagination {...result} onChange={page => query.set({ page: String(page) })} /></>
      : <Empty icon={<Award size={20} />} title={status === 'pending' ? 'Nothing to approve' : 'No certificates'} text="A request appears here as soon as a student completes a course or program." />}</div>}</Load>
    {rejecting && <Modal title="Do not approve" onClose={() => setRejecting(null)}><RejectForm item={rejecting} onDone={() => done('The student was told why.')} /></Modal>}</div>
}

function RejectForm({ item, onDone }: { item: Row; onDone: () => void }) {
  const [note, setNote] = useState('')
  const save = useAction(async () => { await api(`admin/certificates/${item.id}/review`, { method: 'POST', body: { decision: 'reject', note } }); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run() }}><p className="muted">{item.studentName} · {item.courseTitle}</p><TextArea label="Reason" rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} error={save.fields.note} />{save.error && !save.fields.note && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" variant="danger" busy={save.busy}>Do not approve</Button></div></form>
}
