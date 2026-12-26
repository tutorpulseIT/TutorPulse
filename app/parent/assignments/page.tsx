'use client'

import type { Assignment } from '../../../lib/models'
import { formatDateTime, useApi, useQuery } from '../../../lib/client'
import { ChildPage } from '../../../components/children'
import { AssignmentStatus } from '../../../components/academic'
import { Empty, Load, Table, Tabs } from '../../../components/ui'

export default function ParentAssignments() { return <ChildPage title="Assignments" text="Deadlines, submissions, grades and teacher feedback.">{child => <AssignmentRecord id={child.id} />}</ChildPage> }
function AssignmentRecord({ id }: { id: string }) {
  const query = useQuery()
  const tab = query.get('tab') || 'all'
  const assignments = useApi<{ assignments: Assignment[] }>(`parent/children/${id}/assignments`)
  return <Load from={assignments}>{data => {
    const items = data.assignments.filter(item => tab === 'all' || item.state === tab)
    return <><Tabs label="Assignment status" value={tab} onChange={value => query.set({ tab: value === 'all' ? null : value })} tabs={[['all', 'All'], ['pending', 'Upcoming'], ['submitted', 'Submitted'], ['graded', 'Graded'], ['overdue', 'Overdue']].map(([value, label]) => ({ value, label, count: data.assignments.filter(item => value === 'all' || item.state === value).length }))} /><div className="card">{items.length ? <Table caption="Assignments" head={['Assignment', 'Due', 'Status', 'Marks', 'Teacher feedback']}>{items.map(item => <tr key={item.id}><td><div className="strong">{item.title}</div><span className="muted small">{item.courseTitle}</span></td><td className="nowrap">{formatDateTime(item.dueAt)}</td><td><AssignmentStatus item={item} />{item.submittedAt && <div className="muted small">Handed in {formatDateTime(item.submittedAt)}</div>}</td><td className="num">{item.marks === null ? '—' : `${item.marks}/${item.totalMarks}`}</td><td style={{ minWidth: 200 }}>{item.feedback || <span className="muted">—</span>}</td></tr>)}</Table> : <Empty title="No assignments here" />}</div></>
  }}</Load>
}
