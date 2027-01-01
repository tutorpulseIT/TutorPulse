'use client'

import { classLabel } from '../../../lib/models'
import { ClassSelect, useClassFilter } from '../../../components/class-filter'
import Link from 'next/link'
import { ClipboardCheck } from 'lucide-react'
import type { Page } from '../../../lib/types'
import { formatDateTime, useApi, useQuery } from '../../../lib/client'
import { Badge, ButtonLink, Empty, Load, PageHead, Pagination, SearchField, SelectField, Status, Table, Tabs } from '../../../components/ui'

type Row = { id: string; status: string; isLate: boolean; submittedAt: string; marks: number | null; attempt: number; title: string; totalMarks: number; courseTitle: string; studentGroup: string; studentName: string }
export default function SubmissionsPage() {
  const query = useQuery()
  const filter = useClassFilter()
  const state = query.get('state')
  const assignments = useApi<{ assignments: Array<{ id: string; title: string; courseId: string; courseTitle: string }> }>('teacher/assignments')
  const submissions = useApi<Page<Row>>(`teacher/submissions?${new URLSearchParams({ state, assignment: query.get('assignment'), class: filter.group, q: query.get('q'), page: query.get('page') || '1' })}`)
  return <div className="stack"><PageHead title="Submissions" text="Review student work and return grades with feedback." /><Tabs label="Submission state" value={state || 'all'} onChange={value => query.set({ state: value === 'all' ? null : value, page: null })} tabs={[{ value: 'all', label: 'All' }, { value: 'pending', label: 'To grade' }, { value: 'late', label: 'Late' }, { value: 'graded', label: 'Graded' }, { value: 'returned', label: 'Returned' }]} />
    <div className="filters"><SearchField label="Search submissions" placeholder="Student or assignment" value={query.get('q')} onChange={value => query.set({ q: value, page: null })} /><ClassSelect filter={filter} /><SelectField label="Assignment" placeholder="All assignments" options={(assignments.data?.assignments ?? []).filter(item => !filter.group || filter.groupOf(item.courseId) === filter.group).map(item => ({ value: item.id, label: `${item.title} (${classLabel(item.courseTitle, filter.groupOf(item.courseId) ?? 'All')})` }))} value={query.get('assignment')} onChange={event => query.set({ assignment: event.target.value, page: null })} /></div>
    <Load from={submissions}>{data => <div className="card">{data.items.length ? <><Table caption="Submissions" head={['Student', 'Assignment', 'Submitted', 'Status', 'Marks', '']}>{data.items.map(item => <tr key={item.id}><td><Link className="strong" href={`/teacher/submissions/${item.id}`}>{item.studentName}</Link></td><td>{item.title}<div className="muted small">{classLabel(item.courseTitle, item.studentGroup)}</div></td><td className="nowrap">{formatDateTime(item.submittedAt)}{item.attempt > 1 && <div className="muted small">Version {item.attempt}</div>}</td><td><span className="row-tight"><Status value={item.status} label={item.status === 'submitted' ? 'To grade' : undefined} />{item.isLate && <Badge tone="warning">Late</Badge>}</span></td><td className="num">{item.marks === null ? '—' : `${item.marks}/${item.totalMarks}`}</td><td><ButtonLink size="sm" variant={item.status === 'submitted' ? 'primary' : 'secondary'} href={`/teacher/submissions/${item.id}`}>{item.status === 'submitted' ? 'Grade' : 'View'}</ButtonLink></td></tr>)}</Table><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <Empty icon={<ClipboardCheck size={20} />} title={state === 'pending' ? 'All caught up' : 'No submissions'} text="Student work appears here as soon as it is handed in." />}</div>}</Load></div>
}
