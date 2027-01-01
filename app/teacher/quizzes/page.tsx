'use client'

import { classLabel } from '../../../lib/models'
import { ClassSelect, useClassFilter } from '../../../components/class-filter'
import Link from 'next/link'
import { FileQuestion, Plus } from 'lucide-react'
import { api, formatDateTime, formatPercent, plural, useApi, useQuery } from '../../../lib/client'
import { Button, ButtonLink, Empty, Load, PageHead, SearchField, Status, Table, Tabs, useFeedback } from '../../../components/ui'

type Row = { id: string; title: string; status: string; courseId: string; courseTitle: string; dueAt: string | null; passingPercent: number; questionCount: number; attempts: number; average: number | null }
export default function TeacherQuizzes() {
  const query = useQuery()
  const filter = useClassFilter()
  const { confirm, toast } = useFeedback()
  const quizzes = useApi<{ quizzes: Row[] }>('teacher/quizzes')
  const tab = query.get('status') || 'all'
  const search = query.get('q').toLowerCase()
  return <div className="stack"><PageHead title="Quizzes" text="Build quizzes that are marked automatically."><ButtonLink href="/teacher/quizzes/new"><Plus size={16} aria-hidden />New quiz</ButtonLink></PageHead><Load from={quizzes}>{data => {
    const items = data.quizzes.filter(item => (!filter.group || filter.groupOf(item.courseId) === filter.group) && (tab === 'all' || item.status === tab) && `${item.title} ${classLabel(item.courseTitle, filter.groupOf(item.courseId) ?? 'All')}`.toLowerCase().includes(search))
    return <><Tabs label="Quiz status" value={tab} onChange={value => query.set({ status: value === 'all' ? null : value })} tabs={[{ value: 'all', label: 'All' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Drafts' }]} /><div className="filters"><SearchField label="Search quizzes" value={query.get('q')} onChange={value => query.set({ q: value })} /><ClassSelect filter={filter} /></div>
      <div className="card">{items.length ? <Table caption="Quizzes" head={['Quiz', 'Status', 'Closes', 'Attempts', 'Average', 'Actions']}>{items.map(item => <tr key={item.id}><td><Link className="strong" href={`/teacher/quizzes/${item.id}`}>{item.title}</Link><div className="muted small">{classLabel(item.courseTitle, filter.groupOf(item.courseId) ?? 'All')} · {plural(item.questionCount, 'question')}</div></td><td><Status value={item.status} /></td><td className="nowrap">{formatDateTime(item.dueAt)}</td><td className="num">{item.attempts}</td><td className="num">{formatPercent(item.average)}</td><td><div className="row-tight"><ButtonLink size="sm" variant="secondary" href={`/teacher/quizzes/${item.id}${item.attempts ? '?tab=results' : ''}`}>{item.attempts ? 'Results' : 'Edit'}</ButtonLink>{!item.attempts && <Button size="sm" variant="ghost" className="danger" aria-label={`Delete ${item.title}`} onClick={() => confirm({ title: `Delete ${item.title}?`, text: 'This quiz and its questions will be permanently deleted.', confirm: 'Delete', danger: true, action: async () => { await api(`teacher/quizzes/${item.id}`, { method: 'DELETE' }); toast('Quiz deleted.'); quizzes.reload() } })}>Delete</Button>}</div></td></tr>)}</Table> : <Empty icon={<FileQuestion size={20} />} title={search || tab !== 'all' ? 'No quizzes match' : 'No quizzes yet'} text={search || tab !== 'all' ? undefined : 'Create a quiz to check what your students have learned.'} />}</div></>
  }}</Load></div>
}
