'use client'
import type { ReportCard } from '../../../lib/models'
import { gradeTone } from '../../../components/report-cards'

import Link from 'next/link'
import { ArrowRight, Award, BookOpen, CheckCircle2, ClipboardList, Clock, Compass, FileQuestion, GraduationCap, Music, Target, Trophy } from 'lucide-react'
import type { Overview, Program } from '../../../lib/models'
import { ProgramProgress } from '../../../components/programs'
import { ClassCourses } from '../../../components/class-courses'
import { formatDate, formatMinutes, formatPercent, plural, useApi } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { StudentRequests } from '../../../components/family'
import { RecentActivity } from '../../../components/academic'
import { CourseCard, type CourseSummary } from '../../../components/course'
import { Banner, dueLabel, WeekCard } from '../../../components/dashboard'
import { Badge, ButtonLink, Card, Empty, Load, Progress, Skeleton, Stat } from '../../../components/ui'

const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening' }

// Shown once a teacher has published something.
function LatestReportCards() {
  const data = useApi<{ cards: ReportCard[] }>('student/report-cards')
  const cards = data.data?.cards.slice(0, 3) ?? []
  return cards.length ? <Card title="Report cards" action={<Link href="/student/report-cards">View all</Link>}><ul className="list">{cards.map(card => <li key={card.id} className="spread"><div><span className="strong">{card.courseTitle}</span><div className="muted small">{card.term} · {card.remarks}</div></div><Badge tone={gradeTone(card.grade)}>Grade {card.grade}</Badge></li>)}</ul></Card> : null
}

