'use client'

import { Download } from 'lucide-react'
import { plural, useApi, useQuery } from '../../../lib/client'
import { RangeFilter, rangeQuery, type Period } from '../../../components/admin'
import { Alert, Empty, Load, PageHead, SelectField, Table, Tabs } from '../../../components/ui'

type Report = { title: string; filters: string[]; period: Period; total: number; truncated: boolean; rows: Array<Record<string, string | number | null>> }
const names = [['registrations', 'Registrations'], ['enrollments', 'Enrollments'], ['performance', 'Academic performance'], ['completion', 'Course completion'], ['teachers', 'Teacher activity'], ['activity', 'Platform activity']].map(([value, label]) => ({ value, label }))
export default function ReportsPage() {
  const query = useQuery()
  const name = names.some(item => item.value === query.get('report')) ? query.get('report') : 'registrations'
  const params = rangeQuery(query)
  for (const key of ['role', 'course']) if (query.get(key)) params.set(key, query.get(key))
  const report = useApi<Report>(`admin/reports/${name}?${params}`)
  const courses = useApi<{ items: Array<{ id: string; title: string }> }>('admin/courses?pageSize=100')
  const exported = new URLSearchParams(params)
  exported.set('format', 'csv')
  return <div className="stack"><PageHead title="Reports" text="Preview a report, then export it as a CSV file.">{report.data && report.data.total > 0 && <a className="btn btn-primary" href={`/api/backend/admin/reports/${name}?${exported}`} download><Download size={16} aria-hidden />Export CSV</a>}</PageHead><Tabs label="Report" value={name} onChange={value => query.set({ report: value, role: null, course: null })} tabs={names} />
    <div className="filters"><RangeFilter period={report.data?.period} />{report.data?.filters.includes('role') && <SelectField label="Role" placeholder="All roles" options={['Student', 'Teacher', 'Parent', 'Admin'].map(value => ({ value, label: value }))} value={query.get('role')} onChange={event => query.set({ role: event.target.value })} />}{report.data?.filters.includes('course') && <SelectField label="Course" placeholder="All courses" options={(courses.data?.items ?? []).map(item => ({ value: item.id, label: item.title }))} value={query.get('course')} onChange={event => query.set({ course: event.target.value })} />}</div>
    <Load from={report}>{data => <>{data.truncated && <Alert tone="warning">This report has more than 10,000 rows. The export includes the first 10,000. Choose a shorter period to see the rest.</Alert>}<div className="card">{data.rows.length ? <><p className="muted small" style={{ marginBottom: 12 }}>{plural(data.total, 'row')}{data.total > data.rows.length && `, showing the first ${data.rows.length}`}</p><Table caption={data.title} head={Object.keys(data.rows[0])}>{data.rows.map((row, index) => <tr key={index}>{Object.values(row).map((value, cell) => <td key={cell} className={typeof value === 'number' ? 'num' : ''}>{value ?? '—'}</td>)}</tr>)}</Table></> : <Empty title="No records in this period" text="Choose a wider date range." />}</div></>}</Load></div>
}
