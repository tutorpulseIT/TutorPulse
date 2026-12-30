'use client'

import Link from 'next/link'
import { useState } from 'react'
import { BookOpen, ClipboardList, Clock, Compass, MessageSquare, Target } from 'lucide-react'
import type { Announcement, Overview } from '../../../lib/models'
import { formatDateTime, formatMinutes, formatPercent, plural, useApi } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { NoChildren, useOpenChild, type Child, type ChildrenData } from '../../../components/children'
import { ParentRequests, useReloadOnReturn } from '../../../components/family'
import { AssignmentStatus, RecentActivity } from '../../../components/academic'
import { Banner, WeekCard } from '../../../components/dashboard'
import { Avatar, Button, ButtonLink, Card, Empty, Load, PageHead, Progress, Skeleton, Stat } from '../../../components/ui'

export default function ParentDashboard() {
  const { user } = useSession()
  const data = useApi<ChildrenData>('parent/children')
  const [picked, setPicked] = useState('')
  useReloadOnReturn(data.reload)
  return <div className="stack"><Load from={data}>{({ children, incoming }) => {
    const child = children.find(item => item.id === picked) ?? children[0]
    const requests = <ParentRequests people={incoming} onDone={data.reload} />
    const hello = `Hello, ${user!.name.split(' ')[0]}`
    if (!child) return <><PageHead title={hello} text="See how learning is going and where you can help." />{requests}<NoChildren /></>
    return <>{requests}{children.length > 1 && <div className="chips" role="group" aria-label="Choose a child">{children.map(item => <button key={item.id} type="button" className="chip" aria-pressed={item.id === child.id} onClick={() => { sessionStorage.setItem('child', item.id); setPicked(item.id) }}><Avatar name={item.name} fileId={item.avatarFileId} size={24} />{item.name}</button>)}</div>}<ChildSummary key={child.id} child={child} hello={hello} /></>
  }}</Load></div>
}
function ChildSummary({ child, hello }: { child: Child; hello: string }) {
  const overview = useApi<Overview>(`parent/children/${child.id}/overview`)
  const news = useApi<{ announcements: Announcement[] }>(`parent/children/${child.id}/announcements`)
  const first = child.name.split(' ')[0]
  const open = useOpenChild()
  return <Load from={overview} skeleton={<><h1 className="sr-only">{hello}</h1><Skeleton height={220} /><Skeleton height={280} /></>}>{data => <>
    <div className="grid-main even"><Banner title={hello} text={`Here is how ${first} is doing.`}><div className="resume"><div className="row-tight" style={{ gap: 12 }}><Avatar name={child.name} fileId={child.avatarFileId} size={48} /><div><h2>{child.name}</h2><span className="small">{[child.classGroup ?? child.educationLevel, plural(child.courseCount, 'course')].filter(Boolean).join(' · ')}</span></div></div><Progress value={child.progress} label={`${child.name}'s overall progress`} /><div className="row">{child.managed && <Button busy={open.busy} onClick={() => void open.run(child.id)}>Start learning as {first}</Button>}<ButtonLink href={`/parent/overview?child=${child.id}`}>Full overview</ButtonLink><ButtonLink variant="ghost" href={`/parent/explore?child=${child.id}`}><Compass size={16} aria-hidden />Enroll in a course</ButtonLink><ButtonLink variant="ghost" href="/parent/messages"><MessageSquare size={16} aria-hidden />Message a teacher</ButtonLink></div></div></Banner><WeekCard data={data} /></div>
    <div className="grid-4"><Stat label="Active courses" value={data.stats.enrolled - data.stats.completed} note={`${data.stats.completed} completed`} icon={<BookOpen size={18} aria-hidden />} /><Stat label="Learning this week" value={formatMinutes(data.goal.minutes)} note={data.goal.targetMinutes ? `Goal: ${formatMinutes(data.goal.targetMinutes)}` : undefined} icon={<Clock size={18} aria-hidden />} /><Stat label="Quiz average" value={formatPercent(data.stats.averageQuiz)} icon={<Target size={18} aria-hidden />} /><Stat label="Assignment average" value={formatPercent(data.stats.averageAssignment)} icon={<ClipboardList size={18} aria-hidden />} /></div>
    <div className="grid-main"><Card title="Recent activity"><RecentActivity items={data.recent} /></Card><div className="stack"><Card title="Due soon" action={<Link href={`/parent/assignments?child=${child.id}`}>All assignments</Link>}>{data.assignments.length ? <ul className="list">{data.assignments.map(item => <li key={item.id} className="list-item"><div className="grow"><div className="strong">{item.title}</div><div className="muted small">{item.courseTitle} · {formatDateTime(item.dueAt)}</div></div><AssignmentStatus item={item} /></li>)}</ul> : <Empty compact title="Nothing due" text={`${first} is up to date with assignments.`} />}</Card><Card title="Latest announcements" action={<Link href="/parent/announcements">View all</Link>}><Load from={news}>{({ announcements }) => announcements.length ? <ul className="list">{announcements.slice(0, 3).map(item => <li key={item.id}><div className="strong">{item.title}</div><div className="muted small">{item.courseTitle ?? 'Everyone'} · {formatDateTime(item.createdAt)}</div></li>)}</ul> : <Empty compact title="No announcements yet" />}</Load></Card></div></div></>}</Load>
}
