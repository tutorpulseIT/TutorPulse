'use client'

import { useState, type ReactNode } from 'react'
import { UserPlus, Users } from 'lucide-react'
import { api, useAction, useApi, useQuery } from '../lib/client'
import { educationLevels } from './account'
import type { SentRequest } from './family'
import { Alert, Avatar, Button, ButtonLink, Checkbox, Empty, Load, Modal, PageHead, PasswordField, SelectField, Tabs, TextField, useFeedback } from './ui'

export type Child = { id: string; name: string; avatarFileId: string | null; educationLevel: string | null; linkId: string; username: string | null; managed: boolean; courseCount: number; progress: number }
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
export function NoChildren() { return <div className="card"><Empty icon={<Users size={20} />} title="Add your child" text="Create an account for a child without an email address, or connect to an account your child already has."><ButtonLink href="/parent/children">Add a child</ButtonLink></Empty></div> }

export function AddChild({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState('create')
  return <div className="stack-md"><Tabs label="How to add a child" value={mode} onChange={setMode} tabs={[{ value: 'create', label: 'New account' }, { value: 'link', label: 'Has an account' }]} />{mode === 'create' ? <CreateChild onDone={onDone} /> : <LinkForm onDone={onDone} />}</div>
}
function CreateChild({ onDone }: { onDone: () => void }) {
  const [created, setCreated] = useState<{ id: string; name: string; username: string } | null>(null)
  const create = useAction(async (form: HTMLFormElement) => {
    const data = Object.fromEntries(new FormData(form))
    setCreated((await api<{ child: { id: string; name: string; username: string } }>('parent/children/accounts', { method: 'POST', body: { ...data, guardian: data.guardian === 'on' } })).child); onDone()
  })
  if (created) return <div className="stack-md"><Alert tone="success"><b>{created.name}’s account is ready.</b> They sign in on the login page with the username <b>{created.username}</b> and the password you chose.</Alert><div className="row"><ButtonLink href="/parent/explore" size="sm">Enroll in a course</ButtonLink><Button size="sm" variant="secondary" onClick={() => setCreated(null)}>Add another child</Button></div></div>
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void create.run(event.currentTarget) }}><p className="muted small">For younger children without an email address.</p><TextField name="name" label="Child’s full name" autoComplete="off" maxLength={120} error={create.fields.name} /><TextField name="username" label="Username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={30} placeholder="For example: aarav.sharma" hint="Your child signs in with this." error={create.fields.username} />
    <SelectField name="educationLevel" label="Education level" defaultValue="Primary school" options={educationLevels.map(value => ({ value, label: value }))} error={create.fields.educationLevel} /><PasswordField name="password" label="Child’s password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={create.fields.password} /><PasswordField name="confirmPassword" label="Confirm child’s password" autoComplete="new-password" error={create.fields.confirmPassword} />
    <div className="field"><Checkbox name="guardian" label="I am this child’s parent or guardian." />{create.fields.guardian && <span className="error" role="alert">{create.fields.guardian}</span>}</div>{create.error && !Object.keys(create.fields).length && <Alert tone="error">{create.error}</Alert>}<div><Button type="submit" busy={create.busy}><UserPlus size={16} aria-hidden />Create child account</Button></div></form>
}
function LinkForm({ onDone }: { onDone: () => void }) {
  const { toast } = useFeedback()
  const send = useAction(async (form: HTMLFormElement) => { const { message } = await api<{ message: string }>('parent/children', { method: 'POST', body: { email: new FormData(form).get('email') } }); form.reset(); toast(message); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void send.run(event.currentTarget) }}><TextField name="email" type="email" label="Your child’s email" hint="Use the email on their student account. They approve or deny it on their dashboard." error={send.fields.email} />{send.error && !send.fields.email && <Alert tone="error">{send.error}</Alert>}<div><Button type="submit" busy={send.busy}><UserPlus size={16} aria-hidden />Send request</Button></div></form>
}
export function ChildPassword({ child, onClose }: { child: Child; onClose: () => void }) {
  const { toast } = useFeedback()
  const save = useAction(async (form: HTMLFormElement) => { await api(`parent/children/${child.id}/password`, { method: 'PUT', body: Object.fromEntries(new FormData(form)) }); toast(`${child.name}’s password was changed.`); onClose() })
  return <Modal title={`New password for ${child.name}`} onClose={onClose}><form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run(event.currentTarget) }}><p className="muted">{child.name} will be signed out and must use the new password.</p><PasswordField name="password" label="New password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={save.fields.password} /><PasswordField name="confirmPassword" label="Confirm new password" autoComplete="new-password" error={save.fields.confirmPassword} />{save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Change password</Button></div></form></Modal>
}
