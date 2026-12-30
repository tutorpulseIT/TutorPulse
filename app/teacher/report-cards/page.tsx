'use client'

import { FileText } from 'lucide-react'
import { useApi, useQuery } from '../../../lib/client'
import type { TeacherCourse } from '../../../lib/models'
import type { Page } from '../../../lib/types'
import { ButtonLink, Empty, Load, PageHead, Pagination, SearchField, SelectField, Table } from '../../../components/ui'

type Row = { id: string; name: string; courseId: string; courseTitle: string }
export default function TeacherReportCards() {
  const query = useQuery()
  const courses = useApi<{ courses: TeacherCourse[] }>('teacher/courses')
  const students = useApi<Page<Row>>(`teacher/students?${new URLSearchParams({ q: query.get('q'), course: query.get('course'), page: query.get('page') || '1' })}`)
  return <div className="stack"><PageHead title="Report cards" text="Choose a student to write their scorecard and remarks." /><div className="filters"><SearchField label="Search students" placeholder="Name or email" value={query.get('q')} onChange={value => query.set({ q: value, page: null })} /><SelectField label="Course" placeholder="All courses" options={(courses.data?.courses ?? []).map(course => ({ value: course.id, label: course.title }))} value={query.get('course')} onChange={event => query.set({ course: event.target.value, page: null })} /></div>
    <Load from={students}>{data => <div className="card">{data.items.length ? <><Table caption="Students" head={['Student', 'Course', '']}>{data.items.map(item => <tr key={`${item.id}-${item.courseId}`}><td className="strong">{item.name}</td><td>{item.courseTitle}</td><td><ButtonLink size="sm" variant="secondary" href={`/teacher/students/${item.id}?course=${item.courseId}#report-card`}>Report card<span className="sr-only"> for {item.name} in {item.courseTitle}</span></ButtonLink></td></tr>)}</Table><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <Empty icon={<FileText size={20} />} title="No students yet" text="Students appear here when they join one of your published courses." />}</div>}</Load></div>
}
