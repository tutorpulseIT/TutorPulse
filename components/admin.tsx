'use client'

import Link from 'next/link'
import { Users } from 'lucide-react'
import type { Page, Role } from '../lib/types'
import { api, formatDate, formatDateTime, formatDay, plural, useApi, useQuery } from '../lib/client'
import { useSession } from './session'
import { Avatar, Badge, Button, ButtonLink, Columns, Empty, Load, PageHead, Pagination, SearchField, SelectField, Table, useFeedback } from './ui'

export type Series = Array<{ date: string; count: number }>
export type Period = { from: string; to: string; bucket: 'day' | 'week' | 'month' }
export type AuditEntry = { id: string; actorName: string; action: string; targetType?: string; targetLabel: string; detail?: Record<string, unknown>; createdAt: string }
export const seriesPoints = (data: Series, bucket: Period['bucket']) => data.map(item => { const label = formatDay(item.date, bucket === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }); return { label, title: bucket === 'week' ? `Week of ${label}` : label, value: item.count } })
export function SeriesChart({ name, data, bucket }: { name: string; data: Series; bucket: Period['bucket'] }) { return <Columns name={name} data={seriesPoints(data, bucket)} /> }
export function RangeFilter({ period }: { period?: Period }) {
  const query = useQuery()
  return <>{(['from', 'to'] as const).map(name => <div key={name} className="field"><label htmlFor={`range-${name}`}>{name === 'from' ? 'From' : 'To'}</label><input id={`range-${name}`} type="date" className="input" value={query.get(name) || period?.[name] || ''} onChange={event => query.set({ [name]: event.target.value || null })} /></div>)}</>
}
export const rangeQuery = (query: { get: (name: string) => string }) => new URLSearchParams(Object.entries({ from: query.get('from'), to: query.get('to') }).filter(([, value]) => value))
export const actionLabel = (action: string) => { const text = action.replace('.', ' ').replaceAll('_', ' '); return text[0].toUpperCase() + text.slice(1) }
export function AuditList({ items }: { items: AuditEntry[] }) {
  return <ul className="list">{items.map(item => <li key={item.id}><div><b>{actionLabel(item.action)}</b>{item.targetLabel && <span>: {item.targetLabel}</span>}</div><span className="muted small">{item.actorName} · {formatDateTime(item.createdAt)}</span></li>)}</ul>
}

export type UserRow = { id: string; name: string; email: string; role: Role; isActive: boolean; createdAt: string; lastActiveAt: string | null; avatarFileId: string | null; educationLevel: string | null; expertise: string | null; enrollmentCount: number; courseCount: number; publishedCount: number; studentCount: number; childCount: number; pendingLinks: number }
export function useUserActions(onDone: () => void) {
  const { confirm, toast } = useFeedback()
  return {
    toggle: (user: { id: string; name: string; isActive: boolean }) => confirm({ title: `${user.isActive ? 'Deactivate' : 'Activate'} ${user.name}?`, text: user.isActive ? 'They are signed out immediately and cannot sign in. Their records are kept.' : 'They will be able to sign in again.', confirm: user.isActive ? 'Deactivate' : 'Activate', danger: user.isActive, action: async () => { await api(`admin/users/${user.id}/status`, { method: 'PUT', body: { active: !user.isActive } }); toast(user.isActive ? 'Account deactivated.' : 'Account activated.'); onDone() } }),
    changeRole: (user: { id: string; name: string; role: string }, role: string) => confirm({ title: `Make ${user.name} ${role === 'Admin' ? 'an Admin' : `a ${role}`}?`, text: `Their role changes from ${user.role} and they must sign in again.${role === 'Admin' ? ' Administrators can see and change everything on the platform.' : ''}`, confirm: 'Change role', danger: role === 'Admin', action: async () => { await api(`admin/users/${user.id}/role`, { method: 'PUT', body: { role } }); toast('Role changed.'); onDone() } }),
  }
}
const extras: Record<string, { head: string[]; cells: (user: UserRow) => React.ReactNode[] }> = {
  Student: { head: ['Education level', 'Courses'], cells: user => [user.educationLevel ?? '—', user.enrollmentCount] },
  Teacher: { head: ['Expertise', 'Courses', 'Students'], cells: user => [user.expertise ?? '—', `${user.courseCount} (${user.publishedCount} published)`, user.studentCount] },
  Parent: { head: ['Linked children'], cells: user => [<>{plural(user.childCount, 'child').replace('childs', 'children')}{user.pendingLinks > 0 && <div className="muted small">{user.pendingLinks} pending</div>}</>] },
}
export function UserDirectory({ role, title, text }: { role?: Exclude<Role, 'Admin'>; title: string; text: string }) {
  const query = useQuery()
  const { user: me } = useSession()
  const users = useApi<Page<UserRow>>(`admin/users?${new URLSearchParams({ q: query.get('q'), role: role ?? query.get('role'), status: query.get('status'), page: query.get('page') || '1' })}`)
  const actions = useUserActions(users.reload)
  const extra = role ? extras[role] : { head: ['Role'], cells: (user: UserRow) => [<Badge key="role" plain tone="primary">{user.role}</Badge>] }
  return <div className="stack"><PageHead title={title} text={text} /><div className="filters"><SearchField label="Search accounts" placeholder="Name or email" value={query.get('q')} onChange={value => query.set({ q: value, page: null })} />{!role && <SelectField label="Role" placeholder="All roles" options={['Student', 'Teacher', 'Parent', 'Admin'].map(value => ({ value, label: value }))} value={query.get('role')} onChange={event => query.set({ role: event.target.value, page: null })} />}<SelectField label="Status" placeholder="Any status" options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Deactivated' }]} value={query.get('status')} onChange={event => query.set({ status: event.target.value, page: null })} /></div>
    <Load from={users}>{data => <div className="card">{data.items.length ? <><Table caption={title} head={['Name', ...extra.head, 'Status', 'Registered', 'Last active', 'Actions']}>{data.items.map(user => <tr key={user.id}><td><div className="row-tight"><Avatar name={user.name} fileId={user.avatarFileId} size={36} /><div><Link className="strong" href={`/admin/users/${user.id}`}>{user.name}</Link><div className="muted small">{user.email}</div></div></div></td>{extra.cells(user).map((cell, index) => <td key={index}>{cell}</td>)}<td><Badge tone={user.isActive ? 'success' : 'error'}>{user.isActive ? 'Active' : 'Deactivated'}</Badge></td><td className="nowrap">{formatDate(user.createdAt)}</td><td className="nowrap">{formatDate(user.lastActiveAt, 'Never')}</td><td><div className="row-tight"><ButtonLink size="sm" variant="secondary" href={`/admin/users/${user.id}`}>View</ButtonLink>{user.id !== me?.id && <Button size="sm" variant="ghost" className={user.isActive ? 'danger' : ''} onClick={() => actions.toggle(user)}>{user.isActive ? 'Deactivate' : 'Activate'}</Button>}</div></td></tr>)}</Table><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <Empty icon={<Users size={20} />} title="No accounts match" text="Try another search or filter." />}</div>}</Load></div>
}
