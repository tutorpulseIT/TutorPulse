'use client'

import Link from 'next/link'
import { api, formatPrice, plural, useAction, useApi } from '../lib/client'
import { categoryIcon, type CourseSummary } from './course'
import { useSession } from './session'
import { Alert, Badge, Button, ButtonLink, Card, Empty, Load, useFeedback } from './ui'

type ClassCourse = CourseSummary & { status: string | null; certificateCode: string | null }

function Row({ course, onChange }: { course: ClassCourse; onChange: () => void }) {
  const { toast } = useFeedback()
  const enroll = useAction(async () => {
    const { enrollment } = await api<{ enrollment: { status: string } }>('student/enrollments', { method: 'POST', body: { courseId: course.id } })
    toast(enrollment.status === 'active' ? `You are enrolled in ${course.title}.` : 'Your request was sent. We will confirm your payment.'); onChange()
  })
  return <li className="stack-sm"><div className="list-item"><span className="icon-tile">{categoryIcon(course.category, 18)}</span><div className="grow"><Link className="strong" href={`/student/explore/${course.id}`}>{course.title}</Link><div className="muted small">{plural(course.credits, 'credit')} · {formatPrice(course.priceCents)}</div></div>
    {course.status === 'completed' ? <ButtonLink size="sm" variant="secondary" href="/student/certificates">Certificate<span className="sr-only"> for {course.title}</span></ButtonLink>
      : course.status === 'active' ? <ButtonLink size="sm" href={`/student/courses/${course.id}`}>Continue<span className="sr-only"> {course.title}</span></ButtonLink>
        : course.status === 'pending' ? <Badge tone="warning">Awaiting payment</Badge>
          : <Button size="sm" variant="secondary" busy={enroll.busy} onClick={() => void enroll.run()}>Enroll<span className="sr-only"> in {course.title}</span></Button>}</div>
    {enroll.error && <Alert tone="error">{enroll.error}</Alert>}</li>
}

// The academic and extracurricular courses for the student's own class, shown on the dashboard.
export function ClassCourses() {
  const { user } = useSession()
  const data = useApi<{ courses: ClassCourse[] }>('student/class-courses')
  return <Load from={data}>{({ courses }) => <section className="stack-md"><div className="spread"><h2>Courses for {user!.classGroup}</h2><ButtonLink size="sm" href="/student/programs">{user!.classGroup} program and certificate</ButtonLink></div>
    <div className="grid-2" style={{ alignItems: 'start' }}>{([['Academic courses', false], ['Extracurricular activities', true]] as const).map(([title, activity]) => { const items = courses.filter(course => course.extracurricular === activity); return <Card key={title} title={title}>{items.length ? <ul className="list">{items.map(course => <Row key={course.id} course={course} onChange={data.reload} />)}</ul> : <Empty compact title="Nothing published yet" text={`Courses for ${user!.classGroup} will appear here.`} />}</Card> })}</div></section>}</Load>
}
