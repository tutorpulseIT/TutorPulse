'use client'

import { useEffect } from 'react'
import { HeartHandshake, UserPlus } from 'lucide-react'
import { api, formatDate, useAction, useApi } from '../lib/client'
import { useSession } from './session'
import { Alert, Avatar, Button, Card, Empty, Load, PageHead, Status, TextField, useFeedback } from './ui'

type Person = { id: string; name: string; email: string; createdAt: string }
export type SentRequest = { id: string; email: string; status: string; createdAt: string }
type FamilyData = { links: Array<Person & { status: string; manages: boolean }>; requests: SentRequest[]; managed: boolean }

// Requests can arrive while the page is open, so they are checked again when the person returns to it.
export function useReloadOnReturn(reload: () => void) {
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [reload])
}

export function RequestCard({ people, text, onDecide }: { people: Person[]; text: string; onDecide: (person: Person, approve: boolean) => void }) {
  if (!people.length) return null
  return <section className="card request-card stack-md" aria-label="Family requests"><div className="row-tight" style={{ gap: 12 }}><span className="icon-tile amber"><HeartHandshake size={20} aria-hidden /></span><div><h2 style={{ fontSize: 17 }}>{people.length === 1 ? 'Family request' : `${people.length} family requests`}</h2><p className="muted small">{text}</p></div></div>
    <ul className="list">{people.map(person => <li key={person.id} className="spread"><div className="row-tight" style={{ gap: 12 }}><Avatar name={person.name} /><div style={{ minWidth: 0 }}><div className="strong">{person.name}</div><div className="muted small" style={{ overflowWrap: 'anywhere' }}>{person.email} · Sent {formatDate(person.createdAt)}</div></div></div><div className="row-tight"><Button onClick={() => onDecide(person, true)}>Approve<span className="sr-only"> {person.name}</span></Button><Button variant="secondary" onClick={() => onDecide(person, false)}>Deny<span className="sr-only"> {person.name}</span></Button></div></li>)}</ul></section>
}
export function SentRequests({ requests, path, onDone }: { requests: SentRequest[]; path: string; onDone: () => void }) {
  const { confirm, toast } = useFeedback()
  if (!requests.length) return null
  return <Card title="Requests you sent"><ul className="list">{requests.map(item => <li key={item.id} className="spread"><div style={{ minWidth: 0 }}><div className="strong" style={{ overflowWrap: 'anywhere' }}>{item.email}</div><span className="muted small">Sent {formatDate(item.createdAt)}</span></div><div className="row-tight"><Status value={item.status} label={item.status === 'pending' ? 'Waiting for approval' : 'Denied'} />{item.status === 'pending' && <Button size="sm" variant="secondary" onClick={() => confirm({ title: 'Cancel this request?', text: `Your request to ${item.email} will be withdrawn.`, confirm: 'Cancel request', danger: true, action: async () => { await api(`${path}/${item.id}`, { method: 'DELETE' }); toast('Request cancelled.'); onDone() } })}>Cancel</Button>}</div></li>)}</ul></Card>
}

function useFamilyDecision(onDone: () => void) {
  const { confirm, toast } = useFeedback()
  const { refresh } = useSession()
  return (person: Person, decision: 'approve' | 'reject' | 'remove') => confirm({
    title: { approve: `Connect with ${person.name}?`, reject: `Deny ${person.name}?`, remove: `Remove ${person.name}?` }[decision],
    text: { approve: `${person.name} (${person.email}) will see your courses, progress, assignments and grades, and can enroll you in courses. Approve only a parent or guardian you know.`, reject: `${person.name} will not see any of your information.`, remove: `${person.name} will immediately lose access to your academic record.` }[decision],
    confirm: { approve: 'Give access', reject: 'Deny request', remove: 'Remove access' }[decision], danger: decision !== 'approve',
    action: async () => { await api(`student/parents/${person.id}`, { method: 'POST', body: { decision } }); toast({ approve: `${person.name} is now connected.`, reject: 'Request denied.', remove: 'Access removed.' }[decision]); onDone(); await refresh() },
  })
}
const askText = 'They want to follow your learning. Approve only someone you know.'

