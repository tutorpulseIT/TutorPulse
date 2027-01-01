'use client'

import { className, classLabel } from '../../../lib/models'
import { ClassSelect, useClassFilter } from '../../../components/class-filter'
import Link from 'next/link'
import { Users } from 'lucide-react'
import type { Page } from '../../../lib/types'
import { formatDate, formatPercent, useApi, useQuery } from '../../../lib/client'
import { Avatar, Badge, ButtonLink, Empty, Load, PageHead, Pagination, Progress, SearchField, SelectField, Table } from '../../../components/ui'

type Row = { id: string; name: string; email: string; avatarFileId: string | null; courseId: string; courseTitle: string; studentGroup: string; enrolledAt: string; lastAccessedAt: string | null; progress: number; quizAverage: number | null }
export default function StudentsPage() {
  const query = useQuery()
  const filter = useClassFilter()
  const students = useApi<Page<Row>>(`teacher/students?${new URLSearchParams({ q: query.get('q'), course: query.get('course'), class: filter.group, page: query.get('page') || '1' })}`)
  return <div className="stack"><PageHead title="Students" text="Everyone enrolled in your courses." /><div className="filters"><SearchField label="Search students" placeholder="Name or email" value={query.get('q')} onChange={value => query.set({ q: value, page: null })} /><ClassSelect filter={filter} /><SelectField label="Course" placeholder="All courses" options={filter.inClass.map(course => ({ value: course.id, label: classLabel(course.title, course.studentGroup) }))} value={query.get('course')} onChange={event => query.set({ course: event.target.value, page: null })} /></div>
    <Load from={students}>{data => <div className="card">{data.items.length ? <><Table caption="Students" head={['Student', 'Course', 'Progress', 'Quiz average', 'Last active', '']}>{data.items.map(item => <tr key={`${item.id}-${item.courseId}`}><td><div className="row-tight"><Avatar name={item.name} fileId={item.avatarFileId} size={36} /><div><Link className="strong" href={`/teacher/students/${item.id}`}>{item.name}</Link><div className="muted small">{item.email}</div></div></div></td><td><div><Badge tone="primary" plain>{className(item.studentGroup)}</Badge></div>{item.courseTitle}<div className="muted small">Joined {formatDate(item.enrolledAt)}</div></td><td style={{ minWidth: 150 }}><Progress value={item.progress} label={`${item.name}'s progress`} /></td><td className="num">{formatPercent(item.quizAverage)}</td><td className="nowrap">{formatDate(item.lastAccessedAt, 'Not started')}</td><td><ButtonLink size="sm" variant="secondary" href={`/teacher/students/${item.id}`}>View</ButtonLink></td></tr>)}</Table><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <Empty icon={<Users size={20} />} title={query.get('q') || query.get('course') ? 'No students match' : 'No students yet'} text={query.get('q') || query.get('course') ? 'Try another search or course.' : 'Students appear here when they join one of your published courses.'} />}</div>}</Load></div>
}
