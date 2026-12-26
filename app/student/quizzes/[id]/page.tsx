'use client'

import Link from 'next/link'
import { use } from 'react'
import { useRouter } from 'next/navigation'
import type { Quiz } from '../../../../lib/models'
import { api, formatDateTime, plural, useAction, useApi } from '../../../../lib/client'
import { attemptsLeft } from '../../../../components/academic'
import { Alert, Badge, Button, Card, Empty, Load, PageHead, Table } from '../../../../components/ui'

type Data = { quiz: Quiz; history: Array<{ id: string; submittedAt: string; score: number; maxScore: number; percent: number; passed: boolean }> }
export default function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const quiz = useApi<Data>(`student/quizzes/${id}`)
  const start = useAction(async () => router.push(`/student/attempts/${(await api<{ attemptId: string }>(`student/quizzes/${id}/attempts`, { method: 'POST' })).attemptId}`))
  return <Load from={quiz}>{({ quiz: item, history }) => {
    const closed = item.dueAt !== null && new Date(item.dueAt) < new Date()
    const used = item.maxAttempts !== null && item.attempts >= item.maxAttempts
    return <div className="stack"><PageHead crumbs={[{ label: 'Quizzes', href: '/student/quizzes' }]} title={item.title} text={item.courseTitle} />
      <div className="grid-main"><Card title="Before you start"><div className="stack-md">{item.description && <p className="prose">{item.description}</p>}<ul className="bullets"><li>{plural(item.questionCount, 'question')} worth {plural(item.totalMarks, 'mark')}. You need {item.passingPercent}% to pass.</li><li>{item.timeLimitMinutes ? `You have ${plural(item.timeLimitMinutes, 'minute')}. The timer keeps running if you leave, and saved answers are submitted when it ends.` : 'There is no time limit. Your answers are saved as you go.'}</li><li>{attemptsLeft(item.attempts, item.maxAttempts)}. Your best score counts.</li>{item.dueAt && <li>{closed ? 'Closed' : 'Closes'} {formatDateTime(item.dueAt)}.</li>}</ul>{start.error && <Alert tone="error">{start.error}</Alert>}{used && !item.openAttemptId ? <Alert>You have used all your attempts.</Alert> : closed && !item.openAttemptId ? <Alert>This quiz has closed.</Alert> : <div><Button size="lg" busy={start.busy} onClick={() => void start.run()}>{item.openAttemptId ? 'Resume quiz' : item.attempts ? 'Try again' : 'Start quiz'}</Button></div>}</div></Card>
        <Card title="Your attempts">{history.length ? <Table caption="Attempt history" head={['Date', 'Score', 'Result']}>{history.map(attempt => <tr key={attempt.id}><td><Link href={`/student/attempts/${attempt.id}`}>{formatDateTime(attempt.submittedAt)}</Link></td><td className="num">{attempt.percent}%</td><td><Badge tone={attempt.passed ? 'success' : 'error'}>{attempt.passed ? 'Passed' : 'Not passed'}</Badge></td></tr>)}</Table> : <Empty compact title="No attempts yet" />}</Card></div></div>
  }}</Load>
}
