'use client'

import { Lock, Trophy } from 'lucide-react'
import { formatDate, useApi } from '../../../lib/client'
import { Badge, Load, PageHead, Progress } from '../../../components/ui'

export default function AchievementsPage() {
  const data = useApi<{ achievements: Array<{ code: string; title: string; requirement: string; target: number; current: number; earnedAt: string | null }> }>('student/achievements')
  return <div className="stack"><PageHead title="Achievements" text="Milestones you earn by learning." /><Load from={data}>{({ achievements }) => <><p className="strong">{achievements.filter(item => item.earnedAt).length} of {achievements.length} earned</p><div className="grid-3">{achievements.map(item => <article key={item.code} className="card stack-sm"><div className="spread"><span className={`icon-tile ${item.earnedAt ? 'teal' : ''}`} style={item.earnedAt ? undefined : { background: 'var(--sunken)', color: 'var(--muted)' }}>{item.earnedAt ? <Trophy size={20} aria-hidden /> : <Lock size={18} aria-hidden />}</span>{item.earnedAt && <Badge tone="success">Earned {formatDate(item.earnedAt)}</Badge>}</div><h2 style={{ fontSize: 17 }}>{item.title}</h2><p className="muted">{item.requirement}</p>{!item.earnedAt && <div><Progress value={Math.round(100 * item.current / item.target)} label={item.title} /><span className="muted small">{item.current} of {item.target}</span></div>}</article>)}</div></>}</Load></div>
}
