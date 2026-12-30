'use client'

import { useRouter } from 'next/navigation'
import { ArrowRight, Award, Bookmark, Check, ClipboardList, FileQuestion, Paperclip } from 'lucide-react'
import { api, formatDate, formatPrice, plural, useAction, useApi } from '../lib/client'
import { Alert, Avatar, Badge, Button, ButtonLink, Card, Empty, Load, Skeleton, Stars, useFeedback } from './ui'
import { Cover, CourseMeta, Curriculum, type CourseSummary, type ModuleOutline } from './course'
import { useSession } from './session'
import { eligibleFor, notEligible } from '../lib/models'

type ChildEnrollment = { id: string; name: string; status: string | null; classGroup: string | null }
type Detail = {
  course: CourseSummary & { status: string; objectives: string[]; prerequisites: string; enrollmentOpen: boolean; requireAssessments: boolean; updatedAt: string; instructorAvatar: string | null; instructorBio: string | null; instructorExpertise: string | null; assignmentCount: number; quizCount: number; resourceCount: number }
  modules: ModuleOutline[]
  reviews: Array<{ rating: number; comment: string; createdAt: string; author: string }>
  enrollment: { status: string; completedAt: string | null; certificateId: string | null } | null
  bookmarked: boolean
  children: ChildEnrollment[]
}

function EnrollChild({ courseId, group, paid, list, onDone }: { courseId: string; group: string; paid: boolean; list: ChildEnrollment[]; onDone: () => void }) {
  const { toast } = useFeedback()
  const enroll = useAction(async (child: ChildEnrollment) => {
    const { enrollment } = await api<{ enrollment: { status: string } }>(`parent/children/${child.id}/enrollments`, { method: 'POST', body: { courseId } })
    toast(enrollment.status === 'active' ? `${child.name} is enrolled and can start now.` : `Request sent for ${child.name}. We will confirm your payment.`); onDone()
  })
  if (!list.length) return <><Alert>Add your child first, then enroll them here.</Alert><ButtonLink size="lg" href="/parent/children">Add a child</ButtonLink></>
  return <div className="stack-sm"><h2 style={{ fontSize: 15 }}>{paid ? 'Request a place for' : 'Enroll your child'}</h2><ul className="list">{list.map(child => <li key={child.id} className="spread"><span className="row-tight"><Avatar name={child.name} size={32} /><span className="strong">{child.name}</span></span>{(!child.status || child.status === 'cancelled') && !eligibleFor(group, child.classGroup) ? <Badge tone="warning">{child.classGroup ? `Not eligible (${child.classGroup})` : 'Choose a class first'}</Badge> : !child.status || child.status === 'cancelled' ? <Button size="sm" disabled={enroll.busy} onClick={() => void enroll.run(child)}>{paid ? 'Request' : 'Enroll'}<span className="sr-only"> {child.name}</span></Button> : <Badge tone={child.status === 'pending' ? 'warning' : 'success'}>{{ pending: 'Awaiting payment', active: 'Enrolled', completed: 'Completed' }[child.status]}</Badge>}</li>)}</ul>{list.some(child => !eligibleFor(group, child.classGroup)) && <p className="muted small">This course is only for {group} students.</p>}{enroll.error && <Alert tone="error">{enroll.error}</Alert>}</div>
}

