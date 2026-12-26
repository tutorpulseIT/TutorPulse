import Link from 'next/link'
import type { ComponentType, ReactNode } from 'react'
import { CheckCircle2, ChevronRight, Flame } from 'lucide-react'
import type { Overview } from '../lib/models'
import { formatDate, formatDay, formatMinutes } from '../lib/client'
import { Card, Empty, Progress } from './ui'

type Icon = ComponentType<{ size?: number }>

// Work that is waiting, most urgent first. Items with a count of zero are left out.
export function Attention({ items, done }: { items: Array<{ icon: Icon; label: string; text: string; count: number; href: string }>; done: string }) {
  const open = items.filter(item => item.count > 0)
  return <Card title="Needs your attention">{open.length ? <ul className="todo">{open.map(item => <li key={item.href}><Link href={item.href}><span className="icon-tile amber"><item.icon size={18} aria-hidden /></span><span className="grow"><b>{item.label}</b><span className="muted small">{item.text}</span></span><span className="count">{item.count}</span><ChevronRight size={18} aria-hidden /></Link></li>)}</ul> : <Empty compact icon={<CheckCircle2 size={20} />} title="You are all caught up" text={done} />}</Card>
}
export function QuickActions({ items }: { items: Array<{ icon: Icon; label: string; href: string }> }) {
  return <Card title="Quick actions"><ul className="quick">{items.map(item => <li key={item.href}><Link href={item.href}><span className="icon-tile"><item.icon size={18} aria-hidden /></span>{item.label}</Link></li>)}</ul></Card>
}
export function Banner({ title, text, children, aside }: { title: ReactNode; text: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return <section className="banner"><div className="stack-md grow"><div><h1>{title}</h1><p>{text}</p></div>{children}</div>{aside}</section>
}
export function WeekCard({ data, action }: { data: Pick<Overview, 'streak' | 'weekly' | 'goal'>; action?: ReactNode }) {
  const { targetMinutes, minutes } = data.goal
  const today = Boolean(data.weekly.at(-1)?.minutes)
  return <Card title="This week" action={action}><div className="stack-md">
    <div className="row-tight"><span className={`icon-tile ${data.streak ? 'amber' : ''}`}><Flame size={20} aria-hidden /></span><div><strong>{data.streak ? `${data.streak}-day streak` : 'No streak yet'}</strong><div className="muted small">{data.streak ? `Learn again ${today ? 'tomorrow' : 'today'} to keep it going.` : 'A day of learning starts one.'}</div></div></div>
    <ol className="week">{data.weekly.map(day => <li key={day.day} className={day.minutes ? 'on' : ''}><span aria-hidden>{formatDay(day.day, { weekday: 'narrow' })}</span><i aria-hidden /><span className="sr-only">{formatDay(day.day, { weekday: 'long' })}: {formatMinutes(day.minutes)}</span></li>)}</ol>
    {targetMinutes > 0 && <div className="stack-sm"><span className="small"><b>{formatMinutes(minutes)}</b> <span className="muted">of {formatMinutes(targetMinutes)} goal</span></span><Progress value={Math.min(100, Math.round(100 * minutes / targetMinutes))} label="Weekly goal" /></div>}
  </div></Card>
}
const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
export function dueLabel(value: string | null): { text: string; tone: 'error' | 'warning' | 'neutral' } {
  if (!value) return { text: 'No deadline', tone: 'neutral' }
  const due = new Date(value)
  const days = Math.round((midnight(due) - midnight(new Date())) / 86_400_000)
  if (due.getTime() < Date.now()) return { text: 'Overdue', tone: 'error' }
  if (days === 0) return { text: 'Due today', tone: 'warning' }
  if (days === 1) return { text: 'Due tomorrow', tone: 'warning' }
  return { text: days < 7 ? `Due in ${days} days` : `Due ${formatDate(value)}`, tone: 'neutral' }
}
