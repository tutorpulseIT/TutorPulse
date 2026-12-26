'use client'

import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowRight, Award, BookOpen, CalendarDays, Check, ChevronRight, Clock3, ClipboardList, GraduationCap, Play, RefreshCw, Target } from 'lucide-react'
import { backendRequest, type AuthUser } from './api'

type DashboardCourse = {
  id: string
  title: string
  description: string
  instructor: string
  progress: number
  completedLessons: number
  totalLessons: number
  currentModule: string | null
  lastAccessedLesson: string | null
  lastAccessedAt: string | null
  enrolled: boolean
}
type DashboardData = {
  stats: { enrolledCourses: number; completedCourses: number; learningHours: number; averageScore: number | null }
  activeCourses: DashboardCourse[]
  recommendedCourses: DashboardCourse[]
  weeklyActivity: Array<{ day: string; date: string; hours: number }>
  upcomingTasks: Array<{ id: string; title: string; courseName: string; deadline: string | null; status: string }>
  learningGoal: { targetHours: number; completedHours: number; remainingHours: number }
  achievements: Array<{ id: string; title: string; description: string; earnedAt: string | null }>
  recentActivity: Array<{ id: string; title: string; detail: string; occurredAt: string | null; type: string }>
}

const emptyDashboard: DashboardData = {
  stats: { enrolledCourses: 0, completedCourses: 0, learningHours: 0, averageScore: null },
  activeCourses: [], recommendedCourses: [],
  weeklyActivity: [], upcomingTasks: [],
  learningGoal: { targetHours: 0, completedHours: 0, remainingHours: 0 },
  achievements: [], recentActivity: [],
}

