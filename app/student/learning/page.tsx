'use client'

import Link from 'next/link'
import { BookOpen } from 'lucide-react'
import type { Course } from '../../../lib/models'
import { formatDate, plural, useApi, useQuery } from '../../../lib/client'
import { Cover } from '../../../components/course'
import { Alert, Badge, ButtonLink, Empty, Load, PageHead, Progress, SearchField, SelectField, Tabs } from '../../../components/ui'

type Saved = { id: string; kind: string; title: string; courseId: string }
export default function LearningPage() {
  const query = useQuery()
  const courses = useApi<{ courses: Course[] }>('student/courses')
  const saved = useApi<{ bookmarks: Saved[] }>('student/bookmarks')
  const tab = query.get('tab') || 'active'
  const search = query.get('q').toLowerCase()
  const sort = query.get('sort') || 'recent'
  return <div className="stack"><PageHead title="My learning" text="Every course you have joined."><ButtonLink href="/student/explore" variant="secondary">Explore courses</ButtonLink></PageHead>
    <Load from={courses}>{data => {
      const count = (status: string) => data.courses.filter(course => course.status === status).length
      const items = data.courses.filter(course => course.status === tab && `${course.title} ${course.instructor}`.toLowerCase().includes(search)).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'progress' ? b.progress - a.progress : 0)
      const waiting = data.courses.filter(course => course.status === 'pending')
      const bookmarks = (saved.data?.bookmarks ?? []).filter(item => item.kind === 'course')
      return <>{waiting.length > 0 && <Alert tone="warning">Waiting for payment confirmation: {waiting.map(course => course.title).join(', ')}</Alert>}
        <Tabs label="Course status" value={tab} onChange={value => query.set({ tab: value })} tabs={[{ value: 'active', label: 'In progress', count: count('active') }, { value: 'completed', label: 'Completed', count: count('completed') }, { value: 'saved', label: 'Saved', count: bookmarks.length }]} />
        {tab === 'saved' ? bookmarks.length ? <div className="card"><ul className="list">{bookmarks.map(item => <li key={item.id} className="spread"><Link className="strong" href={`/student/explore/${item.courseId}`}>{item.title}</Link><ButtonLink variant="secondary" size="sm" href={`/student/explore/${item.courseId}`}>View course</ButtonLink></li>)}</ul></div> : <div className="card"><Empty title="No saved courses" text="Use “Save for later” on a course page to keep it here." /></div> : <>
          <div className="filters"><SearchField label="Search my courses" value={query.get('q')} onChange={value => query.set({ q: value })} /><SelectField label="Sort by" value={sort} onChange={event => query.set({ sort: event.target.value })} options={[{ value: 'recent', label: 'Recently opened' }, { value: 'progress', label: 'Progress' }, { value: 'title', label: 'Title' }]} /></div>
          {items.length ? <div className="course-grid">{items.map(course => <article key={course.id} className="course-card"><Cover title={course.title} category={course.category} fileId={course.thumbnailFileId}>{course.status === 'completed' && <Badge tone="success">Completed</Badge>}</Cover><div className="body"><h3><Link href={`/student/courses/${course.id}`}>{course.title}</Link></h3><span className="muted small">{course.instructor} · {course.status === 'completed' ? `${plural(course.creditsEarned ?? 0, 'credit')} earned` : plural(course.credits, 'credit')}</span><Progress value={course.progress} label={`Progress in ${course.title}`} /><div className="foot"><span className="muted small">{course.completedLessons} of {course.totalLessons} lessons · {course.lastAccessedAt ? `Opened ${formatDate(course.lastAccessedAt)}` : 'Not opened yet'}</span><ButtonLink href={course.nextLessonId && course.status === 'active' ? `/student/lessons/${course.nextLessonId}` : `/student/courses/${course.id}`}>{course.status === 'completed' ? 'Review course' : course.completedLessons ? 'Continue learning' : 'Start learning'}</ButtonLink></div></div></article>)}</div> : <div className="card"><Empty icon={<BookOpen size={20} />} title={search ? 'No courses match your search' : tab === 'completed' ? 'No completed courses yet' : 'No courses in progress'} text={search ? undefined : tab === 'completed' ? 'Courses move here once you meet their completion requirements.' : 'Join a course to start learning.'}>{!search && tab === 'active' && <ButtonLink href="/student/explore">Explore courses</ButtonLink>}</Empty></div>}</>}</>
    }}</Load></div>
}