export function StudentRequests() {
  const data = useApi<FamilyData>('student/parents')
  const decide = useFamilyDecision(data.reload)
  useReloadOnReturn(data.reload)
  return <RequestCard people={(data.data?.links ?? []).filter(link => link.status === 'pending')} text={askText} onDecide={(person, approve) => decide(person, approve ? 'approve' : 'reject')} />
}

export function StudentFamily() {
  const data = useApi<FamilyData>('student/parents')
  const decide = useFamilyDecision(data.reload)
  useReloadOnReturn(data.reload)
  return <div className="stack"><PageHead title="Family" text="Choose which parents or guardians can follow your learning." /><Load from={data}>{({ links, requests, managed }) => {
    const connected = links.filter(link => link.status === 'approved')
    return <><RequestCard people={links.filter(link => link.status === 'pending')} text={askText} onDecide={(person, approve) => decide(person, approve ? 'approve' : 'reject')} />
      <div className="grid-main"><div className="stack"><Card title="Connected family">{connected.length ? <ul className="list">{connected.map(link => <li key={link.id} className="spread"><div className="row-tight" style={{ gap: 12 }}><Avatar name={link.name} /><div style={{ minWidth: 0 }}><div className="strong">{link.name}</div><div className="muted small" style={{ overflowWrap: 'anywhere' }}>{link.email}</div></div></div>{link.manages ? <Status value="active" label="Looks after your account" /> : <Button size="sm" variant="secondary" onClick={() => decide(link, 'remove')}>Remove</Button>}</li>)}</ul> : <Empty compact icon={<HeartHandshake size={20} />} title="No family connected yet" text="Only you, your teachers and the platform administrators can see your record." />}</Card><SentRequests requests={requests} path="student/parents" onDone={data.reload} /></div>
        {managed ? <Card title="Your account"><p className="muted">A parent created this account for you. If you forget your password, ask them to choose a new one.</p></Card> : <Card title="Ask a parent to connect"><AskParent onDone={data.reload} /></Card>}</div></>
  }}</Load></div>
}
function AskParent({ onDone }: { onDone: () => void }) {
  const { toast } = useFeedback()
  const send = useAction(async (form: HTMLFormElement) => { const { message } = await api<{ message: string }>('student/parents', { method: 'POST', body: { email: new FormData(form).get('email') } }); form.reset(); toast(message); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void send.run(event.currentTarget) }}><TextField name="email" type="email" label="Your parent’s email" hint="Use the email on their parent account. They approve or deny it on their dashboard." error={send.fields.email} />{send.error && !send.fields.email && <Alert tone="error">{send.error}</Alert>}<div><Button type="submit" busy={send.busy}><UserPlus size={16} aria-hidden />Send request</Button></div></form>
}

export function ParentRequests({ people, onDone }: { people: Person[]; onDone: () => void }) {
  const { confirm, toast } = useFeedback()
  const { refresh } = useSession()
  const decide = (person: Person, approve: boolean) => confirm({
    title: approve ? `Connect with ${person.name}?` : `Deny ${person.name}?`, text: approve ? `You will see ${person.name}’s progress, assignments and grades, and can enroll them in courses.` : `${person.name} will be told that the request was denied.`,
    confirm: approve ? 'Connect' : 'Deny request', danger: !approve,
    action: async () => { await api(`parent/requests/${person.id}`, { method: 'POST', body: { decision: approve ? 'approve' : 'reject' } }); toast(approve ? `${person.name} is now connected.` : 'Request denied.'); onDone(); await refresh() },
  })
  return <RequestCard people={people} text="They want you to follow their learning." onDecide={decide} />
}
