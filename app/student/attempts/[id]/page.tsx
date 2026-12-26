'use client'

import { use, useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Timer, XCircle } from 'lucide-react'
import { api, plural, useAction, useApi } from '../../../../lib/client'
import { Alert, Badge, Button, ButtonLink, Card, Load, PageHead, Progress, useFeedback } from '../../../../components/ui'

type Question = { id: string; prompt: string; marks: number; multiple: boolean; selected: string[]; explanation: string | null; correct: boolean | null; options: Array<{ id: string; label: string; isCorrect?: boolean }> }
type Data = { quiz: { id: string; title: string; courseTitle: string; passingPercent: number; showAnswers: boolean }; questions: Question[]; attempt: { id: string; submittedAt: string | null; remainingSeconds: number | null; score: number; maxScore: number; percent: number; passed: boolean } }

export default function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const attempt = useApi<Data>(`student/attempts/${id}`)
  return <Load from={attempt}>{data => data.attempt.submittedAt ? <ResultView data={data} /> : <QuizRunner data={data} onDone={attempt.reload} />}</Load>
}

function QuizRunner({ data, onDone }: { data: Data; onDone: () => void }) {
  const { confirm } = useFeedback()
  const { attempt, questions, quiz } = data
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string[]>>(() => Object.fromEntries(questions.map(question => [question.id, question.selected])))
  const [remaining, setRemaining] = useState(attempt.remainingSeconds)
  const [saveError, setSaveError] = useState(false)
  const latest = useRef(answers)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const payload = () => Object.entries(latest.current).filter(([, optionIds]) => optionIds.length).map(([questionId, optionIds]) => ({ questionId, optionIds }))
  const submit = useCallback(async () => { await queue.current; await api(`student/attempts/${attempt.id}/submit`, { method: 'POST', body: { answers: payload() } }); onDone() }, [attempt.id, onDone])
  const auto = useAction(submit)
  const finish = useRef(auto.run)
  useEffect(() => { finish.current = auto.run })
  const initial = attempt.remainingSeconds
  useEffect(() => {
    if (initial === null) return
    const end = Date.now() + initial * 1000
    let done = false
    const timer = setInterval(() => { const left = Math.max(0, Math.round((end - Date.now()) / 1000)); setRemaining(left); if (left === 0 && !done) { done = true; clearInterval(timer); void finish.current() } }, 500)
    return () => clearInterval(timer)
  }, [initial])
  const choose = (question: Question, option: string) => {
    const current = answers[question.id] ?? []
    const optionIds = question.multiple ? current.includes(option) ? current.filter(item => item !== option) : [...current, option] : [option]
    const next = { ...answers, [question.id]: optionIds }
    setAnswers(next); latest.current = next
    // Saves run one after another so an older choice can never overwrite a newer one.
    queue.current = queue.current.then(() => api(`student/attempts/${attempt.id}/answers`, { method: 'PUT', body: { answers: [{ questionId: question.id, optionIds }] } })).then(() => setSaveError(false), () => setSaveError(true))
  }
  const question = questions[index]
  const answered = questions.filter(item => answers[item.id]?.length).length
  const left = questions.length - answered
  return <div className="stack"><PageHead title={quiz.title} text={quiz.courseTitle}>{remaining !== null && <Badge plain tone={remaining < 60 ? 'error' : 'primary'}><Timer size={14} aria-hidden /><span role="timer" className="num">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span></Badge>}</PageHead>
    <Progress value={Math.round(100 * answered / questions.length)} label="Questions answered" />{saveError && <Alert tone="warning">Your last answer was not saved. Keep going: it is sent again when you submit.</Alert>}{auto.error && <Alert tone="error">{auto.error} <Button size="sm" variant="secondary" busy={auto.busy} onClick={() => void auto.run()}>Submit again</Button></Alert>}
    <div className="grid-main"><section className="card stack"><fieldset style={{ border: 0, margin: 0, padding: 0 }} className="stack-md"><legend style={{ padding: 0 }}><span className="muted small">Question {index + 1} of {questions.length} · {plural(question.marks, 'mark')}</span><h2 style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{question.prompt}</h2>{question.multiple && <span className="muted">Choose all that apply.</span>}</legend>{question.options.map(option => <label key={option.id} className="option"><input type={question.multiple ? 'checkbox' : 'radio'} name={question.id} checked={answers[question.id]?.includes(option.id) ?? false} onChange={() => choose(question, option.id)} /><span>{option.label}</span></label>)}</fieldset>
      <div className="spread"><Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft size={16} aria-hidden />Previous</Button>{index < questions.length - 1 ? <Button onClick={() => setIndex(index + 1)}>Next<ChevronRight size={16} aria-hidden /></Button> : <Button busy={auto.busy} onClick={() => confirm({ title: 'Submit your quiz?', text: left ? `${plural(left, 'question')} ${left === 1 ? 'is' : 'are'} unanswered. You cannot change answers after submitting.` : 'You answered every question. You cannot change answers after submitting.', confirm: 'Submit quiz', action: submit })}>Submit quiz</Button>}</div></section>
      <Card title="Questions"><nav className="q-nav" aria-label="Questions">{questions.map((item, position) => <button key={item.id} type="button" className={answers[item.id]?.length ? 'answered' : ''} aria-current={position === index ? 'step' : undefined} aria-label={`Question ${position + 1}${answers[item.id]?.length ? ', answered' : ''}`} onClick={() => setIndex(position)}>{position + 1}</button>)}</nav></Card></div></div>
}

