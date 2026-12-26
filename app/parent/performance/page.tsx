'use client'

import type { Analytics, Quiz, Result } from '../../../lib/models'
import { formatPercent, plural, useApi } from '../../../lib/client'
import { ChildPage } from '../../../components/children'
import { AnalyticsView, ResultsTable } from '../../../components/academic'
import { Badge, Card, Empty, Load, Table } from '../../../components/ui'

export default function PerformancePage() { return <ChildPage title="Performance" text="Scores and trends from quizzes and graded work.">{child => <PerformanceRecord id={child.id} />}</ChildPage> }
function PerformanceRecord({ id }: { id: string }) {
  const performance = useApi<Analytics & { results: Result[]; quizzes: Quiz[] }>(`parent/children/${id}/performance`)
  return <Load from={performance}>{data => <><AnalyticsView data={data} /><Card title="Quizzes">{data.quizzes.length ? <Table caption="Quizzes" head={['Quiz', 'Course', 'Attempts', 'Best score', 'Status']}>{data.quizzes.map(quiz => <tr key={quiz.id}><td className="strong">{quiz.title}</td><td>{quiz.courseTitle}</td><td>{plural(quiz.attempts, 'attempt')}</td><td className="num">{formatPercent(quiz.bestPercent)}</td><td><Badge tone={quiz.passed ? 'success' : quiz.attempts ? 'warning' : 'neutral'}>{quiz.passed ? 'Passed' : quiz.attempts ? 'Not passed yet' : 'Not attempted'}</Badge></td></tr>)}</Table> : <Empty compact title="No quizzes yet" />}</Card><section className="stack-md"><h2>All results and feedback</h2><ResultsTable results={data.results} /></section></>}</Load>
}