function formatDate(value: string | null, fallback = 'Not scheduled') {
  if (!value) return fallback
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function StudentDashboard({ user, authToken, onNavigate }: { user: AuthUser | null; authToken: string; onNavigate: (label: string) => void }) {
  const [data, setData] = useState<DashboardData>(emptyDashboard)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const displayName = user?.name?.trim() || 'Learner'
  const firstName = displayName.split(/\s+/)[0]
  const today = new Date()
  const dateLabel = today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  useEffect(() => {
    let cancelled = false
    backendRequest<DashboardData>('/student/dashboard', {}, authToken)
      .then(result => { if (!cancelled) setData(result) })
      .catch(requestError => { if (!cancelled) { setData(emptyDashboard); setError(requestError instanceof Error ? requestError.message : 'Unable to load your learning dashboard.') } })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [authToken, retryKey])

  const featuredCourse = data.activeCourses[0] || null
  const maxActivity = Math.max(...data.weeklyActivity.map(item => item.hours), 1)
  const goalPercent = data.learningGoal.targetHours > 0 ? Math.min(100, Math.round((data.learningGoal.completedHours / data.learningGoal.targetHours) * 100)) : 0
  const hasActivity = data.weeklyActivity.some(item => item.hours > 0)
  const stats = useMemo(() => [
    { label: 'Enrolled courses', value: data.stats.enrolledCourses, icon: BookOpen, tone: 'violet', detail: data.stats.enrolledCourses ? 'Active in your plan' : 'Start with a course' },
    { label: 'Completed courses', value: data.stats.completedCourses, icon: Check, tone: 'green', detail: data.stats.completedCourses ? 'Milestones reached' : 'Complete your first course' },
    { label: 'Learning hours', value: data.stats.learningHours, icon: Clock3, tone: 'orange', detail: 'Recorded learning time' },
    { label: 'Average assessment score', value: data.stats.averageScore === null ? '—' : `${data.stats.averageScore}%`, icon: Activity, tone: 'blue', detail: data.stats.averageScore === null ? 'No assessments yet' : 'Across completed attempts' },
  ], [data.stats])

  if (loading) return <DashboardSkeleton />

  return <div className="student-dashboard">
    <section className="student-welcome"><div><span className="student-eyebrow"><SparkleIcon/> YOUR LEARNING SPACE</span><h1>Good morning, {firstName}.</h1><p>{data.activeCourses.length ? 'Keep your momentum going with one focused learning session today.' : 'Choose a course, set a small goal and make today a meaningful learning day.'}</p></div><div className="student-date"><CalendarDays size={16}/><span>{dateLabel}</span></div></section>
    {error && <div className="student-error" role="alert"><span>{error}</span><button onClick={() => { setLoading(true); setError(''); setRetryKey(value => value + 1) }}><RefreshCw size={15}/> Try again</button></div>}

    <section className="student-stat-grid" aria-label="Learning statistics">{stats.map(stat => { const Icon = stat.icon; return <article className="student-stat-card" key={stat.label}><span className={`student-stat-icon ${stat.tone}`}><Icon size={19}/></span><span className="student-stat-label">{stat.label}</span><strong>{stat.value}</strong><small>{stat.detail}</small></article> })}</section>

    <section className="student-dashboard-grid student-feature-row">
      <article className="student-featured-card"><div className="student-section-heading"><div><span className="student-kicker">CONTINUE LEARNING</span><h2>Pick up where you left off</h2></div></div>{featuredCourse ? <><div className="student-featured-course"><div className="student-course-art violet"><GraduationCap size={34}/><span>{featuredCourse.title.slice(0, 1)}</span></div><div className="student-featured-copy"><span className="student-course-overline">{featuredCourse.instructor}</span><h3>{featuredCourse.title}</h3><p>{featuredCourse.currentModule || featuredCourse.lastAccessedLesson || 'Ready for your first lesson'}</p><div className="student-progress-line"><span><i style={{ width: `${featuredCourse.progress}%` }}/></span><b>{featuredCourse.progress}%</b></div><small>{featuredCourse.lastAccessedLesson ? `Last accessed: ${featuredCourse.lastAccessedLesson}` : 'No lesson started yet'}</small></div></div><button className="student-primary-button" onClick={() => onNavigate('My Learning')}><Play size={15} fill="currentColor"/>{featuredCourse.lastAccessedLesson ? 'Continue learning' : 'Start learning'}<ArrowRight size={15}/></button></> : <EmptyState icon={<BookOpen size={22}/>} title="Your learning plan is waiting" text="Explore the catalog and enroll in a course to see your next lesson here." action="Explore courses" onAction={() => onNavigate('Explore Courses')} />}</article>
      <article className="student-goal-card"><div className="student-section-heading"><div><span className="student-kicker">LEARNING GOAL</span><h2>This week</h2></div><Target size={19}/></div><div className="student-goal-ring" style={{ '--goal-progress': `${goalPercent * 3.6}deg` } as React.CSSProperties}><div><strong>{goalPercent}%</strong><small>complete</small></div></div><p>{data.learningGoal.targetHours ? `${data.learningGoal.completedHours} of ${data.learningGoal.targetHours} hours completed.` : 'A weekly goal will appear when learning time is recorded.'}</p>{data.learningGoal.targetHours > 0 && <div className="student-goal-remaining"><span>Remaining</span><b>{data.learningGoal.remainingHours} hrs</b></div>}</article>
    </section>

    <section className="student-section-block"><div className="student-section-heading student-heading-row"><div><span className="student-kicker">MY ACTIVE COURSES</span><h2>Keep building your skills</h2></div><button className="student-text-button" onClick={() => onNavigate('My Learning')}>View all <ArrowRight size={15}/></button></div>{data.activeCourses.length ? <div className="student-course-grid">{data.activeCourses.map(course => <CourseCard course={course} key={course.id} onContinue={() => onNavigate('My Learning')} />)}</div> : <EmptyState icon={<GraduationCap size={22}/>} title="No active courses yet" text="Your enrolled courses will appear here with progress and next steps." action="Explore courses" onAction={() => onNavigate('Explore Courses')} />}</section>

    <section className="student-dashboard-grid student-mid-grid"><article className="student-panel"><div className="student-section-heading student-heading-row"><div><span className="student-kicker">WEEKLY LEARNING ACTIVITY</span><h2>Your rhythm this week</h2></div><Activity size={18}/></div>{hasActivity ? <div className="student-chart" aria-label="Learning activity over the last seven days">{data.weeklyActivity.map(item => <div className="student-chart-day" key={item.date}><div className="student-bar-wrap"><span className="student-bar" style={{ height: `${Math.max(7, (item.hours / maxActivity) * 100)}%` }}><b>{item.hours.toFixed(1)}h</b></span></div><strong>{item.day}</strong><small>{item.date}</small></div>)}</div> : <EmptyState icon={<Activity size={21}/>} title="Activity will build here" text="Complete a lesson or study session to see your weekly rhythm." />}</article><article className="student-panel"><div className="student-section-heading student-heading-row"><div><span className="student-kicker">UPCOMING TASKS</span><h2>What needs your attention</h2></div><button className="student-icon-button" aria-label="Open assignments" onClick={() => onNavigate('Assignments')}><ChevronRight size={17}/></button></div>{data.upcomingTasks.length ? <div className="student-task-list">{data.upcomingTasks.map(task => <button className="student-task-row" key={task.id} onClick={() => onNavigate('Assignments')}><span className="student-task-icon"><ClipboardList size={16}/></span><span><b>{task.title}</b><small>{task.courseName} · {formatDate(task.deadline)}</small></span><em className={`task-status ${task.status.toLowerCase()}`}>{task.status}</em><ChevronRight size={15}/></button>)}</div> : <EmptyState icon={<ClipboardList size={21}/>} title="No upcoming tasks" text="Assignments and deadlines will appear here when they are available." action="Open assignments" onAction={() => onNavigate('Assignments')} />}</article></section>

    <section className="student-section-block"><div className="student-section-heading student-heading-row"><div><span className="student-kicker">RECOMMENDED COURSES</span><h2>Explore your next subject</h2></div><button className="student-text-button" onClick={() => onNavigate('Explore Courses')}>Browse catalog <ArrowRight size={15}/></button></div>{data.recommendedCourses.length ? <div className="student-course-grid student-recommended-grid">{data.recommendedCourses.slice(0, 3).map(course => <CourseCard course={course} key={course.id} onContinue={() => onNavigate('Explore Courses')} recommended />)}</div> : <EmptyState icon={<BookOpen size={22}/>} title="More courses are on the way" text="The catalog will show recommendations as approved courses become available." action="Open catalog" onAction={() => onNavigate('Explore Courses')} />}</section>

    <section className="student-dashboard-grid student-bottom-grid"><article className="student-panel"><div className="student-section-heading student-heading-row"><div><span className="student-kicker">ACHIEVEMENTS</span><h2>Celebrate your milestones</h2></div><Award size={18}/></div>{data.achievements.length ? <div className="student-achievement-list">{data.achievements.map(achievement => <div key={achievement.id}><span><Award size={17}/></span><b>{achievement.title}<small>{achievement.description}</small></b><time>{formatDate(achievement.earnedAt)}</time></div>)}</div> : <EmptyState icon={<Award size={21}/>} title="Your first badge is ahead" text="Complete learning milestones to collect achievements." action="View progress" onAction={() => onNavigate('Progress & Analytics')} />}</article><article className="student-panel"><div className="student-section-heading student-heading-row"><div><span className="student-kicker">RECENT ACTIVITY</span><h2>Your latest progress</h2></div><button className="student-text-button" onClick={() => onNavigate('Progress & Analytics')}>View all <ArrowRight size={15}/></button></div>{data.recentActivity.length ? <div className="student-activity-list">{data.recentActivity.map(activity => <div key={activity.id}><span className="student-activity-dot"><Activity size={13}/></span><span><b>{activity.title}</b><small>{activity.detail}</small></span><time>{formatDate(activity.occurredAt)}</time></div>)}</div> : <EmptyState icon={<Activity size={21}/>} title="No recent activity" text="Your completed lessons, quiz attempts and course activity will appear here." />}</article></section>
  </div>
}

function CourseCard({ course, onContinue, recommended = false }: { course: DashboardCourse; onContinue: () => void; recommended?: boolean }) { return <article className="student-course-card"><div className={`student-course-art ${recommended ? 'teal' : 'blue'}`}><BookOpen size={28}/><span>{course.title.slice(0, 1)}</span><small>{recommended ? 'Recommended' : 'In progress'}</small></div><div className="student-course-body"><span className="student-course-overline">{course.instructor}</span><h3>{course.title}</h3><p>{course.description || 'Build practical knowledge through guided learning.'}</p>{recommended ? <div className="student-course-meta"><span>Available to enroll</span></div> : <><div className="student-progress-line"><span><i style={{ width: `${course.progress}%` }}/></span><b>{course.progress}%</b></div><div className="student-course-meta"><span>{course.completedLessons} completed</span><span>{course.totalLessons ? `${course.totalLessons} lessons` : 'Lessons coming soon'}</span></div></>}<button className="student-course-button" onClick={onContinue}>{recommended ? 'View course' : course.lastAccessedLesson ? 'Continue learning' : 'Start learning'} <ArrowRight size={15}/></button></div></article> }
function EmptyState({ icon, title, text, action, onAction }: { icon: React.ReactNode; title: string; text: string; action?: string; onAction?: () => void }) { return <div className="student-empty-state"><span>{icon}</span><h3>{title}</h3><p>{text}</p>{action && onAction && <button className="student-text-button" onClick={onAction}>{action} <ArrowRight size={15}/></button>}</div> }
function DashboardSkeleton() { return <div className="student-dashboard student-dashboard-loading" aria-label="Loading student dashboard"><div className="student-skeleton student-skeleton-welcome"/><div className="student-stat-grid">{[1, 2, 3, 4].map(item => <div className="student-skeleton student-skeleton-stat" key={item}/>)}</div><div className="student-dashboard-grid"><div className="student-skeleton student-skeleton-feature"/><div className="student-skeleton student-skeleton-feature"/></div><div className="student-skeleton student-skeleton-section"/></div> }
function SparkleIcon() { return <span aria-hidden="true">✦</span> }
