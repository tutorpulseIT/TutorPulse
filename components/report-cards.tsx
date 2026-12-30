'use client'

import { useRef } from 'react'
import { Printer } from 'lucide-react'
import { formatDate, formatPercent } from '../lib/client'
import { reportAreas, type ReportCard } from '../lib/models'
import { Badge, Button, Table } from './ui'

export const gradeTone = (grade: string) => grade.startsWith('A') ? 'success' : grade.startsWith('B') ? 'primary' : grade === 'E' ? 'error' : 'warning'

export function ReportCardView({ card, children }: { card: ReportCard; children?: React.ReactNode }) {
  const sheet = useRef<HTMLElement>(null)
  // Prints this card on its own, which is also how it is saved as a PDF.
  const print = () => {
    const done = () => { document.body.classList.remove('print-one'); sheet.current?.classList.remove('print-me') }
    document.body.classList.add('print-one'); sheet.current?.classList.add('print-me')
    window.addEventListener('afterprint', done, { once: true })
    window.print()
  }
  const scores: Array<[string, string]> = [['Lessons completed', `${card.lessonsDone} of ${card.lessonsTotal}`], ['Quizzes', formatPercent(card.quizPercent)], ['Assignments', formatPercent(card.assignmentPercent)], ['Class test', formatPercent(card.examPercent)], ['Overall', formatPercent(card.overallPercent)]]
  const ratings = Object.entries(reportAreas).filter(([key]) => card.ratings[key as keyof typeof reportAreas])
  return <article className="card stack-md" ref={sheet}>
    <div className="spread"><div><h3>{card.courseTitle}</h3><div className="muted small">{[card.studentName, card.classGroup, card.term, card.teacherName && `Teacher: ${card.teacherName}`].filter(Boolean).join(' · ')}</div></div><Badge tone={gradeTone(card.grade)}>Grade {card.grade}</Badge></div>
    <Table caption={`Scores in ${card.courseTitle}`} head={['Scorecard', 'Result']}>{scores.map(([label, value]) => <tr key={label}><td>{label}</td><td className="num">{value}</td></tr>)}</Table>
    {ratings.length > 0 && <Table caption={`Ratings in ${card.courseTitle}`} head={['Area', 'Rating']}>{ratings.map(([key, label]) => <tr key={key}><td>{label}</td><td>{card.ratings[key as keyof typeof reportAreas]}</td></tr>)}</Table>}
    {card.strengths && <div><h4>Doing well</h4><p className="prose">{card.strengths}</p></div>}
    {card.improvements && <div><h4>Needs to improve</h4><p className="prose">{card.improvements}</p></div>}
    <div><h4>Teacher&rsquo;s remarks</h4><p className="prose">{card.remarks}</p></div>
    <div className="spread"><span className="muted small">{card.publishedAt ? `Published ${formatDate(card.publishedAt)}` : 'Draft, not yet visible to the student'}</span><span className="row-tight no-print">{children}<Button size="sm" variant="secondary" onClick={print}><Printer size={16} aria-hidden />Print or save PDF</Button></span></div>
  </article>
}
