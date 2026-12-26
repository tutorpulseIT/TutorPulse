'use client'

import { FileQuestion } from 'lucide-react'
import type { Quiz } from '../../../lib/models'
import { formatDateTime, formatPercent, plural, useApi, useQuery } from '../../../lib/client'
import { attemptsLeft } from '../../../components/academic'
import { Badge, ButtonLink, Empty, Load, PageHead, Tabs } from '../../../components/ui'

export default function QuizzesPage() {
  const query = useQuery()
  const tab = query.get('tab') || 'available'
  const quizzes = useApi<{ quizzes: Quiz[] }>('student/quizzes')
  return <div className="stack"><PageHead title="Quizzes" text="Check what you know. Your score appears as soon as you submit." /><Load from={quizzes}>{data => {
    const groups: Record<string, Quiz[]> = { available: data.quizzes.filter(quiz => !quiz.passed && quiz.attempts === 0), attempted: data.quizzes.filter(quiz => !quiz.passed && quiz.attempts > 0), completed: data.quizzes.filter(quiz => quiz.passed) }
    const items = groups[tab] ?? []
    return <><Tabs label="Quiz status" value={tab} onChange={value => query.set({ tab: value })} tabs={[['available', 'Available'], ['attempted', 'Attempted'], ['completed', 'Passed']].map(([value, label]) => ({ value, label, count: groups[value].length }))} />
      {items.length ? <div className="course-grid">{items.map(quiz => <article key={quiz.id} className="card stack-sm"><h2 style={{ fontSize: 17 }}>{quiz.title}</h2><span className="muted small">{quiz.courseTitle}</span><div className="meta"><span>{plural(quiz.questionCount, 'question')}</span><span>{quiz.timeLimitMinutes ? `${quiz.timeLimitMinutes} min limit` : 'No time limit'}</span><span>Pass: {quiz.passingPercent}%</span><span>{attemptsLeft(quiz.attempts, quiz.maxAttempts)}</span></div>{quiz.dueAt && <span className="small">Closes {formatDateTime(quiz.dueAt)}</span>}<div className="spread" style={{ marginTop: 'auto', paddingTop: 8 }}>{quiz.openAttemptId ? <Badge tone="warning">In progress</Badge> : quiz.bestPercent !== null ? <span className="strong">Best: {formatPercent(quiz.bestPercent)}</span> : <span />}<ButtonLink size="sm" href={quiz.openAttemptId ? `/student/attempts/${quiz.openAttemptId}` : `/student/quizzes/${quiz.id}`} variant={tab === 'available' || quiz.openAttemptId ? 'primary' : 'secondary'}>{quiz.openAttemptId ? 'Resume' : 'Open'}</ButtonLink></div></article>)}</div> : <div className="card"><Empty icon={<FileQuestion size={20} />} title={{ available: 'No new quizzes', attempted: 'Nothing to retry', completed: 'No passed quizzes yet' }[tab] ?? 'Nothing here'} text="Quizzes from your courses appear here when your teacher publishes them." /></div>}</>
  }}</Load></div>
}
