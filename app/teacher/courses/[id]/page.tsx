'use client'

import Link from 'next/link'
import { use, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, ChevronRight, Circle, Plus, Send } from 'lucide-react'
import { className, studentGroups, type Builder, type BuilderCourse, type Category, type Check } from '../../../../lib/models'
import { api, formatDateTime, formatPrice, plural, useAction, useApi, useQuery } from '../../../../lib/client'
import { useCourseActions } from '../../../../components/teacher-courses'
import { CurriculumEditor } from '../../../../components/curriculum-editor'
import { Curriculum } from '../../../../components/course'
import { Alert, Button, ButtonLink, Card, Checkbox, Empty, FileUpload, imageTypes, Load, PageHead, SelectField, Status, TextArea, TextField, useFeedback } from '../../../../components/ui'

const steps = [['details', 'Details'], ['curriculum', 'Curriculum'], ['assessments', 'Assessments'], ['settings', 'Pricing and access'], ['review', 'Review']] as const
type Data = Builder & { moderation: boolean }
type Draft = Omit<BuilderCourse, 'objectives' | 'priceCents'> & { objectives: string; price: string }
const toDraft = ({ objectives, priceCents, ...course }: BuilderCourse): Draft => ({ ...course, objectives: objectives.join('\n'), price: String(priceCents / 100) })

export default function CourseBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const course = useApi<Data>(`teacher/courses/${id}`)
  return <Load from={course}>{data => <CourseBuilder data={data} reload={course.reload} />}</Load>
}