export default function StudentDashboard() {
  const { user } = useSession()
  const dashboard = useApi<Overview & { recommended: CourseSummary[]; programs: Program[] }>('student/dashboard')
  const hello = `${greeting()}, ${user!.name.split(' ')[0]}`
  return <div className="stack"><StudentRequests />
    <Load from={dashboard} skeleton={<><h1 className="sr-only">{hello}</h1><Skeleton height={240} /><div className="grid-4"><Skeleton height={112} count={4} /></div><Skeleton height={280} /></>}>{data => {
      const active = data.courses.filter(course => course.status === 'active')
      const current = active.find(course => course.nextLessonId) ?? active[0]
      const tasks = [
        ...data.assignments.map(item => ({ id: item.id, title: item.title, course: item.courseTitle, dueAt: item.dueAt, href: `/student/assignments/${item.id}`, icon: ClipboardList, kind: item.needsRevision ? 'Revise and resubmit' : 'Assignment' })),
        ...data.quizzes.map(item => ({ id: item.id, title: item.title, course: item.courseTitle, dueAt: item.dueAt, href: `/student/quizzes/${item.id}`, icon: FileQuestion, kind: `Quiz, ${plural(item.questionCount, 'question')}` })),
      ].sort((a, b) => (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity) || 0)
      return <>
        <div className="grid-main even">{current
          ? <Banner title={hello} text={current.completedLessons ? 'Pick up where you left off.' : 'Your course is ready to start.'}><div className="resume"><span className="small">{current.lastLessonTitle ? `Last opened: ${current.lastLessonTitle}` : current.category}</span><h2><Link href={`/student/courses/${current.id}`}>{current.title}</Link></h2><Progress value={current.progress} label={`Progress in ${current.title}`} /><div className="spread"><span className="small">{current.completedLessons} of {plural(current.totalLessons, 'lesson')} done</span><ButtonLink href={current.nextLessonId ? `/student/lessons/${current.nextLessonId}` : `/student/courses/${current.id}`}>{current.completedLessons ? 'Continue' : 'Start learning'}<ArrowRight size={16} aria-hidden /></ButtonLink></div></div></Banner>
          : <Banner title={hello} text="Choose a course and your next lesson will be waiting here."><div><ButtonLink href="/student/explore"><Compass size={16} aria-hidden />Explore courses</ButtonLink></div></Banner>}
          <WeekCard data={data} action={<Link href="/student/profile">Edit goal</Link>} /></div>
        <ClassCourses />
        <div className="grid-main"><Card title="To do" action={<Link href="/student/assignments">All coursework</Link>}>{tasks.length ? <ul className="todo">{tasks.slice(0, 6).map(task => { const due = dueLabel(task.dueAt); return <li key={task.id}><Link href={task.href}><span className="icon-tile"><task.icon size={18} aria-hidden /></span><span className="grow"><b>{task.title}</b><span className="muted small">{task.kind} · {task.course}</span></span><Badge plain tone={due.tone}>{due.text}</Badge></Link></li> })}</ul> : <Empty compact icon={<CheckCircle2 size={20} />} title="Nothing to do right now" text="New assignments and quizzes will be listed here, soonest first." />}</Card>
          <Card title="My courses" action={<Link href="/student/learning">View all</Link>}>{active.length ? <ul className="list">{active.slice(0, 4).map(course => <li key={course.id} className="stack-sm" style={{ gap: 4 }}><Link href={`/student/courses/${course.id}`} className="strong">{course.title}</Link><Progress value={course.progress} label={`Progress in ${course.title}`} /></li>)}</ul> : <Empty compact title="No active courses" text="Courses you join will be listed here." />}</Card></div>
        <LatestReportCards />
        <div className="grid-main"><Card title="My programs" action={<Link href="/student/programs">All programs</Link>}>{data.programs.length ? <ul className="list">{data.programs.map(program => <li key={program.id}><ProgramProgress program={program} /></li>)}</ul> : <Empty compact icon={<GraduationCap size={20} />} title="No program yet" text="Join a program for your class to earn its certificate." />}</Card>
          <Card title="Credits" action={<Link href="/student/certificates">Certificates</Link>}><div className="stack-md"><div><strong className="big-number">{data.stats.creditsEarned}</strong> <span className="muted">credits earned</span></div><span className="muted small">{data.stats.creditsInProgress ? `${data.stats.creditsInProgress} more in courses you are taking.` : 'Complete a course to earn its credits.'}</span><ButtonLink variant="secondary" href="/student/activities"><Music size={16} aria-hidden />Music, dance and arts</ButtonLink></div></Card></div>
        <div className="grid-4"><Stat label="Enrolled courses" value={data.stats.enrolled} href="/student/learning" icon={<BookOpen size={18} aria-hidden />} /><Stat label="Completed courses" value={data.stats.completed} href="/student/learning?tab=completed" icon={<Award size={18} aria-hidden />} /><Stat label="Learning time" value={formatMinutes(data.stats.minutes)} href="/student/progress" icon={<Clock size={18} aria-hidden />} /><Stat label="Average quiz score" value={formatPercent(data.stats.averageQuiz)} href="/student/results" icon={<Target size={18} aria-hidden />} /></div>
        {!user!.classGroup && data.recommended.length > 0 && <section className="stack-md"><div className="spread"><h2>Recommended for you</h2><Link href="/student/explore" className="strong small">Explore all</Link></div><div className="course-grid">{data.recommended.map(course => <CourseCard key={course.id} course={course} base="/student/explore" />)}</div></section>}
        <div className="grid-main"><Card title="Recent activity"><RecentActivity items={data.recent.slice(0, 5)} /></Card><Card title="Achievements" action={<Link href="/student/achievements">View all</Link>}>{data.achievements.length ? <ul className="list">{data.achievements.map(item => <li key={item.code} className="list-item"><span className="icon-tile teal"><Trophy size={18} aria-hidden /></span><div className="grow"><div className="strong">{item.title}</div><div className="muted small">{item.requirement} · {formatDate(item.earnedAt)}</div></div></li>)}</ul> : <Empty compact icon={<Award size={20} />} title="Your first achievement is one lesson away" />}</Card></div>
      </>
    }}</Load></div>
}
