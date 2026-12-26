'use client'

import Link from 'next/link'
import { useState } from 'react'
import { BookOpen, ClipboardList, FileQuestion, Megaphone, PlayCircle, UserPlus } from 'lucide-react'
import type { Analytics, Announcement, Assignment, Overview, Result } from '../lib/models'
import { formatDate, formatDay, formatDateTime, formatMinutes, formatPercent, plural } from '../lib/client'
import { Badge, Bars, Card, Columns, Empty, SelectField, Stat, Status, Table } from './ui'

const activityIcons: Record<string, typeof BookOpen> = { lesson: PlayCircle, quiz: FileQuestion, assignment: ClipboardList, enrollment: UserPlus }
export function RecentActivity({ items }: { items: Overview['recent'] }) {
  if (!items.length) return <Empty compact title="No activity yet" text="Finished lessons, quizzes and submissions will be listed here." />
  return <ul className="list">{items.map((item, index) => { const Icon = activityIcons[item.kind] ?? BookOpen; return <li key={index} className="list-item"><span className="icon-tile"><Icon size={18} aria-hidden /></span><div className="grow"><div className="strong truncate">{item.title}</div><div className="muted small truncate">{item.detail}</div></div><time className="muted small nowrap">{formatDate(item.date)}</time></li> })}</ul>
}
export function AssignmentStatus({ item }: { item: Pick<Assignment, 'state' | 'needsRevision' | 'isLate'> }) {
  return <span className="row-tight">{item.needsRevision ? <Status value="returned" label="Revision needed" /> : <Status value={item.state} />}{item.isLate && <Badge tone="warning">Late</Badge>}</span>
}
export function WeeklyActivity({ days }: { days: Array<{ day: string; minutes: number }> }) {
  return <Columns name="Learning time" unit=" min" data={days.map(item => ({ label: formatDay(item.day, days.length > 7 ? { day: 'numeric', month: 'short' } : { weekday: 'short' }), title: formatDay(item.day, { weekday: 'long', day: 'numeric', month: 'short' }), value: item.minutes }))} />
}
export function AnalyticsView({ data }: { data: Analytics }) {
  return <><div className="grid-4"><Stat label="Lessons completed" value={`${data.lessons.done} of ${data.lessons.total}`} note={`${data.overall}% overall`} /><Stat label="Learning time" value={formatMinutes(data.minutes)} note="Across all courses" /><Stat label="Quiz average" value={formatPercent(data.average.quiz)} note="Best attempt for each quiz" /><Stat label="Assignment average" value={formatPercent(data.average.assignment)} note={data.streak ? `${data.streak}-day learning streak` : 'Graded work only'} /></div>
    <div className="grid-2"><Card title="Learning time, last 14 days"><WeeklyActivity days={data.daily} /></Card><Card title="Lessons completed each week"><Columns name="Completed lessons" data={data.weeks.map(week => ({ label: formatDay(week.week), title: `Week of ${formatDay(week.week)}`, value: week.lessons }))} /></Card>
      <Card title="Progress by course"><Bars max={100} unit="%" empty="No courses yet" data={data.byCourse.map(course => ({ label: course.title, value: course.progress, note: `· ${formatMinutes(course.minutes)}` }))} /></Card><Card title="Average score by course"><Bars max={100} unit="%" empty="No courses yet" data={data.byCourse.map(course => ({ label: course.title, value: course.average }))} /></Card></div>
    <Card title="Recent scores"><Columns name="Scores" unit="%" max={100} data={data.scores.map(score => ({ label: formatDate(score.date).replace(/,? \d{4}$/, ''), title: score.title, value: score.percent }))} /></Card></>
}
export function ResultsTable({ results, linkBase }: { results: Result[]; linkBase?: boolean }) {
  const [filters, setFilters] = useState({ course: '', status: '', from: '', to: '' })
  const courses = [...new Map(results.map(item => [item.courseId, item.courseTitle]))]
  const passed = (item: Result) => item.passed ?? item.percent >= 50
  const visible = results.filter(item => (!filters.course || item.courseId === filters.course) && (!filters.status || (filters.status === 'quiz' || filters.status === 'assignment' ? item.kind === filters.status : (filters.status === 'passed') === passed(item))) && (!filters.from || new Date(item.date) >= new Date(`${filters.from}T00:00`)) && (!filters.to || new Date(item.date) <= new Date(`${filters.to}T23:59:59`)))
  if (!results.length) return <div className="card"><Empty icon={<ClipboardList size={20} />} title="No results yet" text="Quiz scores appear as soon as a quiz is submitted. Assignment grades appear when the teacher has reviewed them." /></div>
  const change = (name: string) => (event: { target: { value: string } }) => setFilters({ ...filters, [name]: event.target.value })
  return <Card><div className="filters" style={{ marginBottom: 16 }}><SelectField label="Course" placeholder="All courses" options={courses.map(([value, label]) => ({ value, label }))} value={filters.course} onChange={change('course')} /><SelectField label="Show" placeholder="Everything" options={[{ value: 'quiz', label: 'Quizzes' }, { value: 'assignment', label: 'Assignments' }, { value: 'passed', label: 'Passed' }, { value: 'below', label: 'Below pass mark' }]} value={filters.status} onChange={change('status')} />
    {(['from', 'to'] as const).map(name => <div key={name} className="field"><label htmlFor={`result-${name}`}>{name === 'from' ? 'From' : 'To'}</label><input id={`result-${name}`} type="date" className="input" value={filters[name]} onChange={change(name)} /></div>)}</div>
    {visible.length ? <Table caption="Assessment results" head={['Assessment', 'Course', 'Date', 'Score', 'Result', 'Feedback']}>{visible.map(item => <tr key={`${item.kind}-${item.id}`}><td><div className="strong">{linkBase ? <Link href={item.kind === 'quiz' ? `/student/attempts/${item.id}` : `/student/assignments/${item.id}`}>{item.title}</Link> : item.title}</div><span className="muted small">{item.kind === 'quiz' ? 'Quiz' : 'Assignment'}</span></td><td>{item.courseTitle}</td><td className="nowrap">{formatDate(item.date)}</td><td className="num nowrap">{item.score}/{item.maxScore} ({item.percent}%)</td><td>{item.passed === null ? <Badge tone="success">Graded</Badge> : item.passed ? <Badge tone="success">Passed</Badge> : <Badge tone="error">Not passed</Badge>}</td><td style={{ minWidth: 200 }}>{item.feedback || <span className="muted">—</span>}</td></tr>)}</Table> : <Empty compact title="No results match these filters" />}</Card>
}
export function AnnouncementList({ items, empty }: { items: Announcement[]; empty: string }) {
  if (!items.length) return <div className="card"><Empty icon={<Megaphone size={20} />} title="No announcements" text={empty} /></div>
  return <div className="stack-md">{items.map(item => <article key={item.id} className="card stack-sm"><div className="spread"><h2 style={{ fontSize: 17 }}>{item.title}</h2><time className="muted small">{formatDateTime(item.createdAt)}</time></div><div><Badge plain tone={item.courseTitle ? 'primary' : 'neutral'}>{item.courseTitle ?? 'Everyone'}</Badge>{item.author && <span className="muted small"> from {item.author}</span>}</div><p className="prose">{item.body}</p></article>)}</div>
}
export const attemptsLeft = (attempts: number, max: number | null) => max === null ? 'Unlimited attempts' : `${plural(Math.max(0, max - attempts), 'attempt')} left`
