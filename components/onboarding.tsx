'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { roleHome, type CurrentUser } from '../lib/types'
import { api, safeNext, useAction, useApi } from '../lib/client'
import { useSession } from './session'
import { BasicFields, draftFrom, StudentFields, TeacherFields, type ProfileData, type ProfileDraft } from './account'
import { Alert, Button, Load } from './ui'

type Edit = { draft: ProfileDraft; change: (draft: ProfileDraft) => void; errors: Record<string, string> }
type Step = { title: string; text: string; optional?: boolean; valid?: (draft: ProfileDraft) => string; render: (edit: Edit) => React.ReactNode }
export const studentSteps: Step[] = [
  { title: 'About you', text: 'This is how teachers will see you.', valid: draft => draft.name.trim().length < 2 ? 'Enter your full name.' : '', render: edit => <BasicFields {...edit} phone={false} /> },
  { title: 'Education', text: 'Tell us where you are in your studies.', valid: draft => draft.student!.educationLevel ? '' : 'Choose your education level.', render: edit => <StudentFields {...edit} part="about" /> },
  { title: 'Interests and goals', text: 'We use this to recommend courses and track your week.', optional: true, render: edit => <StudentFields {...edit} part="goals" /> },
]
export const teacherSteps: Step[] = [
  { title: 'About you', text: 'Students see this on your course pages.', valid: draft => draft.name.trim().length < 2 ? 'Enter your full name.' : '', render: edit => <BasicFields {...edit} /> },
  { title: 'Teaching profile', text: 'Introduce yourself to future students.', valid: draft => !draft.teacher!.biography.trim() ? 'Write a short biography.' : !draft.teacher!.subjects.length ? 'Choose at least one subject.' : '', render: edit => <TeacherFields {...edit} part="about" /> },
  { title: 'Experience', text: 'Add what helps students trust your teaching.', optional: true, render: edit => <TeacherFields {...edit} part="experience" /> },
]

export function Onboarding({ steps, heading }: { steps: Step[]; heading: string }) {
  const profile = useApi<ProfileData>('account/profile')
  return <div className="stack"><div><h1>{heading}</h1><p className="muted">Your answers are saved after each step, so you can come back later.</p></div><Load from={profile}>{data => <Wizard data={data} steps={steps} />}</Load></div>
}
export function Wizard({ data, steps }: { data: ProfileData; steps: Step[] }) {
  const { setUser } = useSession()
  const router = useRouter()
  const [index, setIndex] = useState(Math.min(data.user.onboardingStep, steps.length - 1))
  const [draft, setDraft] = useState(() => draftFrom(data))
  const [problem, setProblem] = useState('')
  const step = steps[index]
  const last = index === steps.length - 1
  const save = useAction(async () => {
    const { user } = await api<{ user: CurrentUser }>('account/profile', { method: 'PUT', body: { ...draft, onboardingStep: index + 1, completeOnboarding: last } })
    if (!last) { setIndex(index + 1); return }
    const next = safeNext(sessionStorage.getItem('after-onboarding'))
    sessionStorage.removeItem('after-onboarding')
    setUser(user)
    router.replace(next ?? roleHome[user.role])
  })
  const advance = (skip = false) => { const issue = skip ? '' : step.valid?.(draft) ?? ''; setProblem(issue); if (!issue) void save.run() }
  return <><ol className="steps" aria-label="Setup steps">{steps.map((item, position) => <li key={item.title} className={`${position <= index ? 'on' : ''} ${position === index ? 'current' : ''}`} aria-current={position === index ? 'step' : undefined}>{position + 1}. {item.title}</li>)}</ol>
    <form className="card stack" noValidate onSubmit={event => { event.preventDefault(); advance() }}><div><h2>{step.title}</h2><p className="muted">{step.text}</p></div>{step.render({ draft, change: setDraft, errors: save.fields })}{(problem || save.error) && <Alert tone="error">{problem || save.error}</Alert>}
      <div className="spread">{index > 0 ? <Button variant="secondary" onClick={() => { setProblem(''); setIndex(index - 1) }}>Back</Button> : <span />}<div className="row">{step.optional && <Button variant="ghost" disabled={save.busy} onClick={() => advance(true)}>Skip</Button>}<Button type="submit" busy={save.busy}>{last ? 'Finish' : 'Next'}</Button></div></div></form></>
}