export function CourseDetails({ id, base = '/courses' }: { id: string; base?: string }) {
  const { user, loading } = useSession()
  const detail = useApi<Detail>(`courses/${encodeURIComponent(id)}`)
  const router = useRouter()
  const { toast } = useFeedback()
  const here = `/courses/${id}`
  const enroll = useAction(async () => {
    const { enrollment } = await api<{ enrollment: { status: string } }>('student/enrollments', { method: 'POST', body: { courseId: id } })
    if (enrollment.status === 'active') { toast('You are enrolled. Enjoy the course.'); router.push(`/student/courses/${id}`) }
    else { toast('Your request was sent. We will confirm your payment.'); detail.reload() }
  })
  const bookmark = useAction(async (saved: boolean) => { await api('student/bookmarks', { method: 'PUT', body: { kind: 'course', id, saved } }); toast(saved ? 'Course saved to bookmarks.' : 'Bookmark removed.'); detail.reload() })
  if (detail.status === 404) return <div className="card"><Empty title="This course is not available" text="It may have been unpublished or the link may be wrong."><ButtonLink href={base}>Explore courses</ButtonLink></Empty></div>

  return <Load from={detail} skeleton={<div className="detail-grid"><Skeleton height={480} /><Skeleton height={360} /></div>}>{({ course, modules, reviews, enrollment, bookmarked, children }) => {
    const status = enrollment?.status
    const action = loading ? <Skeleton height={48} />
      : course.status !== 'approved' && !status ? <Alert>This is a preview. The course is not published.</Alert>
      : status === 'completed' ? <><Alert tone="success">Completed on {formatDate(enrollment!.completedAt)}</Alert><ButtonLink size="lg" href="/student/certificates"><Award size={18} aria-hidden />View certificate</ButtonLink><ButtonLink variant="secondary" href={`/student/courses/${id}`}>Review the course</ButtonLink></>
      : status === 'active' ? <ButtonLink size="lg" href={`/student/courses/${id}`}>Continue learning<ArrowRight size={18} aria-hidden /></ButtonLink>
      : status === 'pending' ? <Alert tone="warning">Your request is waiting for payment confirmation. We will notify you when you can start.</Alert>
      : !course.enrollmentOpen ? <Alert>Enrollment is closed for this course.</Alert>
      : !user ? <ButtonLink size="lg" href={`/login?next=${encodeURIComponent(here)}`}>{course.priceCents ? 'Sign in to enroll' : 'Enroll for free'}</ButtonLink>
      : user.role === 'Student' && !eligibleFor(course.studentGroup, user.classGroup) ? <><Alert tone="warning">{notEligible('course', course.studentGroup, user.classGroup)}</Alert><ButtonLink variant="secondary" href="/student/dashboard">See courses for your class</ButtonLink></>
      : user.role === 'Student' ? <Button size="lg" busy={enroll.busy} onClick={() => void enroll.run()}>{course.priceCents ? 'Request enrollment' : 'Enroll for free'}</Button>
      : user.role === 'Parent' ? <EnrollChild courseId={id} group={course.studentGroup} paid={course.priceCents > 0} list={children} onDone={detail.reload} />
      : <Alert>Only student and parent accounts can enroll in courses.</Alert>
    return <div className="detail-grid"><div className="stack" style={{ gap: 32 }}>
      <header className="stack-md">{course.category && <div><Badge tone="primary" plain>{course.category}</Badge></div>}<h1 style={{ fontSize: 'clamp(28px, 4vw, 40px)' }}>{course.title}</h1><p className="prose" style={{ fontSize: 17 }}>{course.description}</p><CourseMeta course={course} />{course.rating !== null && <span className="row-tight"><Stars value={course.rating} /><b>{course.rating}</b><span className="muted">from {plural(course.reviewCount, 'review')}</span></span>}</header>
      {course.objectives.length > 0 && <Card title="What you will learn"><ul className="ticks grid-2" style={{ gap: '0 24px' }}>{course.objectives.map(item => <li key={item}><Check size={18} aria-hidden /><span>{item}</span></li>)}</ul></Card>}
      <section className="stack-md"><div className="spread"><h2>Curriculum</h2><span className="muted">{plural(modules.length, 'module')} · {plural(course.lessonCount, 'lesson')}</span></div>{modules.length ? <Curriculum modules={modules} /> : <div className="card"><Empty compact title="The curriculum is being prepared" text="Lessons will be listed here once the instructor adds them." /></div>}</section>
      {course.prerequisites && <Card title="Before you start"><p className="prose">{course.prerequisites}</p></Card>}
      {course.instructor && <Card title="Your instructor"><div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}><Avatar name={course.instructor} fileId={course.instructorAvatar} size={56} /><div className="stack-sm"><h3>{course.instructor}</h3>{course.instructorExpertise && <span className="muted">{course.instructorExpertise}</span>}{course.instructorBio && <p className="prose">{course.instructorBio}</p>}</div></div></Card>}
      {reviews.length > 0 && <Card title="Student reviews"><ul className="list">{reviews.map((review, index) => <li key={index} className="stack-sm"><div className="spread"><span className="row-tight"><b>{review.author}</b><Stars value={review.rating} /></span><span className="muted small">{formatDate(review.createdAt)}</span></div>{review.comment && <p className="prose">{review.comment}</p>}</li>)}</ul></Card>}
    </div><aside className="detail-side"><div className="card" style={{ padding: 0, overflow: 'hidden' }}><Cover title={course.title} category={course.category} fileId={course.thumbnailFileId} /><div className="stack-md" style={{ padding: 24 }}><strong style={{ fontSize: 26, fontFamily: 'var(--heading)' }}>{formatPrice(course.priceCents)}</strong>{action}{enroll.error && <Alert tone="error">{enroll.error}</Alert>}{course.priceCents > 0 && !status && course.enrollmentOpen && <p className="muted small">Online payment is not available yet. We confirm payment with you directly, then open the course.</p>}{user?.role === 'Student' && <Button variant="secondary" busy={bookmark.busy} onClick={() => void bookmark.run(!bookmarked)}><Bookmark size={16} aria-hidden fill={bookmarked ? 'currentColor' : 'none'} />{bookmarked ? 'Saved' : 'Save for later'}</Button>}
      <ul className="stack-sm small muted"><li className="row-tight"><Award size={16} aria-hidden />{plural(course.credits, 'credit')}{course.studentGroup !== 'All' && ` · ${course.studentGroup}`}</li><li className="row-tight"><ClipboardList size={16} aria-hidden />{plural(course.assignmentCount, 'assignment')}</li><li className="row-tight"><FileQuestion size={16} aria-hidden />{course.quizCount} {course.quizCount === 1 ? 'quiz' : 'quizzes'}</li><li className="row-tight"><Paperclip size={16} aria-hidden />{plural(course.resourceCount, 'resource')}</li><li className="row-tight"><Award size={16} aria-hidden />Certificate when you complete {course.requireAssessments ? 'every lesson and assessment' : 'every lesson'}</li></ul></div></div></aside></div>
  }}</Load>
}
