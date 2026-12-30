'use client'

import { Music } from 'lucide-react'
import type { Page } from '../../../lib/types'
import { ClassPicker, useMyClass } from '../../../components/class-picker'
import { useApi, useQuery } from '../../../lib/client'
import { CourseCard, type CourseSummary } from '../../../components/course'
import { Empty, Load, PageHead, Pagination } from '../../../components/ui'

export default function ActivitiesPage() {
  const query = useQuery()
  const mine = useMyClass()
  const group = mine.group
  const category = query.get('category')
  const categories = useApi<{ categories: Array<{ id: string; name: string; extracurricular: boolean }> }>('categories')
  const courses = useApi<Page<CourseSummary>>(!mine.ready ? null : `courses?${new URLSearchParams({ kind: 'activity', ...(group && { group }), ...(category && { category }), ...(query.get('page') && { page: query.get('page') }) })}`)
  return <div className="stack"><PageHead title="Activities" text="Music, dance, arts and more. Each one you complete earns credits and a certificate." />
    <div className="chips" role="group" aria-label="Activity type">{[{ id: '', name: 'All activities' }, ...(categories.data?.categories ?? []).filter(item => item.extracurricular)].map(item => <button type="button" key={item.id} className="chip" aria-pressed={category === item.id} onClick={() => query.set({ category: item.id || null, page: null })}>{item.name}</button>)}</div>
    <ClassPicker mine={mine} />
    <Load from={courses}>{data => data.items.length ? <><div className="course-grid">{data.items.map(course => <CourseCard key={course.id} course={course} base="/student/explore" />)}</div><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <div className="card"><Empty icon={<Music size={20} />} title="No activities here yet" text={group || category ? 'Try another activity type or class.' : 'Activities will appear here once they are published.'} /></div>}</Load></div>
}
