'use client'

import Link from 'next/link'
import { BarChart3, BookOpen, ClipboardCheck, LifeBuoy, UserCheck, Users } from 'lucide-react'
import { formatDate, formatPercent, useApi, useQuery } from '../../../lib/client'
import { AuditList, RangeFilter, rangeQuery, SeriesChart, type AuditEntry, type Period, type Series } from '../../../components/admin'
import { Attention } from '../../../components/dashboard'
import { Badge, Bars, Card, Empty, Load, PageHead, Stat, Status } from '../../../components/ui'

type Data = { stats: { users: number; students: number; teachers: number; parents: number; active: number; courses: number; published: number; pending: number; enrollments: number; pendingEnrollments: number; openSupport: number; completionRate: number | null }; users: Series; enrollments: Series; recentUsers: Array<{ id: string; name: string; role: string; createdAt: string }>; recentCourses: Array<{ id: string; title: string; status: string; createdAt: string; instructor: string | null }>; activity: AuditEntry[]; period: Period }
export default function AdminDashboard() {
  const query = useQuery()
  const dashboard = useApi<Data>(`admin/dashboard?${rangeQuery(query)}`)
  return <div className="stack"><PageHead title="Platform overview" text="Live figures from your platform database." /><Load from={dashboard}>{({ stats, users, enrollments, recentUsers, recentCourses, activity, period }) => <>
    <div className="grid-4"><Stat label="Users" value={stats.users} note={`${stats.active} active in the last 7 days`} href="/admin/users" icon={<Users size={18} aria-hidden />} /><Stat label="Courses" value={stats.courses} note={`${stats.published} published`} href="/admin/courses" icon={<BookOpen size={18} aria-hidden />} /><Stat label="Enrollments" value={stats.enrollments} note={`${stats.pendingEnrollments} awaiting payment`} href="/admin/enrollments" icon={<UserCheck size={18} aria-hidden />} /><Stat label="Completion rate" value={formatPercent(stats.completionRate)} note="Of active and completed enrollments" href="/admin/analytics" icon={<BarChart3 size={18} aria-hidden />} /></div>
    <div className="grid-main even"><Attention done="Course reviews, payments and support requests will be listed here." items={[
      { icon: ClipboardCheck, label: 'Courses to review', text: 'Teachers are waiting for a decision', count: stats.pending, href: '/admin/approvals' },
      { icon: UserCheck, label: 'Payments to confirm', text: 'Students cannot start until you confirm', count: stats.pendingEnrollments, href: '/admin/enrollments?status=pending' },
      { icon: LifeBuoy, label: 'Support requests', text: 'Open messages from the contact page', count: stats.openSupport, href: '/admin/support' },
    ]} /><Card title="People" action={<Link href="/admin/users">View all</Link>}><Bars data={[{ label: 'Students', value: stats.students }, { label: 'Teachers', value: stats.teachers }, { label: 'Parents', value: stats.parents }]} /></Card></div>
    <div className="filters"><RangeFilter period={period} /></div><div className="grid-2"><Card title="New users"><SeriesChart name="New users" data={users} bucket={period.bucket} /></Card><Card title="New enrollments"><SeriesChart name="New enrollments" data={enrollments} bucket={period.bucket} /></Card>
      <Card title="Newest users" action={<Link href="/admin/users">View all</Link>}><ul className="list">{recentUsers.map(user => <li key={user.id} className="list-item"><Link className="strong grow" href={`/admin/users/${user.id}`}>{user.name}</Link><Badge plain tone="primary">{user.role}</Badge><time className="muted small">{formatDate(user.createdAt)}</time></li>)}</ul></Card>
      <Card title="Newest courses" action={<Link href="/admin/courses">View all</Link>}>{recentCourses.length ? <ul className="list">{recentCourses.map(course => <li key={course.id} className="list-item"><div className="grow"><Link className="strong" href={`/admin/courses/${course.id}`}>{course.title}</Link><div className="muted small">{course.instructor ?? 'No teacher'}</div></div><Status value={course.status} label={course.status === 'pending' ? 'In review' : undefined} /></li>)}</ul> : <Empty compact title="No courses yet" />}</Card></div>
    <Card title="Recent administrative activity" action={<Link href="/admin/audit-logs">Audit logs</Link>}>{activity.length ? <AuditList items={activity} /> : <Empty compact title="Nothing recorded yet" text="Approvals, account changes and settings updates are logged here." />}</Card></>}</Load></div>
}
