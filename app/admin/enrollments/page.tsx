'use client'

import Link from 'next/link'
import { UserCheck } from 'lucide-react'
import type { Page } from '../../../lib/types'
import { api, formatDate, formatPrice, useApi, useQuery } from '../../../lib/client'
import { Button, Empty, Load, PageHead, Pagination, SearchField, Status, Table, Tabs, useFeedback } from '../../../components/ui'

type Row = { id: string; status: string; paymentStatus: string; createdAt: string; completedAt: string | null; studentId: string; studentName: string; studentEmail: string; courseId: string; courseTitle: string; priceCents: number; instructor: string | null }
export default function EnrollmentsPage() {
  const query = useQuery()
  const { confirm, toast } = useFeedback()
  const status = query.get('status')
  const data = useApi<Page<Row>>(`admin/enrollments?${new URLSearchParams({ q: query.get('q'), status, course: query.get('course'), page: query.get('page') || '1' })}`)
  const act = (item: Row, action: 'confirm' | 'cancel' | 'reinstate') => confirm({
    title: { confirm: 'Confirm this payment?', cancel: 'Cancel this enrollment?', reinstate: 'Reinstate this enrollment?' }[action],
    text: { confirm: `${item.studentName} gets access to ${item.courseTitle} immediately. Confirm only after ${formatPrice(item.priceCents)} has been received.`, cancel: `${item.studentName} loses access to ${item.courseTitle}. Their progress is kept.`, reinstate: item.paymentStatus === 'paid' ? `${item.studentName} gets access again.` : 'It returns to waiting for payment.' }[action],
    confirm: { confirm: 'Payment received', cancel: 'Cancel enrollment', reinstate: 'Reinstate' }[action], danger: action === 'cancel', action: async () => { await api(`admin/enrollments/${item.id}`, { method: 'PUT', body: { action } }); toast('Enrollment updated.'); data.reload() },
  })
  return <div className="stack"><PageHead title="Enrollments" text="Confirm payments and manage course access." /><Tabs label="Enrollment status" value={status || 'all'} onChange={value => query.set({ status: value === 'all' ? null : value, page: null })} tabs={[{ value: 'all', label: 'All' }, { value: 'pending', label: 'Awaiting payment' }, { value: 'active', label: 'Active' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }]} /><SearchField label="Search enrollments" placeholder="Student or course" value={query.get('q')} onChange={value => query.set({ q: value, page: null })} />
    <Load from={data}>{page => <div className="card">{page.items.length ? <><Table caption="Enrollments" head={['Student', 'Course', 'Price', 'Status', 'Enrolled', 'Actions']}>{page.items.map(item => <tr key={item.id}><td><Link className="strong" href={`/admin/users/${item.studentId}`}>{item.studentName}</Link><div className="muted small">{item.studentEmail}</div></td><td><Link href={`/admin/courses/${item.courseId}`}>{item.courseTitle}</Link><div className="muted small">{item.instructor}</div></td><td className="nowrap">{formatPrice(item.priceCents)}</td><td><Status value={item.status} label={item.status === 'pending' ? 'Awaiting payment' : undefined} /></td><td className="nowrap">{formatDate(item.createdAt)}</td><td><div className="row-tight">{item.status === 'pending' && <Button size="sm" onClick={() => act(item, 'confirm')}>Confirm payment</Button>}{(item.status === 'pending' || item.status === 'active') && <Button size="sm" variant="ghost" className="danger" onClick={() => act(item, 'cancel')}>Cancel</Button>}{item.status === 'cancelled' && <Button size="sm" variant="secondary" onClick={() => act(item, 'reinstate')}>Reinstate</Button>}{item.status === 'completed' && <span className="muted small">{formatDate(item.completedAt)}</span>}</div></td></tr>)}</Table><Pagination {...page} onChange={next => query.set({ page: String(next) })} /></> : <Empty icon={<UserCheck size={20} />} title="No enrollments here" />}</div>}</Load></div>
}
