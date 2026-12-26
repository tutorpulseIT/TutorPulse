'use client'

import Link from 'next/link'
import type { CoursePerformance } from '../../../lib/models'
import { formatDay, formatPercent, useApi } from '../../../lib/client'
import { Bars, Card, Columns, Empty, Load, PageHead, Stat, Table } from '../../../components/ui'

type Data = { totals: { enrollments: number; completionRate: number | null; quizAverage: number | null; assignmentAverage: number | null; pendingGrading: number; activeStudents: number }; courses: CoursePerformance[]; trend: Array<{ week: string; count: number }>; activity: Array<{ day: string; students: number; minutes: number }> }
export default function TeacherAnalytics() {
  const analytics = useApi<Data>('teacher/analytics')
  return <div className="stack"><PageHead title="Analytics" text="How students are progressing across your courses." /><Load from={analytics}>{({ totals, courses, trend, activity }) => <>
    <div className="grid-3"><Stat label="Enrollments" value={totals.enrollments} href="/teacher/students" /><Stat label="Completion rate" value={formatPercent(totals.completionRate)} note="Of active and completed enrollments" /><Stat label="Students active this week" value={totals.activeStudents} /><Stat label="Quiz average" value={formatPercent(totals.quizAverage)} note="All submitted attempts" /><Stat label="Assignment average" value={formatPercent(totals.assignmentAverage)} note="Graded work" /><Stat label="Waiting for grading" value={totals.pendingGrading} href="/teacher/submissions?state=pending" /></div>
    <div className="grid-2"><Card title="New enrollments by week"><Columns name="New enrollments" data={trend.map(item => ({ label: formatDay(item.week), title: `Week of ${formatDay(item.week)}`, value: item.count }))} /></Card><Card title="Learning time by day"><Columns name="Learning time" unit=" min" data={activity.map(item => ({ label: formatDay(item.day), title: formatDay(item.day), value: item.minutes }))} /></Card><Card title="Students by course"><Bars empty="No courses yet" data={courses.map(course => ({ label: course.title, value: course.enrollments }))} /></Card><Card title="Completion by course"><Bars unit="%" max={100} empty="No courses yet" data={courses.map(course => ({ label: course.title, value: course.completionRate }))} /></Card></div>
    <Card title="Course details">{courses.length ? <Table caption="Course analytics" head={['Course', 'Students', 'Completion', 'Quiz average', 'Assignment average']}>{courses.map(course => <tr key={course.id}><td><Link className="strong" href={`/teacher/courses/${course.id}`}>{course.title}</Link></td><td className="num">{course.enrollments}</td><td className="num">{formatPercent(course.completionRate)}</td><td className="num">{formatPercent(course.quizAverage)}</td><td className="num">{formatPercent(course.assignmentAverage)}</td></tr>)}</Table> : <Empty compact title="No courses yet" />}</Card></>}</Load></div>
}
