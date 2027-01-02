'use client'

import Link from 'next/link'
import { use, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bookmark, CheckCircle2, ChevronLeft, ChevronRight, Circle, Download, ExternalLink, Lock } from 'lucide-react'
import { api, fileUrl, useAction, useApi } from '../../../../lib/client'
import { Curriculum, type ModuleOutline } from '../../../../components/course'
import { LessonContent, type LessonContentData } from '../../../../components/lesson-content'
import { Alert, Button, ButtonLink, Card, Empty, Load, PageHead, Progress, Skeleton, TextArea, useFeedback } from '../../../../components/ui'

type Data = { lesson: LessonContentData & { id: string; description: string; courseId: string; courseTitle: string }; modules: ModuleOutline[]; completed: boolean; previousId: string | null; nextId: string | null; resources: Array<{ id: string; title: string; url: string | null; fileId: string | null; bookmarked: boolean }>; note: string; bookmarked: boolean }

export default function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { toast } = useFeedback()
  const data = useApi<Data>(`student/lessons/${id}`)
  const ready = Boolean(data.data)
  useEffect(() => {
    if (!ready) return
    const beat = () => { if (document.visibilityState === 'visible') void api(`student/lessons/${id}/heartbeat`, { method: 'POST' }).catch(() => undefined) }
    beat()
    const timer = setInterval(beat, 30_000)
    return () => { clearInterval(timer); beat() }
  }, [id, ready])
  const complete = useAction(async (completed: boolean, nextId: string | null) => {
    const { courseCompleted } = await api<{ courseCompleted: boolean }>(`student/lessons/${id}/complete`, { method: 'PUT', body: { completed } })
    if (completed && courseCompleted && !nextId) toast('Course completed. Your certificate will be ready once an administrator approves it.')
    if (completed && nextId) router.push(`/student/lessons/${nextId}`); else data.reload()
  })
  const bookmark = useAction(async (kind: 'lesson' | 'resource', target: string, saved: boolean) => { await api('student/bookmarks', { method: 'PUT', body: { kind, id: target, saved } }); toast(saved ? 'Saved to bookmarks.' : 'Bookmark removed.'); data.reload() })
  if (data.status === 403 || data.status === 404) return <div className="card"><Empty icon={<Lock size={20} />} title="This lesson is not open to you" text={data.error}><ButtonLink href="/student/learning">Go to my learning</ButtonLink></Empty></div>

  return <Load from={data} skeleton={<div className="player"><Skeleton height={520} /><Skeleton height={420} /></div>}>{({ lesson, modules, completed, previousId, nextId, resources, note, bookmarked }) => {
    const lessons = modules.flatMap(module => module.lessons)
    const progress = Math.round(100 * lessons.filter(item => item.completed).length / lessons.length)
    const nextLocked = lessons.find(item => item.id === nextId)?.locked
    return <div className="stack"><PageHead crumbs={[{ label: 'My learning', href: '/student/learning' }, { label: lesson.courseTitle, href: `/student/courses/${lesson.courseId}` }]} title={lesson.title} text={lesson.description}><Button variant="secondary" aria-pressed={bookmarked} onClick={() => void bookmark.run('lesson', lesson.id, !bookmarked)}><Bookmark size={16} aria-hidden fill={bookmarked ? 'currentColor' : 'none'} />{bookmarked ? 'Saved' : 'Save'}</Button></PageHead>
      <div className="player"><div className="stack"><div className="card"><LessonContent lesson={lesson} /></div>
        {(complete.error || bookmark.error) && <Alert tone="error">{complete.error || bookmark.error}</Alert>}
        <div className="spread">{previousId ? <ButtonLink variant="secondary" href={`/student/lessons/${previousId}`}><ChevronLeft size={16} aria-hidden />Previous</ButtonLink> : <span />}<div className="row">{completed ? <Button variant="ghost" busy={complete.busy} onClick={() => void complete.run(false, null)}><CheckCircle2 size={18} aria-hidden />Completed. Undo</Button> : <Button busy={complete.busy} onClick={() => void complete.run(true, nextId)}>{nextId ? 'Mark as complete and continue' : 'Mark as complete'}</Button>}{nextId && !nextLocked && <ButtonLink variant="secondary" href={`/student/lessons/${nextId}`}>Next<ChevronRight size={16} aria-hidden /></ButtonLink>}</div></div>
        {resources.length > 0 && <Card title="Resources"><ul className="list">{resources.map(item => <li key={item.id} className="list-item"><span className="grow strong truncate">{item.title}</span><button type="button" className={`icon-btn ${item.bookmarked ? 'on' : ''}`} aria-pressed={item.bookmarked} aria-label={`Save ${item.title}`} onClick={() => void bookmark.run('resource', item.id, !item.bookmarked)}><Bookmark size={18} fill={item.bookmarked ? 'currentColor' : 'none'} /></button>{item.fileId ? <a className="btn btn-secondary btn-sm" href={fileUrl(item.fileId, true)}><Download size={16} aria-hidden />Download</a> : <a className="btn btn-secondary btn-sm" href={item.url!} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden />Open</a>}</li>)}</ul></Card>}
        <Notes key={lesson.id} id={lesson.id} initial={note} /></div>
        <aside className="stack-md"><div className="card card-tight stack-sm"><span className="strong small">Course progress</span><Progress value={progress} label="Course progress" /></div><Curriculum key={lesson.id} modules={modules} openId={modules.find(module => module.lessons.some(item => item.id === lesson.id))?.id} lesson={item => item.locked ? <div className="lesson-link locked"><Lock size={16} aria-label="Locked" /><span className="grow">{item.title}</span></div> : <Link href={`/student/lessons/${item.id}`} className="lesson-link" aria-current={item.id === lesson.id ? 'page' : undefined}>{item.completed ? <CheckCircle2 size={16} className="done" aria-label="Completed" /> : <Circle size={16} className="muted" aria-label="Not completed" />}<span className="grow">{item.title}</span></Link>} /></aside></div></div>
  }}</Load>
}

function Notes({ id, initial }: { id: string; initial: string }) {
  const [body, setBody] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const save = useAction(async () => { await api(`student/lessons/${id}/note`, { method: 'PUT', body: { body } }); setSaved(body) })
  return <Card title="Your notes"><form className="stack-md" onSubmit={event => { event.preventDefault(); void save.run() }}><TextArea label="Private notes for this lesson" rows={5} maxLength={20000} value={body} onChange={event => setBody(event.target.value)} />{save.error && <Alert tone="error">{save.error}</Alert>}<div className="row"><Button type="submit" variant="secondary" size="sm" disabled={body === saved} busy={save.busy}>Save notes</Button><span className="muted small" aria-live="polite">{body === saved ? saved ? 'Saved' : '' : 'Unsaved changes'}</span></div></form></Card>
}
