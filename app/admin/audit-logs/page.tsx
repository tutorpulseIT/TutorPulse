'use client'

import { ScrollText } from 'lucide-react'
import type { Page } from '../../../lib/types'
import { formatDateTime, useApi, useQuery } from '../../../lib/client'
import { actionLabel, RangeFilter, rangeQuery, type AuditEntry } from '../../../components/admin'
import { Empty, Load, PageHead, Pagination, SearchField, SelectField, Table } from '../../../components/ui'

const show = (value: unknown): string => value !== null && typeof value === 'object' ? Object.entries(value).map(([key, item]) => `${key}: ${show(item)}`).join(', ') : String(value ?? 'none')
export default function AuditLogsPage() {
  const query = useQuery()
  const params = rangeQuery(query)
  for (const key of ['q', 'type', 'page']) if (query.get(key)) params.set(key, query.get(key))
  const logs = useApi<Page<AuditEntry> & { types: string[] }>(`admin/audit-logs?${params}`)
  return <div className="stack"><PageHead title="Audit logs" text="A permanent record of administrative actions. Entries cannot be edited or deleted." /><div className="filters"><SearchField label="Search audit logs" placeholder="Administrator or item" value={query.get('q')} onChange={value => query.set({ q: value })} /><SelectField label="Type" placeholder="All types" options={(logs.data?.types ?? []).map(value => ({ value, label: actionLabel(value) }))} value={query.get('type')} onChange={event => query.set({ type: event.target.value })} /><RangeFilter /></div>
    <Load from={logs}>{data => <div className="card">{data.items.length ? <><Table caption="Audit logs" head={['Time', 'Administrator', 'Action', 'Item', 'Details']}>{data.items.map(item => <tr key={item.id}><td className="nowrap">{formatDateTime(item.createdAt)}</td><td>{item.actorName}</td><td className="strong">{actionLabel(item.action)}</td><td>{item.targetLabel}</td><td className="muted small" style={{ minWidth: 220 }}>{item.detail && Object.keys(item.detail).length ? show(item.detail) : '—'}</td></tr>)}</Table><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <Empty icon={<ScrollText size={20} />} title="No entries match" />}</div>}</Load></div>
}
