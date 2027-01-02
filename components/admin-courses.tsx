'use client'
/* eslint-disable @next/next/no-img-element -- thumbnails come from the file API */

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { BookOpen, Eye } from 'lucide-react'
import type { Page } from '../lib/types'
import type { Builder, BuilderLesson, Check } from '../lib/models'
import { api, fileUrl, formatDate, formatDateTime, formatMinutes, formatPrice, plural, useAction, useApi, useQuery } from '../lib/client'
import { useSession } from './session'
import { AuditList, type AuditEntry } from './admin'
import { Curriculum } from './course'
import { LessonContent } from './lesson-content'
import { Alert, Button, ButtonLink, Card, Empty, Load, Modal, PageHead, Pagination, SearchField, SelectField, Status, Table, TextArea, TextField, useFeedback } from './ui'

type Row = { id: string; title: string; status: string; credits: number; priceCents: number; category: string | null; instructor: string | null; submittedAt: string | null; updatedAt: string; enrollmentCount: number; lessonCount: number }
const statuses = [['draft', 'Draft'], ['pending', 'In review'], ['changes_requested', 'Changes requested'], ['approved', 'Published'], ['rejected', 'Denied'], ['archived', 'Archived']].map(([value, label]) => ({ value, label }))
export function useAdminCourseActions(onDone: () => void, onDeleted = onDone) {
  const { confirm, toast } = useFeedback()
  const status = (course: { id: string; title: string }, action: string, title: string, text: string, label: string) => confirm({ title, text, confirm: label, danger: action !== 'restore', action: async () => { await api(`admin/courses/${course.id}/status`, { method: 'POST', body: { action } }); toast('Course updated.'); onDone() } })
  return {
    unpublish: (course: Row | { id: string; title: string }) => status(course, 'unpublish', `Unpublish ${course.title}?`, 'It leaves the catalog and returns to the teacher as a draft. Enrolled students keep access.', 'Unpublish'),
    archive: (course: Row | { id: string; title: string }) => status(course, 'archive', `Archive ${course.title}?`, 'New students cannot join. Enrolled students keep access and records.', 'Archive'),
    restore: (course: Row | { id: string; title: string }) => status(course, 'restore', `Restore ${course.title}?`, 'It returns to the teacher as a draft.', 'Restore'),
    remove: (course: Row | { id: string; title: string }) => confirm({ title: `Delete ${course.title}?`, text: 'This permanently deletes the course and its content.', confirm: 'Delete course', danger: true, action: async () => { await api(`admin/courses/${course.id}`, { method: 'DELETE' }); toast('Course deleted.'); onDeleted() } }),
  }
}
// Approve or deny a course without leaving the list.
export function CourseDecision({ course, onDone }: { course: { id: string; title: string; credits: number }; onDone: () => void }) {
  const { toast } = useFeedback()
  const { refresh } = useSession()
  const [denying, setDenying] = useState(false)
  const [approving, setApproving] = useState(false)
  const [credits, setCredits] = useState(course.credits)
  const send = async (body: { decision: string; note: string; credits?: number }, message: string) => { await api(`admin/courses/${course.id}/review`, { method: 'POST', body }); toast(message); onDone(); await refresh() }
  const approve = useAction(async () => { await send({ decision: 'approve', note: '', credits }, 'Course approved and published.'); setApproving(false) })
  const deny = useAction(async (form: HTMLFormElement) => { await send({ decision: 'reject', note: String(new FormData(form).get('note')) }, 'Course denied. The teacher has been told why.'); setDenying(false) })
  return <div className="row-tight"><ButtonLink size="sm" variant="secondary" href={`/admin/approvals/${course.id}`}>Review</ButtonLink><Button size="sm" onClick={() => setApproving(true)}>Approve<span className="sr-only"> {course.title}</span></Button><Button size="sm" variant="ghost" className="danger" onClick={() => setDenying(true)}>Deny<span className="sr-only"> {course.title}</span></Button>
    {approving && <Modal title={`Approve ${course.title}?`} onClose={() => setApproving(false)}><form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void approve.run() }}><p className="muted">It appears in the catalog straight away and students can enroll.</p><CreditsField value={credits} onChange={setCredits} error={approve.fields.credits} />{approve.error && !approve.fields.credits && <Alert tone="error">{approve.error}</Alert>}<div className="form-actions" style={{ justifyContent: 'flex-end' }}><Button variant="secondary" onClick={() => setApproving(false)}>Cancel</Button><Button type="submit" busy={approve.busy}>Approve</Button></div></form></Modal>}
    {denying && <Modal title={`Deny ${course.title}?`} onClose={() => setDenying(false)}><form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void deny.run(event.currentTarget) }}><TextArea name="note" label="Reason for the teacher" hint="The teacher sees this and can submit again after making changes." rows={4} maxLength={2000} error={deny.fields.note} />{deny.error && !deny.fields.note && <Alert tone="error">{deny.error}</Alert>}<div className="form-actions" style={{ justifyContent: 'flex-end' }}><Button variant="secondary" onClick={() => setDenying(false)}>Cancel</Button><Button type="submit" variant="danger" busy={deny.busy}>Deny course</Button></div></form></Modal>}</div>
}
function CreditsField({ value, onChange, error }: { value: number; onChange: (value: number) => void; error?: string }) {
  return <TextField label="Credits" type="number" min={1} max={60} step={1} hint="What a student earns for completing the course, from 1 to 60." value={value || ''} onChange={event => onChange(Number(event.target.value))} error={error} />
}
export function CourseDirectory({ approvals }: { approvals?: boolean }) {
  const query = useQuery()
  const categories = useApi<{ categories: Array<{ id: string; name: string }> }>('categories')
  const courses = useApi<Page<Row>>(`admin/courses?${new URLSearchParams({ q: query.get('q'), status: approvals ? 'pending' : query.get('status'), category: query.get('category'), page: query.get('page') || '1' })}`)
  const actions = useAdminCourseActions(courses.reload)
  return <div className="stack"><PageHead title={approvals ? 'Course approvals' : 'Courses'} text={approvals ? 'Review submitted courses, oldest first.' : 'Every course on the platform.'} /><div className="filters"><SearchField label="Search courses" placeholder="Course or teacher" value={query.get('q')} onChange={value => query.set({ q: value, page: null })} />{!approvals && <SelectField label="Status" placeholder="Any status" options={statuses} value={query.get('status')} onChange={event => query.set({ status: event.target.value, page: null })} />}<SelectField label="Category" placeholder="All categories" options={(categories.data?.categories ?? []).map(item => ({ value: item.id, label: item.name }))} value={query.get('category')} onChange={event => query.set({ category: event.target.value, page: null })} /></div>
    <Load from={courses}>{data => <div className="card">{data.items.length ? <><Table caption="Courses" head={approvals ? ['Course', 'Category', 'Lessons', 'Submitted', 'Decision'] : ['Course', 'Category', 'Status', 'Students', 'Updated', 'Actions']}>{data.items.map(course => <tr key={course.id}><td><Link className="strong" href={`/admin/${approvals ? 'approvals' : 'courses'}/${course.id}`}>{course.title}</Link><div className="muted small">{course.instructor ?? 'No teacher'} · {formatPrice(course.priceCents)} · {plural(course.credits, 'credit')}</div></td><td>{course.category ?? '—'}</td>{approvals ? <><td className="num">{course.lessonCount}</td><td className="nowrap">{formatDateTime(course.submittedAt, '—')}</td><td><CourseDecision course={course} onDone={courses.reload} /></td></> : <><td><Status value={course.status} label={course.status === 'pending' ? 'In review' : undefined} /></td><td className="num">{course.enrollmentCount}</td><td className="nowrap">{formatDate(course.updatedAt)}</td><td><div className="row-tight"><ButtonLink size="sm" variant="secondary" href={`/admin/${course.status === 'pending' ? 'approvals' : 'courses'}/${course.id}`}>{course.status === 'pending' ? 'Review' : 'View'}</ButtonLink>{course.status === 'archived' ? <Button size="sm" variant="ghost" onClick={() => actions.restore(course)}>Restore</Button> : <Button size="sm" variant="ghost" onClick={() => actions.archive(course)}>Archive</Button>}</div></td></>}</tr>)}</Table><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <Empty icon={<BookOpen size={20} />} title={query.get('q') || query.get('status') || query.get('category') ? 'No courses match' : approvals ? 'Nothing to review' : 'No courses yet'} text={approvals ? 'Courses appear here when teachers submit them.' : undefined} />}</div>}</Load></div>
}