function CheckList({ items, courseId, optional }: { items: Check[]; courseId: string; optional?: boolean }) {
  return <ul className="todo">{items.map(item => <li key={item.text}><Link href={`/teacher/courses/${courseId}?step=${item.step}`} scroll={false}><Circle size={16} aria-hidden className={optional ? 'muted' : 'todo-mark'} /><span className="grow small">{item.text}</span><ChevronRight size={16} aria-hidden /></Link></li>)}</ul>
}
function CourseBuilder({ data, reload }: { data: Data; reload: () => void }) {
  const { course, modules, assignments, quizzes, issues, tips, moderation } = data
  const query = useQuery()
  const router = useRouter()
  const { toast } = useFeedback()
  const categories = useApi<{ categories: Category[] }>('categories')
  const actions = useCourseActions(reload)
  const remove = useCourseActions(() => router.replace('/teacher/courses'))
  const [draft, setDraft] = useState(() => toDraft(course))
  const [saved, setSaved] = useState(() => JSON.stringify(toDraft(course)))
  const set = (values: Partial<Draft>) => setDraft({ ...draft, ...values })
  const step = steps.some(([value]) => value === query.get('step')) ? query.get('step') : 'details'
  const dirty = JSON.stringify(draft) !== saved
  const editable = ['draft', 'changes_requested', 'rejected'].includes(course.status)
  const save = useAction(async (next?: string) => {
    const price = Number(draft.price || 0)
    if (!Number.isFinite(price) || price < 0) throw new Error('Enter a price of zero or more.')
    const { title, description, categoryId, subjectId, difficulty, durationMinutes, thumbnailFileId, credits, studentGroup, prerequisites, visibility, enrollmentOpen, sequentialLessons, requireAssessments } = draft
    await api(`teacher/courses/${course.id}`, { method: 'PUT', body: { title, description, categoryId, subjectId, difficulty, durationMinutes, thumbnailFileId, credits, studentGroup, prerequisites, visibility, enrollmentOpen, sequentialLessons, requireAssessments, priceCents: Math.round(price * 100), objectives: draft.objectives.split('\n').map(line => line.trim()).filter(Boolean) } })
    setSaved(JSON.stringify(draft)); toast('Course saved.'); reload()
    if (next) query.set({ step: next })
  })
  const publish = useAction(async () => {
    if (dirty && !await save.run()) throw new Error('Your latest changes could not be saved. Check the details, then submit again.')
    const { status } = await api<{ status: string }>(`teacher/courses/${course.id}/status`, { method: 'POST', body: { action: 'publish' } })
    toast(status === 'pending' ? 'Submitted for review. You will be notified of the decision.' : 'Your course is live.'); reload()
  })
  const submitLabel = moderation ? 'Submit for review' : 'Publish course'
  const subjects = categories.data?.categories.find(item => item.id === draft.categoryId)?.subjects ?? []
  const error = (name: string) => save.fields[name]
  const saveRow = <>{save.error && <Alert tone="error">{save.error}</Alert>}<div className="row"><Button type="submit" busy={save.busy}>Save and continue</Button><Button variant="secondary" disabled={!dirty || save.busy} onClick={() => void save.run()}>Save</Button>{dirty && <span className="muted small">Unsaved changes</span>}</div></>
  const submit = (next: string) => (event: React.FormEvent) => { event.preventDefault(); void save.run(next) }

  return <div className="stack"><PageHead crumbs={[{ label: 'My courses', href: '/teacher/courses' }]} title={course.title} text={`${className(course.studentGroup)} · ${plural(modules.flatMap(module => module.lessons).length, 'lesson')} · ${plural(course.enrollmentCount, 'enrollment')} · Updated ${formatDateTime(course.updatedAt)}`}><Status value={course.status} label={course.status === 'pending' ? 'In review' : undefined} />{editable && step !== 'review' && <ButtonLink size="sm" href={`/teacher/courses/${course.id}?step=review`}>{submitLabel}</ButtonLink>}
      {course.status === 'approved' && <ButtonLink variant="secondary" size="sm" href={`/courses/${course.id}`}>View public page</ButtonLink>}{(course.status === 'approved' || course.status === 'pending') && <Button variant="secondary" size="sm" onClick={() => actions.unpublish(course)}>{course.status === 'pending' ? 'Withdraw' : 'Unpublish'}</Button>}{course.status === 'archived' ? <Button variant="secondary" size="sm" onClick={() => actions.restore(course)}>Restore</Button> : course.enrollmentCount || course.status === 'approved' ? <Button variant="ghost" size="sm" onClick={() => actions.archive(course)}>Archive</Button> : course.status !== 'pending' && <Button variant="ghost" size="sm" className="danger" onClick={() => remove.remove(course)}>Delete</Button>}</PageHead>
    {course.reviewNote && editable && <Alert tone="warning"><b>{course.status === 'rejected' ? 'This course was not approved.' : 'The reviewer asked for changes.'}</b> {course.reviewNote}</Alert>}{course.status === 'approved' && <Alert>This course is live. Changes appear to students as soon as you save them.</Alert>}
    <nav className="steps" aria-label="Course setup">{steps.map(([value, label], index) => <Link key={value} href={`/teacher/courses/${course.id}?step=${value}`} scroll={false} className={value === step ? 'on current' : ''} aria-current={value === step ? 'step' : undefined}>{index + 1}. {label}</Link>)}</nav>

    {step === 'details' && <form className="card stack" noValidate onSubmit={submit('curriculum')}><TextField label="Course title" maxLength={150} value={draft.title} onChange={event => set({ title: event.target.value })} error={error('title')} /><TextArea label="Description" rows={6} maxLength={5000} hint="At least 30 characters. Explain who the course is for and what it covers." value={draft.description} onChange={event => set({ description: event.target.value })} error={error('description')} />
      <div className="grid-2" style={{ gap: 16 }}><SelectField label="Category" placeholder={categories.loading ? 'Loading' : 'Choose a category'} options={(categories.data?.categories ?? []).map(item => ({ value: item.id, label: item.name }))} value={draft.categoryId ?? ''} onChange={event => set({ categoryId: event.target.value || null, subjectId: null })} error={error('categoryId') ?? categories.error} />{subjects.length > 0 && <SelectField label="Subject" optional placeholder="No subject" options={subjects.map(item => ({ value: item.id, label: item.name }))} value={draft.subjectId ?? ''} onChange={event => set({ subjectId: event.target.value || null })} />}<SelectField label="Difficulty" placeholder="Choose a level" options={['Beginner', 'Intermediate', 'Advanced'].map(value => ({ value, label: value }))} value={draft.difficulty ?? ''} onChange={event => set({ difficulty: event.target.value || null })} /><TextField label="Estimated duration in hours" type="number" min={0.25} step={0.25} value={draft.durationMinutes ? draft.durationMinutes / 60 : ''} onChange={event => set({ durationMinutes: event.target.value ? Math.round(Number(event.target.value) * 60) : null })} error={error('durationMinutes')} /><TextField label="Credits" type="number" min={1} max={60} step={1} hint="What a student earns for completing the course, from 1 to 60." value={draft.credits || ''} onChange={event => set({ credits: Number(event.target.value) })} error={error('credits')} /><SelectField label="Class" hint="Only students of this class can enroll." options={[{ value: 'All', label: 'All classes' }, ...studentGroups.map(value => ({ value, label: value }))]} value={draft.studentGroup} onChange={event => set({ studentGroup: event.target.value })} /></div>
      <TextArea label="Learning objectives" rows={5} hint="Write one objective per line." value={draft.objectives} onChange={event => set({ objectives: event.target.value })} error={error('objectives')} /><TextArea label="Prerequisites" optional rows={3} maxLength={2000} value={draft.prerequisites} onChange={event => set({ prerequisites: event.target.value })} /><FileUpload label="Thumbnail" purpose="thumbnail" accept={imageTypes} hint="A 16:9 image works best. Up to 3 MB. Without one, a category cover is shown." value={draft.thumbnailFileId ? { id: draft.thumbnailFileId, name: 'Current thumbnail' } : null} onChange={file => set({ thumbnailFileId: file?.id ?? null })} />{saveRow}</form>}

    {step === 'curriculum' && <><CurriculumEditor courseId={course.id} modules={modules} onChange={reload} /><div><ButtonLink href={`/teacher/courses/${course.id}?step=assessments`}>Continue</ButtonLink></div></>}

    {step === 'assessments' && <><div className="grid-2"><Card title="Assignments" action={<Link href={`/teacher/assignments/new?course=${course.id}`} className="row-tight"><Plus size={16} aria-hidden />Add</Link>}>{assignments.length ? <ul className="list">{assignments.map(item => <li key={item.id} className="list-item"><div className="grow"><Link className="strong" href={`/teacher/assignments/${item.id}`}>{item.title}</Link><div className="muted small">{plural(item.totalMarks, 'mark')} · {formatDateTime(item.dueAt)}</div></div><Status value={item.status} /></li>)}</ul> : <Empty compact title="No assignments" text="Assignments are optional." />}</Card><Card title="Quizzes" action={<Link href={`/teacher/quizzes/new?course=${course.id}`} className="row-tight"><Plus size={16} aria-hidden />Add</Link>}>{quizzes.length ? <ul className="list">{quizzes.map(item => <li key={item.id} className="list-item"><div className="grow"><Link className="strong" href={`/teacher/quizzes/${item.id}`}>{item.title}</Link><div className="muted small">{plural(item.questionCount, 'question')} · {formatDateTime(item.dueAt)}</div></div><Status value={item.status} /></li>)}</ul> : <Empty compact title="No quizzes" text="Quizzes are optional." />}</Card></div><div><ButtonLink href={`/teacher/courses/${course.id}?step=settings`}>Continue</ButtonLink></div></>}

    {step === 'settings' && <form className="card stack" noValidate onSubmit={submit('review')}><TextField label="Price in rupees" type="number" min={0} step="0.01" hint="Enter 0 for a free course. For paid courses, an administrator confirms each payment before the student gets access." value={draft.price} onChange={event => set({ price: event.target.value })} error={error('priceCents')} /><SelectField label="Visibility" options={[{ value: 'public', label: 'Public: listed in the catalog' }, { value: 'unlisted', label: 'Unlisted: only people with the link' }]} value={draft.visibility} onChange={event => set({ visibility: event.target.value as Draft['visibility'] })} />
      <Checkbox label="Accept new enrollments" checked={draft.enrollmentOpen} onChange={event => set({ enrollmentOpen: event.target.checked })} /><Checkbox label="Lessons open in order" hint="Each lesson unlocks when the one before it is complete." checked={draft.sequentialLessons} onChange={event => set({ sequentialLessons: event.target.checked })} /><Checkbox label="Assessments count towards completion" hint="Students must pass every quiz and have every assignment graded to earn the certificate." checked={draft.requireAssessments} onChange={event => set({ requireAssessments: event.target.checked })} />{saveRow}</form>}

    {step === 'review' && <div className="grid-main"><div className="stack"><Card title={course.title}><div className="stack-md"><p className="prose">{course.description || 'No description yet.'}</p><div className="meta">{[course.category, plural(course.credits, 'credit'), course.difficulty, formatPrice(course.priceCents), course.visibility === 'public' ? 'Public' : 'Unlisted'].filter(Boolean).map(item => <span key={item}>{item}</span>)}</div>{course.objectives.length > 0 && <ul className="ticks">{course.objectives.map(item => <li key={item}><CheckCircle2 size={18} aria-hidden />{item}</li>)}</ul>}</div></Card>{modules.length > 0 && <Curriculum modules={modules} />}</div>
      <Card title={editable ? 'Submit your course' : 'Publishing'}><div className="stack-md">{dirty && <Alert tone="warning">You have unsaved changes. They are saved when you submit.</Alert>}{editable ? <>{issues.length ? <div className="stack-sm"><p className="strong">Finish these before you submit</p><CheckList items={issues} courseId={course.id} /></div> : <Alert tone="success">Everything required is in place.</Alert>}{tips.length > 0 && <div className="stack-sm"><p className="muted small">Optional, but helps students choose your course</p><CheckList items={tips} courseId={course.id} optional /></div>}<p className="muted small">{moderation ? 'An administrator reviews each course before it appears in the catalog.' : 'Your course appears in the catalog as soon as you publish it.'}</p>{publish.error && <Alert tone="error">{publish.error}</Alert>}<Button busy={publish.busy} onClick={() => void publish.run()}><Send size={16} aria-hidden />{submitLabel}</Button></> : <p>{{ pending: `Submitted ${formatDateTime(course.submittedAt, '')}. You will be notified when it has been reviewed.`, approved: 'This course is published.', archived: 'This course is archived. Restore it to publish again.' }[course.status]}</p>}</div></Card></div>}</div>
}
