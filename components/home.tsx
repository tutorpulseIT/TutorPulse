'use client'
/* eslint-disable @next/next/no-img-element -- static screenshots need no image service */

import { useState } from 'react'
import Form from 'next/form'
import Link from 'next/link'
import { Check, GraduationCap, HeartHandshake, Presentation, Search } from 'lucide-react'
import type { Page } from '../lib/types'
import { plural, useApi } from '../lib/client'
import { Avatar, Button, ButtonLink, Empty, Load, Skeleton } from './ui'
import { CourseCard, categoryIcon, type CourseSummary } from './course'
import type { Category } from './catalog'

export function HomeCourses() {
  const [category, setCategory] = useState('')
  const categories = useApi<{ categories: Category[] }>('categories')
  const courses = useApi<Page<CourseSummary>>(`courses?pageSize=6${category ? `&category=${category}` : ''}`)
  const filled = categories.data?.categories.filter(item => item.courseCount) ?? []
  return <div className="stack">{filled.length > 1 && <div className="chips" role="group" aria-label="Show courses in">{[{ id: '', name: 'All' }, ...filled].map(item => <button key={item.id} type="button" className="chip" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</button>)}</div>}
    <Load from={courses} skeleton={<div className="course-grid"><Skeleton height={380} count={3} /></div>}>{data => data.items.length ? <div className="course-grid">{data.items.slice(0, data.items.length > 3 ? 3 * Math.floor(data.items.length / 3) : 3).map(course => <CourseCard key={course.id} course={course} />)}</div> : <div className="card"><Empty title="The first courses are on their way" text="Published courses will be featured here." /></div>}</Load></div>
}
export function HeroSearch() {
  const { data } = useApi<{ categories: Category[] }>('categories')
  const popular = [...(data?.categories ?? [])].filter(item => item.courseCount).sort((a, b) => b.courseCount - a.courseCount).slice(0, 4)
  return <div className="hero-search"><Form action="/courses" role="search"><Search size={20} aria-hidden /><input className="input" type="search" name="q" aria-label="Search courses" placeholder="What do you want to learn?" /><Button type="submit" size="lg">Search</Button></Form>
    <div className="chips">{popular.map(item => <Link key={item.id} className="chip" href={`/courses?category=${item.id}`}>{item.name}</Link>)}</div></div>
}
const roles = [
  { icon: GraduationCap, name: 'Student', tab: 'I want to learn', title: 'Know what to do next', items: ['Continue from the lesson you left', 'See assignments and quizzes in one list, soonest first', 'Keep notes and bookmarks beside each lesson', 'Earn a certificate anyone can verify'] },
  { icon: Presentation, name: 'Teacher', tab: 'I want to teach', title: 'Spend your time on teaching', items: ['Build courses step by step and save drafts', 'Set assignments, and quizzes that mark themselves', 'Grade work and return written feedback', 'See which students need support'] },
  { icon: HeartHandshake, name: 'Parent', tab: 'I support a child', title: 'Stay close to their progress', items: ['Follow several children from one account', 'See progress, deadlines and grades', 'Message a child’s teachers directly', 'Create accounts for younger children without email'] },
]
export function RolePicker() {
  const [name, setName] = useState('Student')
  const role = roles.find(item => item.name === name)!
  return <div className="roles"><div className="stack"><div className="role-tabs" role="group" aria-label="What brings you here">{roles.map(item => <button key={item.name} type="button" aria-pressed={item.name === name} onClick={() => setName(item.name)}><item.icon size={20} aria-hidden />{item.tab}</button>)}</div>
    <div className="stack-md" aria-live="polite"><h3>{role.title}</h3><ul className="ticks">{role.items.map(text => <li key={text}><Check size={18} aria-hidden /><span>{text}</span></li>)}</ul><div><ButtonLink href={`/register?role=${name}`} size="lg">Join as a {name.toLowerCase()}</ButtonLink></div></div></div>
    <img className="shot" src={`/home/${name.toLowerCase()}.jpg`} width={1280} height={860} loading="lazy" alt={`The ${name.toLowerCase()} dashboard in TutorPulse, shown with a sample account`} /></div>
}
export function HomeCategories() {
  const categories = useApi<{ categories: Category[] }>('categories')
  return <Load from={categories} skeleton={<div className="grid-3"><Skeleton height={76} count={6} /></div>}>{data => <div className="grid-3" style={{ gap: 16 }}>{data.categories.map(item => <Link key={item.id} className="card category-tile" href={`/courses?category=${item.id}`}><span className="icon-tile">{categoryIcon(item.name)}</span><span><strong>{item.name}</strong><span className="muted small" style={{ display: 'block' }}>{item.courseCount ? plural(item.courseCount, 'course') : 'No courses yet'}</span></span></Link>)}</div>}</Load>
}
export function HomeInstructors() {
  const { data } = useApi<{ instructors: Array<{ id: string; name: string; avatarFileId: string | null; biography: string; subjects: string[]; courseCount: number }> }>('instructors')
  if (!data?.instructors.length) return null
  return <section className="section" style={{ paddingTop: 0 }}><div className="container"><div className="section-head"><div><h2>Meet our instructors</h2></div></div><div className="grid-3">{data.instructors.map(person => <article key={person.id} className="card stack-md"><div className="row-tight"><Avatar name={person.name} fileId={person.avatarFileId} size={48} /><div><h3>{person.name}</h3><span className="muted small">{plural(person.courseCount, 'published course')}</span></div></div><p className="muted">{person.biography.length > 180 ? `${person.biography.slice(0, 177)}…` : person.biography}</p></article>)}</div></div></section>
}
