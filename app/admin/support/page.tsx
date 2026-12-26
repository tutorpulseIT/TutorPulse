'use client'

import { LifeBuoy } from 'lucide-react'
import type { Page } from '../../../lib/types'
import { api, formatDateTime, useAction, useApi, useQuery } from '../../../lib/client'
import { Alert, Button, Empty, Load, PageHead, Pagination, Status, Tabs, useFeedback } from '../../../components/ui'

type Row = { id: string; name: string; email: string; subject: string; message: string; status: 'open' | 'resolved'; createdAt: string }
export default function SupportPage() {
  const query = useQuery()
  const { toast } = useFeedback()
  const status = query.get('status') || 'open'
  const requests = useApi<Page<Row>>(`admin/support?status=${status === 'all' ? '' : status}&page=${query.get('page') || 1}`)
  const update = useAction(async (item: Row) => { await api(`admin/support/${item.id}`, { method: 'PUT', body: { status: item.status === 'open' ? 'resolved' : 'open' } }); toast(item.status === 'open' ? 'Marked as resolved.' : 'Request reopened.'); requests.reload() })
  return <div className="stack"><PageHead title="Support requests" text="Messages sent from the contact page." /><Tabs label="Request status" value={status} onChange={value => query.set({ status: value, page: null })} tabs={[{ value: 'open', label: 'Open' }, { value: 'resolved', label: 'Resolved' }, { value: 'all', label: 'All' }]} />{update.error && <Alert tone="error">{update.error}</Alert>}<Load from={requests}>{data => data.items.length ? <>{data.items.map(item => <article key={item.id} className="card stack-sm"><div className="spread"><h2 style={{ fontSize: 17 }}>{item.subject}</h2><Status value={item.status} /></div><span className="muted small">{item.name} · {item.email} · {formatDateTime(item.createdAt)}</span><p className="prose">{item.message}</p><div className="row"><a className="btn btn-secondary btn-sm" href={`mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`}>Reply by email</a><Button size="sm" variant="ghost" disabled={update.busy} onClick={() => void update.run(item)}>{item.status === 'open' ? 'Mark as resolved' : 'Reopen'}</Button></div></article>)}<Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <div className="card"><Empty icon={<LifeBuoy size={20} />} title={status === 'open' ? 'No open requests' : 'No requests here'} /></div>}</Load></div>
}
