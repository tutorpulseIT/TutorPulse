'use client'

import { LiveSessions, type LiveSession } from '../../../components/live-sessions'
import { useApi } from '../../../lib/client'
import { Load, PageHead } from '../../../components/ui'

export default function StudentLivePage() {
  const data = useApi<{ sessions: LiveSession[] }>('student/live-sessions')
  return <div className="stack"><PageHead title="Live classes" text="Join your teacher online for the courses you are taking." />
    <Load from={data}>{({ sessions }) => <LiveSessions sessions={sessions} empty="When a teacher schedules a class for one of your courses, the link appears here." />}</Load></div>
}
