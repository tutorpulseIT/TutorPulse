'use client'

import { useState, type ReactNode } from 'react'
import { UserPlus, Users } from 'lucide-react'
import { api, useAction, useApi, useQuery } from '../lib/client'
import { studentGroups } from '../lib/models'
import type { SentRequest } from './family'
import { Alert, Avatar, Button, ButtonLink, Checkbox, Empty, Load, PageHead, SelectField, Tabs, TextField, useFeedback } from './ui'

export type Child = { id: string; name: string; avatarFileId: string | null; educationLevel: string | null; linkId: string; classGroup: string | null; managed: boolean; courseCount: number; progress: number }
export type ChildrenData = { children: Child[]; requests: SentRequest[]; incoming: Array<{ id: string; name: string; email: string; createdAt: string }> }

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
export function NoChildren() { return <div className="card"><Empty icon={<Users size={20} />} title="Add your child" text="Add a young child and choose their class, or connect to an account your child already has."><ButtonLink href="/parent/children">Add a child</ButtonLink></Empty></div> }

export function AddChild({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState('create')
  return <div className="stack-md"><Tabs label="How to add a child" value={mode} onChange={setMode} tabs={[{ value: 'create', label: 'No email' }, { value: 'link', label: 'Has an email' }]} />{mode === 'create' ? <CreateChild onDone={onDone} /> : <LinkForm onDone={onDone} />}</div>
}
function CreateChild({ onDone }: { onDone: () => void }) {
  const [created, setCreated] = useState<{ id: string; name: string; classGroup: string } | null>(null)
  const open = useOpenChild()
  const create = useAction(async (form: HTMLFormElement) => {
    const data = Object.fromEntries(new FormData(form))
    setCreated((await api<{ child: { id: string; name: string; classGroup: string } }>('parent/children/profiles', { method: 'POST', body: { ...data, guardian: data.guardian === 'on' } })).child); onDone()
  })
  if (created) return <div className="stack-md"><Alert tone="success"><b>{created.name}</b> was added in <b>{created.classGroup}</b>.</Alert><div className="row"><Button size="sm" busy={open.busy} onClick={() => void open.run(created.id)}>Start learning as {created.name}</Button><Button size="sm" variant="secondary" onClick={() => setCreated(null)}>Add another child</Button></div>{open.error && <Alert tone="error">{open.error}</Alert>}</div>
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void create.run(event.currentTarget) }}><p className="muted small">No email or password is needed. You open your child’s learning from your own login.</p><TextField name="name" label="Child’s full name" autoComplete="off" maxLength={120} error={create.fields.name} />
    <SelectField name="classGroup" label="Class" placeholder="Choose a class" defaultValue="" options={studentGroups.map(value => ({ value, label: value }))} error={create.fields.classGroup} />
    <div className="field"><Checkbox name="guardian" label="I am this child’s parent or guardian." />{create.fields.guardian && <span className="error" role="alert">{create.fields.guardian}</span>}</div>{create.error && !Object.keys(create.fields).length && <Alert tone="error">{create.error}</Alert>}<div><Button type="submit" busy={create.busy}><UserPlus size={16} aria-hidden />Add child</Button></div></form>
}
// Switches this browser to the child's dashboard. A full page load clears the parent's data from the screen.
export function useOpenChild() {
  return useAction(async (id: string) => {
    await api(`parent/children/${id}/session`, { method: 'POST' })
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/student/dashboard')
  })
}
function LinkForm({ onDone }: { onDone: () => void }) {
  const { toast } = useFeedback()
  const send = useAction(async (form: HTMLFormElement) => { const { message } = await api<{ message: string }>('parent/children', { method: 'POST', body: { email: new FormData(form).get('email') } }); form.reset(); toast(message); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void send.run(event.currentTarget) }}><TextField name="email" type="email" label="Your child’s email" hint="Use the email on their student account. They approve or deny it on their dashboard." error={send.fields.email} />{send.error && !send.fields.email && <Alert tone="error">{send.error}</Alert>}<div><Button type="submit" busy={send.busy}><UserPlus size={16} aria-hidden />Send request</Button></div></form>
}
