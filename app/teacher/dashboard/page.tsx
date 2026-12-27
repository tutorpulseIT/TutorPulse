'use client'

import Link from 'next/link'
import { AlertCircle, BookOpen, ClipboardCheck, ClipboardList, FilePenLine, FileQuestion, Megaphone, MessageSquare, Plus, Users } from 'lucide-react'
import type { CoursePerformance } from '../../../lib/models'
import { formatDate, formatDateTime, formatDay, formatPercent, plural, useApi } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { Attention, QuickActions } from '../../../components/dashboard'
import { ButtonLink, Card, Columns, Empty, Load, PageHead, Stat, Status, Table } from '../../../components/ui'

type Data = {
  stats: { courses: number; published: number; drafts: number; inReview: number; needsChanges: number; students: number; pendingSubmissions: number }; courses: CoursePerformance[]; enrollments: Array<{ name: string; studentId: string; courseTitle: string; date: string }>
  deadlines: Array<{ kind: string; id: string; title: string; courseTitle: string; dueAt: string }>; activity: Array<{ day: string; students: number; minutes: number }>; trend: Array<{ week: string; count: number }>
}
export default function TeacherDashboard() {
  const { user } = useSession()
  const dashboard = useApi<Data>('teacher/dashboard')
  return <div className="stack"><PageHead title={`Welcome back, ${user!.name.split(' ')[0]}`} text="What is happening in your courses."><ButtonLink href="/teacher/courses/new"><Plus size={16} aria-hidden />Create course</ButtonLink></PageHead>
    <Load from={dashboard}>{({ stats, courses, enrollments, deadlines, activity, trend }) => <>
      <div className="grid-4"><Stat label="Courses" value={stats.courses} note={`${stats.published} published, ${stats.inReview} in review`} href="/teacher/courses" icon={<BookOpen size={18} aria-hidden />} /><Stat label="Drafts to finish" value={stats.drafts} href="/teacher/drafts" icon={<FilePenLine size={18} aria-hidden />} /><Stat label="Students" value={stats.students} href="/teacher/students" icon={<Users size={18} aria-hidden />} /><Stat label="Waiting for grading" value={stats.pendingSubmissions} href="/teacher/submissions?state=pending" icon={<ClipboardCheck size={18} aria-hidden />} /></div>
      <div className="grid-main even"><Attention done="New submissions and review decisions will be listed here." items={[
        { icon: ClipboardCheck, label: 'Submissions to grade', text: 'Students are waiting for feedback', count: stats.pendingSubmissions, href: '/teacher/submissions?state=pending' },
        { icon: AlertCircle, label: 'Courses to update', text: 'A reviewer left a note. Update and submit again', count: stats.needsChanges, href: '/teacher/courses?status=draft' },
        { icon: FilePenLine, label: 'Drafts to finish', text: 'Not visible to students yet', count: stats.drafts - stats.needsChanges, href: '/teacher/drafts' },
      ]} /><QuickActions items={[{ icon: ClipboardList, label: 'New assignment', href: '/teacher/assignments/new' }, { icon: FileQuestion, label: 'New quiz', href: '/teacher/quizzes/new' }, { icon: Megaphone, label: 'Post announcement', href: '/teacher/announcements?new=1' }, { icon: MessageSquare, label: 'Message a parent', href: '/teacher/messages' }]} /></div>
      <Card title="Course performance" action={<Link href="/teacher/analytics">Analytics</Link>}>{courses.length ? <Table caption="Course performance" head={['Course', 'Status', 'Students', 'Completion', 'Quiz average']}>{courses.map(course => <tr key={course.id}><td><Link className="strong" href={`/teacher/courses/${course.id}`}>{course.title}</Link></td><td><Status value={course.status} label={course.status === 'pending' ? 'In review' : undefined} /></td><td className="num">{course.enrollments}</td><td className="num">{formatPercent(course.completionRate)}</td><td className="num">{formatPercent(course.quizAverage)}</td></tr>)}</Table> : <Empty compact title="Create your first course" text="Add lessons, assignments and quizzes, then submit it for publishing."><ButtonLink href="/teacher/courses/new">Create course</ButtonLink></Empty>}</Card>
      <div className="grid-2"><Card title="New enrollments by week"><Columns name="New enrollments" data={trend.map(item => ({ label: formatDay(item.week), title: `Week of ${formatDay(item.week)}`, value: item.count }))} /></Card><Card title="Students learning each day"><Columns name="Active students" data={activity.map(item => ({ label: formatDay(item.day), title: formatDay(item.day), value: item.students }))} /></Card>
        <Card title="Recent enrollments">{enrollments.length ? <ul className="list">{enrollments.map((item, index) => <li key={index} className="list-item"><div className="grow"><Link className="strong" href={`/teacher/students/${item.studentId}`}>{item.name}</Link><div className="muted small">{item.courseTitle}</div></div><time className="muted small">{formatDate(item.date)}</time></li>)}</ul> : <Empty compact title="No enrollments yet" text="Students will be listed here when they join." />}</Card>
        <Card title="Upcoming deadlines">{deadlines.length ? <ul className="list">{deadlines.map(item => <li key={item.id} className="list-item"><div className="grow"><Link className="strong" href={`/teacher/${item.kind === 'quiz' ? 'quizzes' : 'assignments'}/${item.id}`}>{item.title}</Link><div className="muted small">{item.courseTitle}</div></div><time className="muted small">{formatDateTime(item.dueAt)}</time></li>)}</ul> : <Empty compact title="No upcoming deadlines" text={`You have ${plural(stats.pendingSubmissions, 'submission')} to grade.`} />}</Card></div></>}</Load></div>
}
