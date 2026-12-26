'use client'

import type { Overview } from '../../../lib/models'
import { formatDate, formatDateTime, formatMinutes, formatPercent, useApi } from '../../../lib/client'
import { ChildPage } from '../../../components/children'
import { AssignmentStatus, RecentActivity, WeeklyActivity } from '../../../components/academic'
import { Card, Empty, Load, Progress, Stat, Status, Table } from '../../../components/ui'

export default function OverviewPage() { return <ChildPage title="Academic overview" text="Courses, results and upcoming work in one place.">{child => <Record id={child.id} />}</ChildPage> }
function Record({ id }: { id: string }) {
  const overview = useApi<Overview>(`parent/children/${id}/overview`)
  return <Load from={overview}>{data => <><div className="grid-4"><Stat label="Courses" value={data.stats.enrolled} note={`${data.stats.completed} completed`} /><Stat label="Learning time" value={formatMinutes(data.stats.minutes)} /><Stat label="Quiz average" value={formatPercent(data.stats.averageQuiz)} /><Stat label="Assignment average" value={formatPercent(data.stats.averageAssignment)} /></div>
    <Card title="Courses">{data.courses.length ? <Table caption="Courses" head={['Course', 'Teacher', 'Status', 'Progress', 'Last opened']}>{data.courses.map(course => <tr key={course.id}><td className="strong">{course.title}</td><td>{course.instructor ?? '—'}</td><td><Status value={course.status} label={course.status === 'pending' ? 'Awaiting payment' : undefined} /></td><td style={{ minWidth: 160 }}><Progress value={course.progress} label={course.title} /></td><td className="nowrap">{formatDate(course.lastAccessedAt, 'Not started')}</td></tr>)}</Table> : <Empty compact title="No courses yet" text="Courses appear here when your child enrolls." />}</Card>
    <div className="grid-2"><Card title="Learning time, last 7 days"><WeeklyActivity days={data.weekly} /></Card><Card title="Due soon">{data.assignments.length ? <ul className="list">{data.assignments.map(item => <li key={item.id} className="list-item"><div className="grow"><div className="strong">{item.title}</div><div className="muted small">{item.courseTitle} · {formatDateTime(item.dueAt)}</div></div><AssignmentStatus item={item} /></li>)}</ul> : <Empty compact title="Nothing due" />}</Card>
      <Card title="Recent activity"><RecentActivity items={data.recent} /></Card><Card title="Achievements">{data.achievements.length ? <ul className="list">{data.achievements.map(item => <li key={item.code} className="spread"><div><div className="strong">{item.title}</div><span className="muted small">{item.requirement}</span></div><span className="muted small">{formatDate(item.earnedAt)}</span></li>)}</ul> : <Empty compact title="No achievements yet" />}</Card></div></>}</Load>
}
