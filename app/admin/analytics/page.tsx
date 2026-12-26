'use client'

import { formatPercent, useApi, useQuery } from '../../../lib/client'
import { RangeFilter, rangeQuery, SeriesChart, type Period, type Series } from '../../../components/admin'
import { Bars, Card, Load, PageHead, Progress, Stat } from '../../../components/ui'

type Data = { period: Period; totals: { newUsers: number; activeStudents: number; enrollments: number; completionRate: number | null }; users: Series; enrollments: Series; completions: Series; popular: Array<{ label: string; value: number }>; categories: Array<{ label: string; value: number }>; engagement: Array<{ label: string; value: number; total: number }> }
export default function AdminAnalytics() {
  const query = useQuery()
  const analytics = useApi<Data>(`admin/analytics?${rangeQuery(query)}`)
  return <div className="stack"><PageHead title="Analytics" text="Growth, engagement and completion for the dates you choose." /><div className="filters"><RangeFilter period={analytics.data?.period} /></div><Load from={analytics}>{({ period, totals, users, enrollments, completions, popular, categories, engagement }) => <>
    <div className="grid-4"><Stat label="New users" value={totals.newUsers} /><Stat label="Students who learned" value={totals.activeStudents} /><Stat label="New enrollments" value={totals.enrollments} /><Stat label="Completion rate" value={formatPercent(totals.completionRate)} note="Of enrollments made in this period" /></div>
    <div className="grid-2"><Card title="New users"><SeriesChart name="New users" data={users} bucket={period.bucket} /></Card><Card title="New enrollments"><SeriesChart name="New enrollments" data={enrollments} bucket={period.bucket} /></Card><Card title="Courses completed"><SeriesChart name="Courses completed" data={completions} bucket={period.bucket} /></Card><Card title="Most popular courses"><Bars data={popular} empty="No enrollments in this period" /></Card><Card title="Published courses by category"><Bars data={categories} empty="No published courses yet" /></Card>
      <Card title="Engagement"><ul className="list">{engagement.map(item => <li key={item.label} className="stack-sm"><div className="spread"><span className="strong">{item.label}</span><span className="muted small">{item.value} of {item.total}</span></div><Progress value={item.total ? Math.min(100, Math.round(100 * item.value / item.total)) : 0} label={item.label} /></li>)}</ul></Card></div></>}</Load></div>
}
