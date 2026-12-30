'use client'

import { Users } from 'lucide-react'
import { api, plural, useAction, useApi } from '../../../lib/client'
import { studentGroups } from '../../../lib/models'
import { AddChild, useOpenChild, type Child, type ChildrenData } from '../../../components/children'
import { ParentRequests, SentRequests, useReloadOnReturn } from '../../../components/family'
import { Alert, Avatar, Button, ButtonLink, Card, Empty, Load, PageHead, Progress, SelectField, useFeedback } from '../../../components/ui'

export default function ChildrenPage() {
  const { confirm, toast } = useFeedback()
  const data = useApi<ChildrenData>('parent/children')
  const open = useOpenChild()
  const setClass = useAction(async (child: Child, classGroup: string) => { await api(`parent/children/${child.id}/class`, { method: 'PUT', body: { classGroup } }); toast(`${child.name} is now in ${classGroup}.`); data.reload() })
  useReloadOnReturn(data.reload)
  const unlink = (child: Child) => confirm({ title: `Unlink ${child.name}?`, text: 'You will stop seeing their record and receiving updates. To link again, they must approve a new request.', confirm: 'Unlink', danger: true, action: async () => { await api(`parent/links/${child.linkId}`, { method: 'DELETE' }); toast('Child unlinked.'); data.reload() } })
  return <div className="stack"><PageHead title="My children" text="Add your children, choose their classes and open their learning." /><Load from={data}>{({ children, requests, incoming }) => <><ParentRequests people={incoming} onDone={data.reload} /><div className="grid-main"><div className="stack">
    {children.length ? children.map(child => <article key={child.id} className="card stack-md"><div className="row-tight" style={{ gap: 12 }}><Avatar name={child.name} fileId={child.avatarFileId} size={48} /><div style={{ minWidth: 0 }}><h2 style={{ fontSize: 17 }}>{child.name}</h2><span className="muted small">{[child.classGroup ?? child.educationLevel, plural(child.courseCount, 'course')].filter(Boolean).join(' · ')}</span></div></div><Progress value={child.progress} label={`${child.name}'s overall progress`} />
      {child.managed && <SelectField label={`Class for ${child.name}`} placeholder="Choose a class" disabled={setClass.busy} value={child.classGroup ?? ''} options={studentGroups.map(value => ({ value, label: value }))} onChange={event => { if (event.target.value) void setClass.run(child, event.target.value) }} />}
      <div className="row">{child.managed && <Button size="sm" busy={open.busy} onClick={() => void open.run(child.id)}>Start learning as {child.name}</Button>}<ButtonLink size="sm" href={`/parent/overview?child=${child.id}`}>View progress</ButtonLink><ButtonLink size="sm" variant="secondary" href={`/parent/explore?child=${child.id}`}>Enroll in a course</ButtonLink>{!child.managed && <Button size="sm" variant="ghost" className="danger" onClick={() => unlink(child)}>Unlink</Button>}</div></article>) : <div className="card"><Empty icon={<Users size={20} />} title="No children yet" text="Add your child and choose their class, or connect to an account they already have." /></div>}<SentRequests requests={requests} path="parent/links" onDone={data.reload} /></div>
    <Card title="Add a child"><AddChild onDone={data.reload} /></Card></div>{(open.error || setClass.error) && <Alert tone="error">{open.error || setClass.error}</Alert>}</>}</Load></div>
}
