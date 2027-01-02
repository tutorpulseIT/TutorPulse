'use client'

import type { ReactNode } from 'react'
import { ExternalLink, Video } from 'lucide-react'
import { Badge, Empty } from './ui'

export type LiveSession = { id: string; title: string; link: string; startsAt: string; durationMinutes: number; courseId: string; courseTitle: string; studentGroup: string; instructor: string | null; ended: boolean; started: boolean }

const when = (date: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(date))

// The same list for the teacher who scheduled the classes and the students who join them.
export function LiveSessions({ sessions, empty, actions }: { sessions: LiveSession[]; empty: string; actions?: (session: LiveSession) => ReactNode }) {
  if (!sessions.length) return <div className="card"><Empty icon={<Video size={20} />} title="No live classes yet" text={empty} /></div>
  return <div className="card"><ul className="list">{sessions.map(session => <li key={session.id} className="spread">
    <div className="stack-sm"><span className="row-tight"><b>{session.title}</b>{session.ended ? <Badge>Ended</Badge> : session.started && <Badge tone="success">Live now</Badge>}</span>
      <span className="muted small">{session.courseTitle}{session.studentGroup !== 'All' && ` · ${session.studentGroup}`}{session.instructor && ` · ${session.instructor}`}</span>
      <span className="small">{when(session.startsAt)} · {session.durationMinutes} minutes</span></div>
    <div className="row-tight">{!session.ended && <a className="btn btn-primary btn-sm" href={session.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden />Join<span className="sr-only"> {session.title}</span></a>}{actions?.(session)}</div></li>)}</ul></div>
}
