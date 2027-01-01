'use client'

import { classLabel } from '../../../lib/models'
import { ClassSelect, useClassFilter } from '../../../components/class-filter'
import Link from 'next/link'
import { ClipboardList, Plus } from 'lucide-react'
import { api, formatDateTime, useApi, useQuery } from '../../../lib/client'
import { Button, ButtonLink, Empty, Load, PageHead, SearchField, Status, Table, Tabs, useFeedback } from '../../../components/ui'

type Row = { id: string; title: string; status: string; courseId: string; courseTitle: string; dueAt: string | null; totalMarks: number; submissions: number; pending: number }
export default function TeacherAssignments() {
  const query = useQuery()
  const filter = useClassFilter()
  const { confirm, toast } = useFeedback()
  const assignments = useApi<{ assignments: Row[] }>('teacher/assignments')
  const tab = query.get('status') || 'all'
  const search = query.get('q').toLowerCase()
  return <div className="stack"><PageHead title="Assignments" text="Set work, collect submissions and give feedback."><ButtonLink href="/teacher/assignments/new"><Plus size={16} aria-hidden />New assignment</ButtonLink></PageHead><Load from={assignments}>{data => {
    const items = data.assignments.filter(item => (!filter.group || filter.groupOf(item.courseId) === filter.group) && (tab === 'all' || item.status === tab) && `${item.title} ${classLabel(item.courseTitle, filter.groupOf(item.courseId) ?? 'All')}`.toLowerCase().includes(search))
    return <><Tabs label="Assignment status" value={tab} onChange={value => query.set({ status: value === 'all' ? null : value })} tabs={[{ value: 'all', label: 'All' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Drafts' }]} /><div className="filters"><SearchField label="Search assignments" value={query.get('q')} onChange={value => query.set({ q: value })} /><ClassSelect filter={filter} /></div>
      <div className="card">{items.length ? <Table caption="Assignments" head={['Assignment', 'Status', 'Due', 'Submissions', 'Actions']}>{items.map(item => <tr key={item.id}><td><Link className="strong" href={`/teacher/assignments/${item.id}`}>{item.title}</Link><div className="muted small">{classLabel(item.courseTitle, filter.groupOf(item.courseId) ?? 'All')} · {item.totalMarks} marks</div></td><td><Status value={item.status} /></td><td className="nowrap">{formatDateTime(item.dueAt)}</td><td><Link href={`/teacher/submissions?assignment=${item.id}`}>{item.submissions} received</Link>{item.pending > 0 && <div className="small strong">{item.pending} to grade</div>}</td><td><div className="row-tight"><ButtonLink size="sm" variant="secondary" href={`/teacher/assignments/${item.id}`}>Edit</ButtonLink>{!item.submissions && <Button size="sm" variant="ghost" className="danger" aria-label={`Delete ${item.title}`} onClick={() => confirm({ title: `Delete ${item.title}?`, text: 'This assignment has no submissions and will be permanently deleted.', confirm: 'Delete', danger: true, action: async () => { await api(`teacher/assignments/${item.id}`, { method: 'DELETE' }); toast('Assignment deleted.'); assignments.reload() } })}>Delete</Button>}</div></td></tr>)}</Table> : <Empty icon={<ClipboardList size={20} />} title={search || tab !== 'all' ? 'No assignments match' : 'No assignments yet'} text={search || tab !== 'all' ? undefined : 'Create an assignment for one of your courses.'} />}</div></>
  }}</Load></div>
}
