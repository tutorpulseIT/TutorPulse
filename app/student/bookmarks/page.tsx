'use client'

import Link from 'next/link'
import { Bookmark, BookOpen, FileText, Paperclip } from 'lucide-react'
import { api, fileUrl, formatDate, useAction, useApi, useQuery } from '../../../lib/client'
import { Alert, Button, Empty, Load, PageHead, SearchField, Tabs, useFeedback } from '../../../components/ui'

type Item = { id: string; kind: 'course' | 'lesson' | 'resource'; title: string; courseTitle: string | null; courseId: string | null; lessonId: string | null; resourceId: string | null; url: string | null; fileId: string | null; createdAt: string }
const icons = { course: BookOpen, lesson: FileText, resource: Paperclip }
export default function BookmarksPage() {
  const query = useQuery()
  const { toast } = useFeedback()
  const bookmarks = useApi<{ bookmarks: Item[] }>('student/bookmarks')
  const remove = useAction(async (item: Item) => { await api('student/bookmarks', { method: 'PUT', body: { kind: item.kind, id: item.kind === 'course' ? item.courseId : item.kind === 'lesson' ? item.lessonId : item.resourceId, saved: false } }); toast('Bookmark removed.'); bookmarks.reload() })
  const tab = query.get('kind') || 'all'
  const search = query.get('q').toLowerCase()
  return <div className="stack"><PageHead title="Bookmarks" text="Courses, lessons and resources you saved." />{remove.error && <Alert tone="error">{remove.error}</Alert>}<Load from={bookmarks}>{data => {
    const items = data.bookmarks.filter(item => (tab === 'all' || item.kind === tab) && `${item.title} ${item.courseTitle ?? ''}`.toLowerCase().includes(search))
    return <><Tabs label="Bookmark type" value={tab} onChange={value => query.set({ kind: value === 'all' ? null : value })} tabs={[{ value: 'all', label: 'All' }, { value: 'course', label: 'Courses' }, { value: 'lesson', label: 'Lessons' }, { value: 'resource', label: 'Resources' }]} /><SearchField label="Search bookmarks" value={query.get('q')} onChange={value => query.set({ q: value })} />
      <div className="card">{items.length ? <ul className="list">{items.map(item => { const Icon = icons[item.kind]; return <li key={item.id} className="list-item"><span className="icon-tile"><Icon size={18} aria-hidden /></span><div className="grow">{item.kind === 'resource' ? <a className="strong" href={item.fileId ? fileUrl(item.fileId, true) : item.url!} target={item.fileId ? undefined : '_blank'} rel="noopener noreferrer">{item.title}</a> : <Link className="strong" href={item.kind === 'course' ? `/student/explore/${item.courseId}` : `/student/lessons/${item.lessonId}`}>{item.title}</Link>}<div className="muted small">{item.courseTitle ? `${item.courseTitle} · ` : ''}Saved {formatDate(item.createdAt)}</div></div><Button variant="ghost" size="sm" className="danger" onClick={() => void remove.run(item)} aria-label={`Remove ${item.title}`}>Remove</Button></li> })}</ul> : <Empty icon={<Bookmark size={20} />} title={search ? 'No bookmarks match your search' : 'Nothing saved yet'} text={search ? undefined : 'Use Save on a course, lesson or resource to keep it here.'} />}</div></>
  }}</Load></div>
}
