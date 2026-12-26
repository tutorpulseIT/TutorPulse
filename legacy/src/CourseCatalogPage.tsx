'use client'

import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Check, ChevronDown, Clock3, Grid2X2, Heart, List, Search, SlidersHorizontal, Star, Users, X } from 'lucide-react'
import { backendRequest } from './api'

type CatalogCourse = {
  id: string
  title: string
  description: string
  instructor: string
  category: string
  difficulty: string
  duration: string
  lessons: number | null
  rating: number | null
  priceCents: number
  courseType: string
}
type ApiCourse = { id: string; title: string; description: string; priceCents?: number; teacherName?: string; category?: string; level?: string; duration?: string; lessonCount?: number; rating?: number; courseType?: string }

const PAGE_SIZE = 8
const difficultyOptions = ['All levels', 'Beginner', 'Intermediate', 'Advanced', 'Not specified']
const durationOptions = ['Any duration', 'Under 6 weeks', '6–10 weeks', 'Over 10 weeks', 'Not specified']
const typeOptions = ['All types', 'Free', 'Paid']
const ratingOptions = ['Any rating', '4.5 and above', '4.0 and above', 'Rating available']

export default function CourseCatalogPage({ authToken, enrolledCourses = [], onEnroll, onBack }: { authToken: string; enrolledCourses?: string[]; onEnroll?: (name: string) => void; onBack: () => void }) {
  const [courses, setCourses] = useState<CatalogCourse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All categories')
  const [difficulty, setDifficulty] = useState('All levels')
  const [duration, setDuration] = useState('Any duration')
  const [courseType, setCourseType] = useState('All types')
  const [rating, setRating] = useState('Any rating')
  const [sort, setSort] = useState('Relevance')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState<CatalogCourse | null>(null)
  const [saved, setSaved] = useState<string[]>([])
  const [enrolling, setEnrolling] = useState(false)
  const [enrollError, setEnrollError] = useState('')

  const loadCourses = () => {
    setLoading(true); setError('')
    backendRequest<{ courses: ApiCourse[] }>('/courses')
      .then(result => setCourses(result.courses.map(course => ({
        id: course.id,
        title: course.title,
        description: course.description || 'Course details will be available soon.',
        instructor: course.teacherName || 'Instructor not specified',
        category: course.category || 'Other',
        difficulty: course.level || 'Not specified',
        duration: course.duration || 'Not specified',
        lessons: typeof course.lessonCount === 'number' ? course.lessonCount : null,
        rating: typeof course.rating === 'number' ? course.rating : null,
        priceCents: course.priceCents || 0,
        courseType: course.courseType || (course.priceCents ? 'Paid' : 'Free'),
      }))))
      .catch(requestError => setError(requestError instanceof Error ? requestError.message : 'Unable to load the course catalog.'))
      .finally(() => setLoading(false))
  }
  useEffect(() => { loadCourses() }, [])

  const categories = useMemo(() => ['All categories', ...Array.from(new Set(courses.map(course => course.category).filter(Boolean))).sort()], [courses])
  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    let items = courses.filter(course => {
      const matchesQuery = !normalizedQuery || `${course.title} ${course.description} ${course.instructor} ${course.category}`.toLowerCase().includes(normalizedQuery)
      const matchesCategory = category === 'All categories' || course.category === category
      const matchesDifficulty = difficulty === 'All levels' || course.difficulty === difficulty
      const matchesDuration = duration === 'Any duration' || (duration === 'Not specified' && course.duration === 'Not specified') || (duration === 'Under 6 weeks' && /^([1-5])\s/.test(course.duration)) || (duration === '6–10 weeks' && /^(6|7|8|9|10)\s/.test(course.duration)) || (duration === 'Over 10 weeks' && /^(1[1-9]|[2-9]\d)\s/.test(course.duration))
      const matchesType = courseType === 'All types' || course.courseType === courseType
      const matchesRating = rating === 'Any rating' || (rating === 'Rating available' && course.rating !== null) || (rating === '4.5 and above' && course.rating !== null && course.rating >= 4.5) || (rating === '4.0 and above' && course.rating !== null && course.rating >= 4)
      return matchesQuery && matchesCategory && matchesDifficulty && matchesDuration && matchesType && matchesRating
    })
    if (sort === 'Title') items = [...items].sort((a, b) => a.title.localeCompare(b.title))
    if (sort === 'Price: low to high') items = [...items].sort((a, b) => a.priceCents - b.priceCents)
    if (sort === 'Price: high to low') items = [...items].sort((a, b) => b.priceCents - a.priceCents)
    if (sort === 'Highest rated') items = [...items].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))
    return items
  }, [courses, query, category, difficulty, duration, courseType, rating, sort])
  const visibleCourses = filtered.slice(0, visibleCount)
  const hasFilters = Boolean(query || category !== 'All categories' || difficulty !== 'All levels' || duration !== 'Any duration' || courseType !== 'All types' || rating !== 'Any rating')
  const clearFilters = () => { setQuery(''); setCategory('All categories'); setDifficulty('All levels'); setDuration('Any duration'); setCourseType('All types'); setRating('Any rating'); setVisibleCount(PAGE_SIZE) }
  const isEnrolled = (course: CatalogCourse) => enrolledCourses.includes(course.title)
  const enroll = async () => {
    if (!selected || !authToken || isEnrolled(selected)) return
    setEnrolling(true); setEnrollError('')
    try { await backendRequest('/enrollments', { method: 'POST', body: JSON.stringify({ courseId: selected.id }) }, authToken); onEnroll?.(selected.title); setSelected(null) }
    catch (requestError) { setEnrollError(requestError instanceof Error ? requestError.message : 'Unable to enroll in this course.') }
    finally { setEnrolling(false) }
  }

  return <div className="catalog-page-premium">
    <button className="catalog-back-button" onClick={onBack}>← Back to dashboard</button>
    <header className="catalog-header"><div><span className="catalog-eyebrow">LEARNING CATALOG</span><h1>Explore courses</h1><p>Find a course that matches your curiosity, goals and pace.</p></div><div className="catalog-header-mark"><BookOpen size={28}/><span>Learn at<br/>your pace</span></div></header>
    <div className="catalog-search-row"><label className="catalog-search-premium"><Search size={18}/><input value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(PAGE_SIZE) }} placeholder="Search courses, subjects or instructors" aria-label="Search courses"/>{query && <button aria-label="Clear course search" onClick={() => setQuery('')}><X size={15}/></button>}</label><select className="catalog-sort" value={sort} onChange={event => setSort(event.target.value)} aria-label="Sort courses"><option>Relevance</option><option>Title</option><option>Highest rated</option><option>Price: low to high</option><option>Price: high to low</option></select></div>
    <nav className="catalog-category-nav" aria-label="Course categories">{categories.map(item => <button key={item} className={category === item ? 'active' : ''} onClick={() => { setCategory(item); setVisibleCount(PAGE_SIZE) }}>{item}</button>)}</nav>
    <div className="catalog-layout"><aside className="catalog-filter-sidebar"><div className="catalog-filter-title"><span><SlidersHorizontal size={16}/> Filters</span>{hasFilters && <button onClick={clearFilters}>Clear all</button>}</div><FilterSelect label="Category" value={category} options={categories} onChange={setCategory}/><FilterSelect label="Difficulty" value={difficulty} options={difficultyOptions} onChange={setDifficulty}/><FilterSelect label="Duration" value={duration} options={durationOptions} onChange={setDuration}/><FilterSelect label="Course type" value={courseType} options={typeOptions} onChange={setCourseType}/><FilterSelect label="Rating" value={rating} options={ratingOptions} onChange={setRating}/></aside><main className="catalog-results-area"><div className="catalog-results-toolbar"><div><strong>{loading ? 'Loading courses…' : `${filtered.length} ${filtered.length === 1 ? 'course' : 'courses'}`}</strong><span>{hasFilters ? ' matching your filters' : ' available to explore'}</span></div><div className="catalog-view-toggle" role="group" aria-label="Course view"><button className={view === 'grid' ? 'active' : ''} aria-label="Grid view" onClick={() => setView('grid')}><Grid2X2 size={16}/></button><button className={view === 'list' ? 'active' : ''} aria-label="List view" onClick={() => setView('list')}><List size={17}/></button></div></div>{loading ? <CatalogSkeleton view={view}/> : error ? <CatalogState icon={<BookOpen size={24}/>} title="We could not load the catalog" text={error} action="Try again" onAction={loadCourses}/> : !courses.length ? <CatalogState icon={<BookOpen size={24}/>} title="The catalog is empty" text="Approved courses will appear here when they are published."/> : !filtered.length ? <CatalogState icon={<Search size={24}/>} title="No courses match those filters" text="Try a different search or clear some filters." action="Clear all filters" onAction={clearFilters}/> : <><div className={`catalog-course-grid-premium ${view === 'list' ? 'list-view' : ''}`}>{visibleCourses.map(course => <CourseCard key={course.id} course={course} enrolled={isEnrolled(course)} saved={saved.includes(course.id)} onSave={() => setSaved(current => current.includes(course.id) ? current.filter(id => id !== course.id) : [...current, course.id])} onDetails={() => { setSelected(course); setEnrollError('') }}/>)}</div>{visibleCount < filtered.length && <button className="catalog-load-more" onClick={() => setVisibleCount(count => count + PAGE_SIZE)}>Load more courses <ChevronDown size={16}/></button>}</>}</main></div>
    {selected && <div className="catalog-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null) }}><section className="catalog-detail-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-course-title"><button className="catalog-modal-close" aria-label="Close course details" onClick={() => setSelected(null)}><X size={18}/></button><div className="catalog-detail-art"><BookOpen size={33}/><span>{selected.category}</span></div><span className="catalog-eyebrow">{selected.category}</span><h2 id="catalog-course-title">{selected.title}</h2><p>{selected.description}</p><div className="catalog-detail-facts"><Fact label="Instructor" value={selected.instructor} icon={<Users size={16}/>} /><Fact label="Difficulty" value={selected.difficulty} icon={<TargetIcon />} /><Fact label="Duration" value={selected.duration} icon={<Clock3 size={16}/>} /><Fact label="Lessons" value={selected.lessons === null ? 'Not specified' : String(selected.lessons)} icon={<BookOpen size={16}/>} /></div>{enrollError && <p className="catalog-modal-error" role="alert">{enrollError}</p>}<button className="catalog-enroll-button" disabled={enrolling || isEnrolled(selected)} onClick={enroll}>{isEnrolled(selected) ? <><Check size={16}/> Enrolled</> : enrolling ? 'Enrolling…' : 'Enroll in this course'}</button></section></div>}
  </div>
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) { return <label className="catalog-filter-control"><span>{label}</span><select value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select><ChevronDown size={14}/></label> }
function CourseCard({ course, enrolled, saved, onSave, onDetails }: { course: CatalogCourse; enrolled: boolean; saved: boolean; onSave: () => void; onDetails: () => void }) { return <article className="catalog-course-card-premium"><div className="catalog-card-art"><span><BookOpen size={27}/></span><small>{course.category}</small><b>{course.title.slice(0, 1)}</b></div><div className="catalog-card-content"><div className="catalog-card-topline"><span>{course.courseType}</span>{enrolled && <em><Check size={12}/> Enrolled</em>}</div><h2>{course.title}</h2><p>{course.description}</p><div className="catalog-card-instructor"><span>{course.instructor.slice(0, 2).toUpperCase()}</span><b>{course.instructor}</b></div><div className="catalog-card-meta"><span>{course.difficulty}</span><span><Clock3 size={13}/> {course.duration}</span><span>{course.lessons === null ? 'Lessons n/a' : `${course.lessons} lessons`}</span></div><div className="catalog-card-foot-premium"><span>{course.rating === null ? 'Rating not available' : <><Star size={13} fill="currentColor"/> {course.rating.toFixed(1)}</>}</span><div><button className={`catalog-save-button ${saved ? 'saved' : ''}`} aria-label={`${saved ? 'Remove from' : 'Save to'} bookmarks: ${course.title}`} onClick={onSave}><Heart size={16} fill={saved ? 'currentColor' : 'none'}/></button><button className="catalog-details-button" onClick={onDetails}>View details</button></div></div></div></article> }
function Fact({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) { return <div><span>{icon}</span><small>{label}</small><b>{value}</b></div> }
function CatalogState({ icon, title, text, action, onAction }: { icon: React.ReactNode; title: string; text: string; action?: string; onAction?: () => void }) { return <div className="catalog-state"><span>{icon}</span><h2>{title}</h2><p>{text}</p>{action && onAction && <button onClick={onAction}>{action}</button>}</div> }
function CatalogSkeleton({ view }: { view: 'grid' | 'list' }) { return <div className={`catalog-skeleton-grid ${view === 'list' ? 'list-view' : ''}`}>{[1, 2, 3, 4, 5, 6].map(item => <div className="catalog-skeleton-card" key={item}><span/><div><i/><i/><i/></div></div>)}</div> }
function TargetIcon() { return <span className="catalog-target-icon">◎</span> }