function ResultView({ data: { attempt, quiz, questions } }: { data: Data }) {
  return <div className="stack"><PageHead crumbs={[{ label: 'Quizzes', href: '/student/quizzes' }, { label: quiz.title, href: `/student/quizzes/${quiz.id}` }]} title="Quiz result" text={quiz.courseTitle} />
    <div className="card center stack-sm" style={{ justifyItems: 'center', padding: 40 }}><Badge tone={attempt.passed ? 'success' : 'error'}>{attempt.passed ? 'Passed' : 'Not passed'}</Badge><strong style={{ fontSize: 48, fontFamily: 'var(--heading)', lineHeight: 1.1 }}>{attempt.percent}%</strong><p className="muted">{attempt.score} of {plural(attempt.maxScore, 'mark')}. {quiz.passingPercent}% was needed to pass.</p><div className="row"><ButtonLink href={`/student/quizzes/${quiz.id}`} variant="secondary">All attempts</ButtonLink><ButtonLink href="/student/results">My results</ButtonLink></div></div>
    {quiz.showAnswers ? questions.map((question, index) => <section key={question.id} className="card stack-md"><div className="spread" style={{ alignItems: 'flex-start' }}><h2 style={{ fontSize: 17, whiteSpace: 'pre-wrap' }} className="grow">{index + 1}. {question.prompt}</h2><Badge tone={question.correct ? 'success' : 'error'}>{question.correct ? `+${question.marks}` : '0 marks'}</Badge></div>{question.options.map(option => { const chosen = question.selected.includes(option.id); return <div key={option.id} className={`option static ${option.isCorrect ? 'right' : chosen ? 'wrong' : ''}`}>{option.isCorrect ? <CheckCircle2 size={18} aria-hidden /> : chosen ? <XCircle size={18} aria-hidden /> : <span style={{ width: 18 }} />}<span className="grow">{option.label}</span><span className="small strong">{option.isCorrect ? chosen ? 'Your answer, correct' : 'Correct answer' : chosen ? 'Your answer' : ''}</span></div> })}{question.explanation && <Alert>{question.explanation}</Alert>}</section>) : <Alert>Your teacher has chosen not to show the answers for this quiz.</Alert>}</div>
}