type Data = Builder & { review: { note: string | null; reviewedAt: string | null; reviewer: string | null; teacherId: string | null; teacherName: string | null; teacherEmail: string | null; biography: string | null; qualifications: string | null }; history: AuditEntry[] }
export function CourseReview({ id, approvals }: { id: string; approvals?: boolean }) {
  const router = useRouter()
  const data = useApi<Data>(`admin/courses/${id}`)
  const actions = useAdminCourseActions(data.reload, () => router.replace('/admin/courses'))
  const [preview, setPreview] = useState<BuilderLesson | null>(null)
  return <Load from={data}>{({ course, modules, assignments, quizzes, issues, review, history }) => {
    const lessons = modules.flatMap(module => module.lessons)
    return <div className="stack"><PageHead crumbs={[approvals ? { label: 'Course approvals', href: '/admin/approvals' } : { label: 'Courses', href: '/admin/courses' }]} title={course.title} text={[course.category, plural(course.credits, 'credit'), course.studentGroup !== 'All' && course.studentGroup, course.difficulty, course.durationMinutes && formatMinutes(course.durationMinutes), formatPrice(course.priceCents)].filter(Boolean).join(' · ')}><Status value={course.status} label={course.status === 'pending' ? 'In review' : undefined} /></PageHead>
      <div className="grid-main"><div className="stack"><Card title="About this course"><div className="stack-md">{course.thumbnailFileId && <img src={fileUrl(course.thumbnailFileId)} alt="Course thumbnail" style={{ borderRadius: 10, maxHeight: 260, objectFit: 'cover' }} />}<p className="prose">{course.description || 'No description.'}</p>{course.objectives.length > 0 && <div><h3 style={{ fontSize: 15 }}>Learning objectives</h3><ul className="bullets">{course.objectives.map(item => <li key={item}>{item}</li>)}</ul></div>}{course.prerequisites && <div><h3 style={{ fontSize: 15 }}>Prerequisites</h3><p className="prose">{course.prerequisites}</p></div>}</div></Card>
        <section className="stack-md"><h2>Curriculum</h2>{modules.length ? <Curriculum modules={modules} lesson={item => <div className="lesson-link"><span className="grow">{item.title}</span><Button size="sm" variant="ghost" onClick={() => setPreview(lessons.find(lesson => lesson.id === item.id)!)}><Eye size={16} aria-hidden />Preview<span className="sr-only"> {item.title}</span></Button></div>} /> : <div className="card"><Empty compact title="No modules yet" /></div>}</section>
        <Card title="Assessments"><p className="muted">{plural(assignments.length, 'assignment')} and {plural(quizzes.length, 'quiz').replace('quizs', 'quizzes')}</p><ul className="list">{assignments.map(item => <li key={item.id} className="spread"><span>{item.title} <span className="muted small">Assignment, {plural(item.totalMarks, 'mark')}</span></span><Status value={item.status} /></li>)}{quizzes.map(item => <li key={item.id} className="spread"><span>{item.title} <span className="muted small">Quiz, {plural(item.questionCount, 'question')}</span></span><Status value={item.status} /></li>)}</ul></Card></div>
        <aside className="stack">{course.status === 'pending' ? <ReviewForm id={id} current={course.credits} issues={issues} onDone={data.reload} /> : <Card title="Manage"><div className="stack-md">{review.note && <Alert><b>Last review note:</b> {review.note}</Alert>}<div className="row">{course.status === 'approved' && <><ButtonLink size="sm" variant="secondary" href={`/courses/${course.id}`}>View public page</ButtonLink><Button size="sm" variant="secondary" onClick={() => actions.unpublish(course)}>Unpublish</Button></>}{course.status === 'archived' ? <Button size="sm" variant="secondary" onClick={() => actions.restore(course)}>Restore</Button> : <Button size="sm" variant="secondary" onClick={() => actions.archive(course)}>Archive</Button>}{!course.enrollmentCount && <Button size="sm" variant="ghost" className="danger" onClick={() => actions.remove(course)}>Delete</Button>}</div><p className="muted small">{plural(course.enrollmentCount, 'enrollment')}</p></div></Card>}
          {course.status !== 'pending' && <CreditsForm key={course.credits} id={id} current={course.credits} onDone={data.reload} />}
          <Card title="Teacher">{review.teacherId ? <div className="stack-sm"><Link className="strong" href={`/admin/users/${review.teacherId}`}>{review.teacherName}</Link><span className="muted small">{review.teacherEmail}</span>{review.qualifications && <p>{review.qualifications}</p>}{review.biography && <p className="prose small">{review.biography}</p>}</div> : <p className="muted">No teacher is assigned to this course.</p>}</Card><Card title="History">{history.length ? <AuditList items={history} /> : <Empty compact title="No reviews yet" />}</Card></aside></div>
      {preview && <Modal wide title={preview.title} onClose={() => setPreview(null)}><LessonContent lesson={preview} /></Modal>}</div>
  }}</Load>
}
function CreditsForm({ id, current, onDone }: { id: string; current: number; onDone: () => void }) {
  const { toast } = useFeedback()
  const [credits, setCredits] = useState(current)
  const save = useAction(async () => { await api(`admin/courses/${id}/credits`, { method: 'PUT', body: { credits } }); toast('Credits saved.'); onDone() })
  return <Card title="Course credits"><form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run() }}><CreditsField value={credits} onChange={setCredits} error={save.fields.credits} />{save.error && !save.fields.credits && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" size="sm" busy={save.busy} disabled={credits === current}>Save credits</Button></div></form></Card>
}
function ReviewForm({ id, current, issues, onDone }: { id: string; current: number; issues: Check[]; onDone: () => void }) {
  const [credits, setCredits] = useState(current)
  const { toast } = useFeedback()
  const { refresh } = useSession()
  const [note, setNote] = useState('')
  const decide = useAction(async (decision: 'approve' | 'request_changes' | 'reject') => { await api(`admin/courses/${id}/review`, { method: 'POST', body: { decision, note, credits: decision === 'approve' ? credits : undefined } }); toast({ approve: 'Course approved and published.', request_changes: 'Changes requested.', reject: 'Course denied.' }[decision]); onDone(); await refresh() })
  return <Card title="Your decision"><div className="stack-md">{issues.length > 0 && <Alert tone="warning"><b>Not ready to approve</b><ul className="bullets">{issues.map(issue => <li key={issue.text}>{issue.text}</li>)}</ul></Alert>}<CreditsField value={credits} onChange={setCredits} error={decide.fields.credits} /><TextArea label="Note to the teacher" hint="Required when you request changes or deny." rows={5} maxLength={2000} value={note} onChange={event => setNote(event.target.value)} error={decide.fields.note} />{decide.error && !decide.fields.note && !decide.fields.credits && <Alert tone="error">{decide.error}</Alert>}<Button busy={decide.busy} disabled={issues.length > 0} onClick={() => void decide.run('approve')}>Approve and publish</Button><Button variant="secondary" disabled={decide.busy} onClick={() => void decide.run('request_changes')}>Request changes</Button><Button variant="ghost" className="danger" disabled={decide.busy} onClick={() => void decide.run('reject')}>Deny</Button></div></Card>
}
