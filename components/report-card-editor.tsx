'use client'

import { useState } from 'react'
import { api, formatPercent, useAction, useApi } from '../lib/client'
import { gradeFor, overallScore, reportAreas, reportGrades, reportRatings, reportTerms, type ReportCard, type ReportScores } from '../lib/models'
import { ReportCardView } from './report-cards'
import { Alert, Button, Card, Load, SelectField, TextArea, TextField, useFeedback } from './ui'

type Data = { courses: Array<ReportScores & { id: string; title: string }>; cards: ReportCard[] }
const options = (values: readonly string[]) => values.map(value => ({ value, label: value }))

function Form({ studentId, data, courseId, term, onPick, onSaved }: { studentId: string; data: Data; courseId: string; term: string; onPick: (courseId: string, term: string) => void; onSaved: () => void }) {
  const { toast } = useFeedback()
  const course = data.courses.find(item => item.id === courseId)!
  const card = data.cards.find(item => item.courseId === courseId && item.term === term)
  const [draft, setDraft] = useState({ exam: card?.examPercent?.toString() ?? '', grade: '', ratings: { ...card?.ratings } as Record<string, string>, strengths: card?.strengths ?? '', improvements: card?.improvements ?? '', remarks: card?.remarks ?? '' })
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch })
  const exam = draft.exam === '' ? null : Number(draft.exam)
  const overall = overallScore(course.quizPercent, course.assignmentPercent, exam)
  const save = useAction(async (publish: boolean) => {
    await api(`teacher/students/${studentId}/report-cards`, { method: 'PUT', body: { courseId, term, examPercent: exam, grade: draft.grade || null, ratings: Object.fromEntries(Object.entries(draft.ratings).filter(([, value]) => value)), strengths: draft.strengths, improvements: draft.improvements, remarks: draft.remarks, publish } })
    toast(publish ? 'Report card published.' : 'Draft saved.'); onSaved()
  })
  return <form className="stack-md" onSubmit={event => { event.preventDefault(); void save.run(true) }}>
    <div className="grid-2" style={{ gap: 16 }}><SelectField label="Course" options={data.courses.map(item => ({ value: item.id, label: item.title }))} value={courseId} onChange={event => onPick(event.target.value, term)} /><SelectField label="Term" options={options(reportTerms)} value={term} onChange={event => onPick(courseId, event.target.value)} /></div>
    <p className="muted small">Recorded so far: {course.lessonsDone} of {course.lessonsTotal} lessons · quizzes {formatPercent(course.quizPercent)} · assignments {formatPercent(course.assignmentPercent)}</p>
    <div className="grid-2" style={{ gap: 16 }}><TextField label="Class test marks out of 100" optional type="number" min={0} max={100} value={draft.exam} onChange={event => set({ exam: event.target.value })} error={save.fields.examPercent} /><SelectField label="Grade" hint={overall === null ? 'No marks yet, so choose a grade.' : `Overall ${overall}%. Automatic gives ${gradeFor(overall)}.`} options={[{ value: '', label: 'Automatic from marks' }, ...options(reportGrades)]} value={draft.grade} onChange={event => set({ grade: event.target.value })} error={save.fields.grade} /></div>
    <div className="grid-2" style={{ gap: 16 }}>{Object.entries(reportAreas).map(([key, label]) => <SelectField key={key} label={label} options={[{ value: '', label: 'Not rated' }, ...options(reportRatings)]} value={draft.ratings[key] ?? ''} onChange={event => set({ ratings: { ...draft.ratings, [key]: event.target.value } })} />)}</div>
    <TextArea label="Doing well" optional rows={2} value={draft.strengths} onChange={event => set({ strengths: event.target.value })} />
    <TextArea label="Needs to improve" optional rows={2} value={draft.improvements} onChange={event => set({ improvements: event.target.value })} />
    <TextArea label="Remarks" rows={3} value={draft.remarks} onChange={event => set({ remarks: event.target.value })} error={save.fields.remarks} />
    {save.error && <Alert tone="error">{save.error}</Alert>}
    <div className="row"><Button type="submit" busy={save.busy}>Publish report card</Button><Button variant="secondary" disabled={save.busy} onClick={() => void save.run(false)}>{card?.publishedAt ? 'Unpublish and save as draft' : 'Save draft'}</Button></div></form>
}

export function ReportCardEditor({ studentId }: { studentId: string }) {
  const data = useApi<Data>(`teacher/students/${studentId}/report-cards`)
  const [picked, setPicked] = useState({ courseId: typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('course') ?? '', term: reportTerms[0] as string })
  return <Load from={data}>{value => { const courseId = value.courses.some(item => item.id === picked.courseId) ? picked.courseId : value.courses[0].id; return <section className="stack-md" id="report-card"><Card title="Write a report card"><Form key={`${courseId}-${picked.term}`} studentId={studentId} data={value} courseId={courseId} term={picked.term} onPick={(course, term) => setPicked({ courseId: course, term })} onSaved={data.reload} /></Card>
    {value.cards.length > 0 && <><h2>Report cards you have written</h2><div className="grid-2" style={{ alignItems: 'start' }}>{value.cards.map(card => <ReportCardView key={card.id} card={card} />)}</div></>}</section> }}</Load>
}
