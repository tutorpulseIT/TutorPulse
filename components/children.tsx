'use client'

import type { ReactNode } from 'react'
import { UserPlus, Users } from 'lucide-react'
import { api, formatDate, useAction, useApi, useQuery } from '../lib/client'
import { Alert, Avatar, Button, ButtonLink, Card, Empty, Load, PageHead, Status, TextField, useFeedback } from './ui'

export type Child = { id: string; name: string; avatarFileId: string | null; educationLevel: string | null; linkId: string; courseCount: number; progress: number }
export type ChildrenData = { children: Child[]; requests: Array<{ id: string; email: string; status: string; createdAt: string }> }

// Every academic page shows one child at a time; the choice stays in the URL and is remembered between pages.
export function ChildPage({ title, text, children }: { title: string; text: string; children: (child: Child) => ReactNode }) {
  const query = useQuery()
  const data = useApi<ChildrenData>('parent/children')
  return <div className="stack"><PageHead title={title} text={text} /><Load from={data}>{({ children: list }) => {
    if (!list.length) return <NoChildren />
    const stored = typeof window === 'undefined' ? null : sessionStorage.getItem('child')
    const child = list.find(item => item.id === query.get('child')) ?? list.find(item => item.id === stored) ?? list[0]
    return <>{list.length > 1 && <div className="chips" role="group" aria-label="Choose a child">{list.map(item => <button key={item.id} type="button" className="chip" aria-pressed={item.id === child.id} onClick={() => { sessionStorage.setItem('child', item.id); query.set({ child: item.id }) }}><Avatar name={item.name} fileId={item.avatarFileId} size={24} />{item.name}</button>)}</div>}{list.length === 1 && <p className="strong">{child.name}</p>}<div className="stack" key={child.id}>{children(child)}</div></>
  }}</Load></div>
}
export function NoChildren() { return <div className="card"><Empty icon={<Users size={20} />} title="Link your child’s account" text="Once your child approves your request, their progress, assignments and results appear here."><ButtonLink href="/parent/children">Link a child</ButtonLink></Empty></div> }
export function LinkForm({ onDone }: { onDone: () => void }) {
  const { toast } = useFeedback()
  const send = useAction(async (form: HTMLFormElement) => { const { message } = await api<{ message: string }>('parent/children', { method: 'POST', body: { email: new FormData(form).get('email') } }); form.reset(); toast(message); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void send.run(event.currentTarget) }}><TextField name="email" type="email" label="Your child’s email" hint="Use the email on their student account. They approve the request in Settings, under Family access." error={send.fields.email} />{send.error && !send.fields.email && <Alert tone="error">{send.error}</Alert>}<div><Button type="submit" busy={send.busy}><UserPlus size={16} aria-hidden />Send request</Button></div></form>
}
export function LinkRequests({ requests, onDone }: { requests: ChildrenData['requests']; onDone: () => void }) {
  const { confirm, toast } = useFeedback()
  if (!requests.length) return null
  return <Card title="Requests"><ul className="list">{requests.map(item => <li key={item.id} className="spread"><div><div className="strong">{item.email}</div><span className="muted small">Sent {formatDate(item.createdAt)}</span></div><div className="row-tight"><Status value={item.status} label={item.status === 'pending' ? 'Waiting for approval' : 'Declined'} />{item.status === 'pending' && <Button size="sm" variant="secondary" onClick={() => confirm({ title: 'Cancel this request?', text: `Your request to ${item.email} will be withdrawn.`, confirm: 'Cancel request', danger: true, action: async () => { await api(`parent/links/${item.id}`, { method: 'DELETE' }); toast('Request cancelled.'); onDone() } })}>Cancel</Button>}</div></li>)}</ul></Card>
}
