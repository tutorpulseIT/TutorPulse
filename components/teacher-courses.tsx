'use client'

import Link from 'next/link'
import { BookOpen, Plus } from 'lucide-react'
import { className, type TeacherCourse } from '../lib/models'
import { classesOf, classOption } from './class-filter'
import { api, formatDate, formatPrice, plural, useApi, useQuery } from '../lib/client'
import { Cover } from './course'
import { Alert, Badge, Button, ButtonLink, Empty, Load, PageHead, SearchField, SelectField, Status, Tabs, useFeedback } from './ui'

const unfinished = ['draft', 'changes_requested', 'rejected']
export function useCourseActions(onDone: () => void) {
  const { confirm, toast } = useFeedback()
  const change = (id: string, action: string, message: string) => async () => { await api(`teacher/courses/${id}/status`, { method: 'POST', body: { action } }); toast(message); onDone() }
  return {
    archive: (course: { id: string; title: string }) => confirm({ title: `Archive ${course.title}?`, text: 'It leaves the catalog and new students cannot join. Enrolled students keep their access and records.', confirm: 'Archive', danger: true, action: change(course.id, 'archive', 'Course archived.') }),
    restore: (course: { id: string; title: string }) => confirm({ title: `Restore ${course.title}?`, text: 'It returns to your drafts so you can edit and publish it again.', confirm: 'Restore', action: change(course.id, 'restore', 'Course restored as a draft.') }),
    unpublish: (course: { id: string; title: string; status: string }) => confirm({ title: course.status === 'pending' ? 'Withdraw from review?' : `Unpublish ${course.title}?`, text: course.status === 'pending' ? 'You can edit it and submit again when you are ready.' : 'It leaves the catalog. Enrolled students keep their access.', confirm: course.status === 'pending' ? 'Withdraw' : 'Unpublish', action: change(course.id, 'unpublish', 'Course moved to drafts.') }),
    remove: (course: { id: string; title: string }) => confirm({ title: `Delete ${course.title}?`, text: 'This permanently deletes the course with its lessons, assignments and quizzes.', confirm: 'Delete course', danger: true, action: async () => { await api(`teacher/courses/${course.id}`, { method: 'DELETE' }); toast('Course deleted.'); onDone() } }),
  }
}
export function TeacherCourses({ drafts }: { drafts?: boolean }) {
  const query = useQuery()
  const courses = useApi<{ courses: TeacherCourse[] }>('teacher/courses')
  const actions = useCourseActions(courses.reload)
  const tab = query.get('status') || 'all'
  const search = query.get('q').toLowerCase()
  const group = query.get('class')
  const subject = query.get('subject')
  const matches = (course: TeacherCourse, value: string) => drafts ? unfinished.includes(course.status) : value === 'all' ? course.status !== 'archived' : value === 'draft' ? unfinished.includes(course.status) : course.status === value
  return <div className="stack"><PageHead title={drafts ? 'Course drafts' : 'My courses'} text={drafts ? 'Courses you have not published yet.' : 'Create, publish and manage your courses.'}><ButtonLink href="/teacher/courses/new"><Plus size={16} aria-hidden />Create course</ButtonLink></PageHead>
    <Load from={courses}>{data => {
      const listed = data.courses.filter(course => matches(course, tab))
      const items = listed.filter(course => course.title.toLowerCase().includes(search) && (!group || course.studentGroup === group) && (!subject || course.category === subject))
      const subjects = [...new Set(data.courses.flatMap(course => course.category ? [course.category] : []))].sort()
      return <>{!drafts && <Tabs label="Course status" value={tab} onChange={value => query.set({ status: value === 'all' ? null : value })} tabs={[['all', 'All'], ['approved', 'Published'], ['pending', 'In review'], ['draft', 'Drafts'], ['archived', 'Archived']].map(([value, label]) => ({ value, label, count: data.courses.filter(course => matches(course, value)).length }))} />}
        <div className="chips" role="group" aria-label="Class">{['', ...classesOf(data.courses)].map(value => <button key={value} type="button" className="chip" aria-pressed={group === value} onClick={() => query.set({ class: value || null })}>{value ? classOption(value).label : 'Every class'} ({listed.filter(course => !value || course.studentGroup === value).length})</button>)}</div>
        <div className="filters"><SearchField label="Search courses" value={query.get('q')} onChange={value => query.set({ q: value })} /><SelectField label="Subject" placeholder="Every subject" options={subjects.map(value => ({ value, label: value }))} value={subject} onChange={event => query.set({ subject: event.target.value })} /></div>
        {items.length ? classesOf(items).map(section => <section key={section} className="stack-md"><h2>{classOption(section).label}</h2><div className="course-grid">{items.filter(course => course.studentGroup === section).map(course => <article key={course.id} className="course-card"><Cover title={course.title} category={course.category} fileId={course.thumbnailFileId}><Status value={course.status} label={course.status === 'pending' ? 'In review' : undefined} /></Cover><div className="body"><div><Badge tone="primary" plain>{className(course.studentGroup)}{course.category ? ` · ${course.category}` : ''}</Badge></div><h3><Link href={`/teacher/courses/${course.id}`}>{course.title}</Link></h3><p className="desc">{course.description || 'No description yet.'}</p>{course.reviewNote && unfinished.includes(course.status) && <Alert tone="warning">{course.reviewNote}</Alert>}<div className="foot"><div className="meta"><span>{plural(course.lessonCount, 'lesson')}</span><span>{plural(course.enrollmentCount, 'student')}</span><span>{formatPrice(course.priceCents)}</span></div><span className="muted small">Updated {formatDate(course.updatedAt)}</span><div className="row-tight"><ButtonLink size="sm" variant="secondary" href={`/teacher/courses/${course.id}`}>{unfinished.includes(course.status) ? 'Edit' : 'Manage'}</ButtonLink>{unfinished.includes(course.status) && <ButtonLink size="sm" href={`/teacher/courses/${course.id}?step=review`}>Submit for review</ButtonLink>}{course.status === 'archived' ? <Button size="sm" variant="ghost" onClick={() => actions.restore(course)}>Restore</Button> : course.enrollmentCount || course.status === 'approved' ? <Button size="sm" variant="ghost" onClick={() => actions.archive(course)}>Archive</Button> : course.status !== 'pending' && <Button size="sm" variant="ghost" onClick={() => actions.remove(course)}>Delete</Button>}</div></div></div></article>)}</div></section>) : <div className="card"><Empty icon={<BookOpen size={20} />} title={search ? 'No courses match your search' : drafts ? 'No drafts' : tab === 'all' ? 'No courses yet' : 'Nothing here'} text={!search && (drafts || tab === 'all') ? 'Start a course and come back to it whenever you like.' : undefined}>{!search && (drafts || tab === 'all') && <ButtonLink href="/teacher/courses/new">Create course</ButtonLink>}</Empty></div>}</>
    }}</Load></div>
}
