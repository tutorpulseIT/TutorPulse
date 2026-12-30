'use client'

import { use } from 'react'
import type { Assignment, Course, Quiz, Result } from '../../../../lib/models'
import { formatDateTime, formatMinutes, formatPercent, useApi } from '../../../../lib/client'
import { AssignmentStatus, ResultsTable, WeeklyActivity } from '../../../../components/academic'
import { ReportCardEditor } from '../../../../components/report-card-editor'
import { Avatar, Card, Empty, Load, PageHead, Progress, Table } from '../../../../components/ui'

type Data = { student: { id: string; name: string; email: string; avatarFileId: string | null; educationLevel: string | null }; courses: Course[]; assignments: Assignment[]; quizzes: Quiz[]; results: Result[]; daily: Array<{ day: string; minutes: number }> }
export default function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const data = useApi<Data>(`teacher/students/${use(params).id}`)
  return <Load from={data}>{({ student, courses, assignments, quizzes, results, daily }) => <div className="stack"><PageHead crumbs={[{ label: 'Students', href: '/teacher/students' }]} title={student.name} text={[student.email, student.educationLevel].filter(Boolean).join(' · ')}><Avatar name={student.name} fileId={student.avatarFileId} size={56} /></PageHead>
    <div className="grid-2"><Card title="Progress in your courses"><ul className="list">{courses.map(course => <li key={course.id} className="stack-sm"><div className="spread"><span className="strong">{course.title}</span><span className="muted small">{course.completedLessons} of {course.totalLessons} lessons · {formatMinutes(course.seconds / 60)}</span></div><Progress value={course.progress} label={course.title} /></li>)}</ul></Card><Card title="Learning time in your courses, last 14 days"><WeeklyActivity days={daily} /></Card></div>
    <Card title="Assignments">{assignments.length ? <Table caption="Assignments" head={['Assignment', 'Course', 'Due', 'Status', 'Marks']}>{assignments.map(item => <tr key={item.id}><td className="strong">{item.title}</td><td>{item.courseTitle}</td><td className="nowrap">{formatDateTime(item.dueAt)}</td><td><AssignmentStatus item={item} /></td><td className="num">{item.marks === null ? '—' : `${item.marks}/${item.totalMarks}`}</td></tr>)}</Table> : <Empty compact title="No assignments in these courses" />}</Card>
    <Card title="Quizzes">{quizzes.length ? <Table caption="Quizzes" head={['Quiz', 'Course', 'Attempts', 'Best score']}>{quizzes.map(item => <tr key={item.id}><td className="strong">{item.title}</td><td>{item.courseTitle}</td><td className="num">{item.attempts}</td><td className="num">{formatPercent(item.bestPercent)}</td></tr>)}</Table> : <Empty compact title="No quizzes in these courses" />}</Card>
    <ReportCardEditor studentId={student.id} />
    <section className="stack-md"><h2>All results</h2><ResultsTable results={results} /></section></div>}</Load>
}
