'use client'

import { useRouter } from 'next/navigation'
import { roleHome, type CurrentUser } from '../../../lib/types'
import { api, useAction, useApi } from '../../../lib/client'
import { useSession } from '../../../components/session'
import { BasicFields, draftFrom, type ProfileData } from '../../../components/account'
import { AddChild, type ChildrenData } from '../../../components/children'
import { ParentRequests, SentRequests } from '../../../components/family'
import { Alert, Button, Card, Load } from '../../../components/ui'
import { useState } from 'react'

export default function ParentOnboarding() {
  const profile = useApi<ProfileData>('account/profile')
  return <div className="stack"><div><h1>Set up your family account</h1><p className="muted">Add your details, then add your child.</p></div><Load from={profile}>{data => <Setup data={data} />}</Load></div>
}
function Setup({ data }: { data: ProfileData }) {
  const { setUser } = useSession()
  const router = useRouter()
  const [step, setStep] = useState(Math.min(data.user.onboardingStep, 1))
  const [draft, setDraft] = useState(() => draftFrom(data))
  const links = useApi<ChildrenData>(step === 1 ? 'parent/children' : null)
  const save = useAction(async (done: boolean) => {
    const { user } = await api<{ user: CurrentUser }>('account/profile', { method: 'PUT', body: { ...draft, onboardingStep: done ? 2 : 1, completeOnboarding: done } })
    if (!done) { setStep(1); return }
    sessionStorage.removeItem('after-onboarding'); setUser(user); router.replace(roleHome.Parent)
  })
  return <><ol className="steps" aria-label="Setup steps">{['Your details', 'Add your child'].map((title, index) => <li key={title} className={index <= step ? 'on' : ''} aria-current={index === step ? 'step' : undefined}>{index + 1}. {title}</li>)}</ol>
    {step === 0 ? <form className="card stack" noValidate onSubmit={event => { event.preventDefault(); void save.run(false) }}><BasicFields draft={draft} change={setDraft} errors={save.fields} />{save.error && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Next</Button></div></form>
      : <><Card title="Add your child"><AddChild onDone={links.reload} /></Card><Load from={links}>{({ requests, incoming }) => <><ParentRequests people={incoming} onDone={links.reload} /><SentRequests requests={requests} path="parent/links" onDone={links.reload} /></>}</Load>{save.error && <Alert tone="error">{save.error}</Alert>}<div className="spread"><Button variant="secondary" onClick={() => setStep(0)}>Back</Button><div className="row-tight"><span className="muted small">You can add a child later.</span><Button busy={save.busy} onClick={() => void save.run(true)}>Finish</Button></div></div></>}</>
}
