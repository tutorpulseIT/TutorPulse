'use client'

import Link from 'next/link'
import { api, formatPrice, plural, useAction, useApi } from '../lib/client'
import { Cover, type CourseSummary } from './course'
import { useSession } from './session'
import { Alert, Badge, Button, ButtonLink, Empty, Load, Progress, useFeedback } from './ui'

type ClassCourse = CourseSummary & { progress: number; status: string | null; certificateCode: string | null }

function ClassCard({ course, onChange }: { course: ClassCourse; onChange: () => void }) {
  const { toast } = useFeedback()
  const enroll = useAction(async () => {
    const { enrollment } = await api<{ enrollment: { status: string } }>('student/enrollments', { method: 'POST', body: { courseId: course.id } })
    toast(enrollment.status === 'active' ? `You are enrolled in ${course.title}.` : 'Your request was sent. We will confirm your payment.'); onChange()
  })
  return <article className="course-card"><Cover title={course.title} category={course.category} fileId={course.thumbnailFileId}>{course.category && <Badge plain>{course.category}</Badge>}</Cover><div className="body"><h3><Link href={`/student/explore/${course.id}`}>{course.title}</Link></h3><p className="desc">{course.description}</p>{course.instructor && <span className="small">By <b>{course.instructor}</b></span>}
    <div className="foot"><span className="muted small">{plural(course.credits, 'credit')} · {plural(course.lessonCount, 'lesson')} · {formatPrice(course.priceCents)}</span>{(course.status === 'active' || course.status === 'completed') && <Progress value={course.progress} label={`Progress in ${course.title}`} />}
      {course.status === 'completed' ? <ButtonLink size="sm" variant="secondary" href="/student/certificates">Certificate<span className="sr-only"> for {course.title}</span></ButtonLink>
        : course.status === 'active' ? <ButtonLink size="sm" href={`/student/courses/${course.id}`}>Continue<span className="sr-only"> {course.title}</span></ButtonLink>
          : course.status === 'pending' ? <Badge tone="warning">Awaiting payment</Badge>
            : <Button size="sm" variant="secondary" busy={enroll.busy} onClick={() => void enroll.run()}>Enroll<span className="sr-only"> in {course.title}</span></Button>}
      {enroll.error && <Alert tone="error">{enroll.error}</Alert>}</div></div></article>
}

// The academic and extracurricular courses for the student's own class, shown on the dashboard.
export function ClassCourses() {
  const { user } = useSession()
  const data = useApi<{ courses: ClassCourse[] }>('student/class-courses')
  return <Load from={data}>{({ courses }) => <section className="stack-md"><div className="spread"><h2>Courses for {user!.classGroup}</h2><ButtonLink size="sm" href="/student/programs">{user!.classGroup} program and certificate</ButtonLink></div>
    {([['Academic courses', false], ['Extracurricular activities', true]] as const).map(([title, activity]) => { const items = courses.filter(course => course.extracurricular === activity); return <div key={title} className="stack-md"><h3>{title}</h3>{items.length ? <div className="course-grid">{items.map(course => <ClassCard key={course.id} course={course} onChange={data.reload} />)}</div> : <div className="card"><Empty compact title="Nothing published yet" text={`Courses for ${user!.classGroup} will appear here.`} /></div>}</div> })}</section>}</Load>
}
