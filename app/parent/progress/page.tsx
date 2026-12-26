'use client'

import { CheckCircle2, Circle } from 'lucide-react'
import type { Analytics, Course } from '../../../lib/models'
import { formatDate, formatDay, formatMinutes, useApi } from '../../../lib/client'
import { ChildPage } from '../../../components/children'
import { Card, Columns, Empty, Load, Progress, Status } from '../../../components/ui'

type Data = { courses: Course[]; modules: Array<{ courseId: string; id: string; title: string; totalLessons: number; completedLessons: number }>; weeks: Analytics['weeks']; lessons: { done: number; total: number } }
export default function ProgressPage() { return <ChildPage title="Learning progress" text="Lessons finished in each course and module.">{child => <ProgressRecord id={child.id} />}</ChildPage> }
function ProgressRecord({ id }: { id: string }) {
  const progress = useApi<Data>(`parent/children/${id}/progress`)
  return <Load from={progress}>{({ courses, modules, weeks, lessons }) => courses.length ? <><Card title="Lessons completed each week" action={<span className="muted small">{lessons.done} of {lessons.total} lessons done</span>}><Columns name="Completed lessons" data={weeks.map(week => ({ label: formatDay(week.week), title: `Week of ${formatDay(week.week)}`, value: week.lessons }))} /></Card>
    <div className="grid-2">{courses.map(course => <Card key={course.id} title={course.title} action={<Status value={course.status} label={course.status === 'pending' ? 'Awaiting payment' : undefined} />}><div className="stack-md"><Progress value={course.progress} label={course.title} /><div className="meta"><span>{course.completedLessons} of {course.totalLessons} lessons</span><span>{formatMinutes(course.seconds / 60)} spent</span><span>{course.lastAccessedAt ? `Last opened ${formatDate(course.lastAccessedAt)}` : 'Not started'}</span></div><ul className="list">{modules.filter(module => module.courseId === course.id).map(module => <li key={module.id} className="list-item">{module.totalLessons > 0 && module.completedLessons === module.totalLessons ? <CheckCircle2 size={18} className="done" aria-label="Completed" /> : <Circle size={18} className="muted" aria-hidden />}<span className="grow">{module.title}</span><span className="muted small nowrap">{module.completedLessons} of {module.totalLessons}</span></li>)}</ul></div></Card>)}</div></> : <div className="card"><Empty title="No courses yet" text="Progress appears here when your child starts a course." /></div>}</Load>
}
