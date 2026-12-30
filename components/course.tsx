'use client'
/* eslint-disable @next/next/no-img-element -- thumbnails come from the file API */

import { useSession } from './session'
import { eligibleFor } from '../lib/models'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Award, BookOpen, Calculator, ChevronRight, Clock, Code2, Dumbbell, Music, PersonStanding, FileText, FlaskConical, Layers, Link2, Palette, PlayCircle, Signal, Sprout, Users } from 'lucide-react'
import { fileUrl, formatMinutes, formatPrice, plural } from '../lib/client'
import { Badge, ButtonLink, Stars } from './ui'

export type CourseSummary = { id: string; title: string; description: string; difficulty: string | null; durationMinutes: number | null; priceCents: number; thumbnailFileId: string | null; credits: number; studentGroup: string; extracurricular: boolean; category: string | null; instructor: string | null; lessonCount: number; enrollmentCount: number; rating: number | null; reviewCount: number }
export type LessonOutline = { id: string; title: string; description?: string; contentType: string; durationMinutes: number | null; completed?: boolean; locked?: boolean }
export type ModuleOutline = { id: string; title: string; description: string; lessons: LessonOutline[] }

export function categoryIcon(name: string | null, size = 22) {
  const text = (name ?? '').toLowerCase()
  const Icon = /math/.test(text) ? Calculator : /computer|cod|program/.test(text) ? Code2 : /scien/.test(text) ? FlaskConical : /music/.test(text) ? Music : /dance/.test(text) ? PersonStanding : /art|design/.test(text) ? Palette : /sport|yoga/.test(text) ? Dumbbell : /life|skill/.test(text) ? Sprout : BookOpen
  return <Icon size={size} aria-hidden />
}
export function Cover({ title, category, fileId, children }: { title: string; category: string | null; fileId: string | null; children?: ReactNode }) {
  const tone = [...(category ?? title)].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 4
  return <div className={`cover t${tone}`}>{fileId ? <img src={fileUrl(fileId)} alt="" loading="lazy" /> : categoryIcon(category, 44)}{children}</div>
}
export function CourseMeta({ course }: { course: Pick<CourseSummary, 'difficulty' | 'durationMinutes' | 'lessonCount' | 'enrollmentCount' | 'credits' | 'studentGroup'> }) {
  return <div className="meta"><span className="credits"><Award size={14} aria-hidden />{plural(course.credits, 'credit')}</span>{course.studentGroup !== 'All' && <span>{course.studentGroup}</span>}{course.difficulty && <span><Signal size={14} aria-hidden />{course.difficulty}</span>}{course.durationMinutes && <span><Clock size={14} aria-hidden />{formatMinutes(course.durationMinutes)}</span>}<span><Layers size={14} aria-hidden />{course.lessonCount ? plural(course.lessonCount, 'lesson') : 'Lessons coming soon'}</span>{course.enrollmentCount > 0 && <span><Users size={14} aria-hidden />{plural(course.enrollmentCount, 'learner')}</span>}</div>
}
export function CourseCard({ course, base = '/courses' }: { course: CourseSummary; base?: string }) {
  const { user } = useSession()
  const blocked = user?.role === 'Student' && !eligibleFor(course.studentGroup, user.classGroup)
  return <article className="course-card"><Cover title={course.title} category={course.category} fileId={course.thumbnailFileId}>{course.category && <Badge plain>{course.category}</Badge>}</Cover><div className="body"><h3><Link href={`${base}/${course.id}`}>{course.title}</Link></h3><p className="desc">{course.description}</p>{course.instructor && <span className="small">By <b>{course.instructor}</b></span>}<div className="foot"><CourseMeta course={course} />{course.rating !== null && <span className="row-tight small"><Stars value={course.rating} />{course.rating} ({course.reviewCount})</span>}{blocked && <div><Badge tone="warning">Not eligible: {course.studentGroup} only</Badge></div>}<div className="spread"><strong>{formatPrice(course.priceCents)}</strong><ButtonLink href={`${base}/${course.id}`} variant="secondary" size="sm">View course</ButtonLink></div></div></div></article>
}
export function LessonIcon({ type, size = 16 }: { type: string; size?: number }) {
  const Icon = type === 'video' ? PlayCircle : type === 'link' ? Link2 : type === 'document' ? FileText : BookOpen
  return <Icon size={size} aria-hidden />
}
export function Curriculum({ modules, lesson, openId }: { modules: ModuleOutline[]; lesson?: (lesson: LessonOutline) => ReactNode; openId?: string }) {
  return <div className="curriculum">{modules.map((module, index) => <details key={module.id} open={openId ? module.id === openId : index === 0}><summary><ChevronRight size={18} aria-hidden /><span className="grow">{module.title}</span><span className="muted small nowrap">{module.lessons.some(item => item.completed !== undefined) ? `${module.lessons.filter(item => item.completed).length}/${module.lessons.length}` : plural(module.lessons.length, 'lesson')}</span></summary>{module.description && <p className="muted small" style={{ padding: '0 16px 12px 46px' }}>{module.description}</p>}<ul className="lessons">{module.lessons.map(item => <li key={item.id}>{lesson ? lesson(item) : <div className="lesson-link"><LessonIcon type={item.contentType} /><span className="grow">{item.title}</span>{item.durationMinutes && <span className="muted small">{formatMinutes(item.durationMinutes)}</span>}</div>}</li>)}</ul></details>)}</div>
}
