'use client'

import Link from 'next/link'
import { use, useState } from 'react'
import { Award, CheckCircle2, Circle, Lock, Star } from 'lucide-react'
import type { Assignment, Course, Quiz } from '../../../../lib/models'
import { api, formatDateTime, formatMinutes, useAction, useApi } from '../../../../lib/client'
import { AssignmentStatus } from '../../../../components/academic'
import { Curriculum, type ModuleOutline } from '../../../../components/course'
import { Alert, Badge, Button, ButtonLink, Card, Empty, Load, PageHead, Progress, TextArea, useFeedback } from '../../../../components/ui'

type Data = { course: Course & { sequentialLessons: boolean; requireAssessments: boolean; prerequisites: string }; status: string; modules: ModuleOutline[]; assignments: Assignment[]; quizzes: Quiz[]; review: { rating: number; comment: string } | null }

export default function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const course = useApi<Data>(`student/courses/${id}`)
  if (course.status === 403) return <div className="card"><Empty title="You are not enrolled in this course" text="Enroll to open its lessons."><ButtonLink href={`/student/explore/${id}`}>View course</ButtonLink></Empty></div>
  return <Load from={course}>{({ course: item, status, modules, assignments, quizzes, review }) => {
    const openModule = modules.find(module => module.lessons.some(lesson => lesson.id === (item.nextLessonId ?? item.lastLessonId)))
    return <div className="stack"><PageHead crumbs={[{ label: 'My learning', href: '/student/learning' }]} title={item.title} text={item.instructor && `Taught by ${item.instructor}`}>{status === 'completed' ? <ButtonLink href="/student/certificates"><Award size={18} aria-hidden />View certificate</ButtonLink> : item.nextLessonId && <ButtonLink href={`/student/lessons/${item.nextLessonId}`}>{item.completedLessons ? 'Continue learning' : 'Start learning'}</ButtonLink>}</PageHead>
      {status === 'completed' && <Alert tone="success">You completed this course. You can still review every lesson.</Alert>}
      {status === 'active' && item.totalLessons > 0 && item.progress === 100 && item.requireAssessments && <Alert>All lessons are done. Pass every quiz and have every assignment graded to complete the course.</Alert>}
      <div className="grid-main"><section className="stack-md"><h2>Lessons</h2>{modules.length ? <Curriculum modules={modules} openId={openModule?.id} lesson={lesson => lesson.locked ? <div className="lesson-link locked"><Lock size={18} aria-hidden /><span className="grow">{lesson.title}</span><span className="small">Locked</span></div> : <Link href={`/student/lessons/${lesson.id}`} className="lesson-link">{lesson.completed ? <CheckCircle2 size={18} className="done" aria-label="Completed" /> : <Circle size={18} className="muted" aria-label="Not completed" />}<span className="grow">{lesson.title}</span>{lesson.id === item.lastLessonId && <Badge tone="primary" plain>Last opened</Badge>}{lesson.durationMinutes && <span className="muted small">{formatMinutes(lesson.durationMinutes)}</span>}</Link>} /> : <div className="card"><Empty title="Lessons are being prepared" text="Your teacher has not added lessons yet." /></div>}</section>
        <aside className="stack"><Card title="Your progress"><div className="stack-sm"><Progress value={item.progress} label="Course progress" /><span className="muted small">{item.completedLessons} of {item.totalLessons} lessons · {formatMinutes(item.seconds / 60)} spent</span></div></Card>
          <Card title="Assessments">{assignments.length + quizzes.length ? <ul className="list">{assignments.map(assignment => <li key={assignment.id} className="stack-sm" style={{ gap: 4 }}><Link href={`/student/assignments/${assignment.id}`} className="strong">{assignment.title}</Link><span className="muted small">{formatDateTime(assignment.dueAt)}</span><AssignmentStatus item={assignment} /></li>)}{quizzes.map(quiz => <li key={quiz.id} className="stack-sm" style={{ gap: 4 }}><Link href={`/student/quizzes/${quiz.id}`} className="strong">{quiz.title}</Link><span className="muted small">Quiz · {quiz.bestPercent === null ? 'Not attempted' : `Best score ${quiz.bestPercent}%`}</span></li>)}</ul> : <Empty compact title="No assessments yet" />}</Card>
          {item.completedLessons > 0 && <ReviewCard key={review?.rating ?? 0} id={id} review={review} onSaved={course.reload} />}</aside></div></div>
  }}</Load>
}

function ReviewCard({ id, review, onSaved }: { id: string; review: Data['review']; onSaved: () => void }) {
  const { toast } = useFeedback()
  const [rating, setRating] = useState(review?.rating ?? 0)
  const [comment, setComment] = useState(review?.comment ?? '')
  const save = useAction(async () => { await api(`student/courses/${id}/review`, { method: 'PUT', body: { rating, comment } }); toast('Thank you. Your review is public.'); onSaved() })
  return <Card title={review ? 'Your review' : 'Rate this course'}><form className="stack-md" onSubmit={event => { event.preventDefault(); void save.run() }}><div className="stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map(value => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} of 5`} className="icon-btn" style={{ color: 'inherit' }} onClick={() => setRating(value)}><Star size={22} fill={value <= rating ? 'currentColor' : 'none'} /></button>)}</div><TextArea label="Comment" optional rows={3} maxLength={1000} value={comment} onChange={event => setComment(event.target.value)} hint="Shown publicly with your first name." />{save.error && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" variant="secondary" size="sm" disabled={!rating} busy={save.busy}>{review ? 'Update review' : 'Post review'}</Button></div></form></Card>
}
