'use client'

import { ClipboardList } from 'lucide-react'
import type { Assignment } from '../../../lib/models'
import { formatDateTime, useApi, useQuery } from '../../../lib/client'
import { AssignmentStatus } from '../../../components/academic'
import { ButtonLink, Empty, Load, PageHead, Tabs } from '../../../components/ui'

const kinds: Record<string, string> = { text: 'Written answer', file: 'File upload', both: 'Written answer or file' }
export default function AssignmentsPage() {
  const query = useQuery()
  const tab = query.get('tab') || 'pending'
  const assignments = useApi<{ assignments: Assignment[] }>('student/assignments')
  return <div className="stack"><PageHead title="Assignments" text="Work set by your teachers, with deadlines and feedback." /><Load from={assignments}>{data => {
    const of = (state: string) => data.assignments.filter(item => item.state === state)
    const items = of(tab)
    return <><Tabs label="Assignment status" value={tab} onChange={value => query.set({ tab: value })} tabs={[['pending', 'Pending'], ['submitted', 'Submitted'], ['graded', 'Graded'], ['overdue', 'Overdue']].map(([value, label]) => ({ value, label, count: of(value).length }))} />
      {items.length ? <div className="stack-md">{items.map(item => <article key={item.id} className="card spread" style={{ alignItems: 'flex-start' }}><div className="stack-sm grow" style={{ minWidth: 240 }}><div className="row"><h2 style={{ fontSize: 17 }}>{item.title}</h2><AssignmentStatus item={item} /></div><span className="muted small">{item.courseTitle}{item.teacher && ` · ${item.teacher}`}</span>{item.description && <p>{item.description}</p>}<div className="meta"><span>Due: {formatDateTime(item.dueAt)}</span><span>{item.totalMarks} marks</span><span>{kinds[item.submissionType]}</span>{item.marks !== null && <span className="strong">Grade: {item.marks}/{item.totalMarks}</span>}</div></div><ButtonLink href={`/student/assignments/${item.id}`} variant={item.state === 'pending' || item.state === 'overdue' ? 'primary' : 'secondary'}>{item.state === 'pending' || item.state === 'overdue' ? 'Open' : 'View'}</ButtonLink></article>)}</div> : <div className="card"><Empty icon={<ClipboardList size={20} />} title={{ pending: 'Nothing to do right now', submitted: 'Nothing waiting for review', graded: 'No graded work yet', overdue: 'Nothing is overdue' }[tab] ?? 'Nothing here'} text={tab === 'pending' ? 'New assignments from your courses will appear here.' : undefined} /></div>}</>
  }}</Load></div>
}
