'use client'

import { SearchX } from 'lucide-react'
import type { Page } from '../lib/types'
import { studentGroups } from '../lib/models'
import { plural, useApi, useQuery } from '../lib/client'
import { Button, Empty, Load, Pagination, SearchField, SelectField, Skeleton } from './ui'
import { CourseCard, type CourseSummary } from './course'

export type Category = { id: string; name: string; description: string; courseCount: number; subjects: Array<{ id: string; name: string }> }
const filterNames = ['q', 'group', 'category', 'difficulty', 'duration', 'price', 'sort']

export function Catalog({ base = '/courses' }: { base?: string }) {
  const query = useQuery()
  const categories = useApi<{ categories: Category[] }>('categories')
  const params = new URLSearchParams([...filterNames, 'page'].flatMap(name => query.get(name) ? [[name, query.get(name)]] : []))
  const courses = useApi<Page<CourseSummary>>(`courses?${params}`)
  const filtered = filterNames.some(name => name !== 'sort' && query.get(name))
  const clear = () => query.set(Object.fromEntries(filterNames.map(name => [name, null])))
  const select = (name: string, label: string, placeholder: string, options: Array<{ value: string; label: string }>) => <SelectField label={label} placeholder={placeholder} options={options} value={query.get(name)} onChange={event => query.set({ [name]: event.target.value })} />
  return <div className="stack">
    <div className="card card-tight filters">
      <SearchField label="Search courses" placeholder="Search by title, topic or instructor" value={query.get('q')} onChange={value => query.set({ q: value })} />
      {select('group', 'Class', 'All classes', studentGroups.map(value => ({ value, label: value })))}
      {select('category', 'Category', 'All categories', (categories.data?.categories ?? []).map(item => ({ value: item.id, label: item.name })))}
      {select('difficulty', 'Difficulty', 'Any level', ['Beginner', 'Intermediate', 'Advanced'].map(value => ({ value, label: value })))}
      {select('duration', 'Duration', 'Any length', [{ value: 'short', label: 'Under 3 hours' }, { value: 'medium', label: '3 to 10 hours' }, { value: 'long', label: 'Over 10 hours' }])}
      {select('price', 'Price', 'Free and paid', [{ value: 'free', label: 'Free' }, { value: 'paid', label: 'Paid' }])}
      <SelectField label="Sort by" value={query.get('sort') || 'newest'} onChange={event => query.set({ sort: event.target.value })} options={[['newest', 'Newest'], ['popular', 'Most popular'], ['rating', 'Highest rated'], ['title', 'Title'], ['price-low', 'Price: low to high'], ['price-high', 'Price: high to low']].map(([value, label]) => ({ value, label }))} />
      {filtered && <Button variant="ghost" onClick={clear}>Clear filters</Button>}
    </div>
    <Load from={courses} skeleton={<div className="course-grid"><Skeleton height={400} count={6} /></div>}>{data => data.items.length ? <>
      <p className="muted" aria-live="polite">{plural(data.total, 'course')}</p>
      <div className="course-grid">{data.items.map(course => <CourseCard key={course.id} course={course} base={base} />)}</div>
      <Pagination {...data} onChange={page => { query.set({ page: String(page) }); window.scrollTo({ top: 0 }) }} />
    </> : <div className="card"><Empty icon={<SearchX size={20} />} title={filtered ? 'No courses match these filters' : 'No courses are published yet'} text={filtered ? 'Try a different search, or clear the filters to see everything.' : 'New courses will appear here as soon as they are published.'}>{filtered && <Button variant="secondary" onClick={clear}>Clear filters</Button>}</Empty></div>}</Load>
  </div>
}
