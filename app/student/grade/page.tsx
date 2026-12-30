'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, useAction } from '../../../lib/client'
import { studentGroups } from '../../../lib/models'
import { useSession } from '../../../components/session'
import { Alert, Button } from '../../../components/ui'

const stages = [['Pre-primary', studentGroups.slice(0, 3)], ['Primary', studentGroups.slice(3, 8)], ['Middle and secondary', studentGroups.slice(8, 13)], ['Senior secondary and diploma', studentGroups.slice(13)]] as const

export default function GradePage() {
  const { user, refresh } = useSession()
  const router = useRouter()
  const [picked, setPicked] = useState('')
  const save = useAction(async () => {
    if (!picked) throw new Error('Choose your class to continue.')
    await api('student/class', { method: 'PUT', body: { classGroup: picked } })
    await refresh()
    router.replace('/student/dashboard')
  })
  // The class is chosen once, so there is nothing to do here afterwards.
  useEffect(() => { if (user?.classGroup) router.replace('/student/dashboard') }, [user?.classGroup, router])
  return <form className="stack" onSubmit={event => { event.preventDefault(); void save.run() }}><div><h1>Which class are you in?</h1><p className="muted">You can enroll only in courses for your class, so choose carefully. To change it later, ask your parent or TutorPulse support.</p></div>
    <div className="card stack-md">{stages.map(([stage, groups]) => <fieldset key={stage} className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}><legend className="field-label" style={{ marginBottom: 8 }}>{stage}</legend><div className="chips">{groups.map(group => <button key={group} type="button" className="chip" aria-pressed={picked === group} onClick={() => setPicked(group)}>{group}</button>)}</div></fieldset>)}
      {save.error && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" size="lg" busy={save.busy}>Continue</Button></div></div></form>
}
