'use client'

import { useState } from 'react'
import { KeyRound, Users } from 'lucide-react'
import { api, plural, useApi } from '../../../lib/client'
import { AddChild, ChildPassword, type Child, type ChildrenData } from '../../../components/children'
import { ParentRequests, SentRequests, useReloadOnReturn } from '../../../components/family'
import { Avatar, Button, ButtonLink, Card, Empty, Load, PageHead, Progress, useFeedback } from '../../../components/ui'

export default function ChildrenPage() {
  const { confirm, toast } = useFeedback()
  const data = useApi<ChildrenData>('parent/children')
  const [password, setPassword] = useState<Child | null>(null)
  useReloadOnReturn(data.reload)
  const unlink = (child: Child) => confirm({ title: `Unlink ${child.name}?`, text: 'You will stop seeing their record and receiving updates. To link again, they must approve a new request.', confirm: 'Unlink', danger: true, action: async () => { await api(`parent/links/${child.linkId}`, { method: 'DELETE' }); toast('Child unlinked.'); data.reload() } })
  return <div className="stack"><PageHead title="My children" text="Create accounts, connect with your children and enroll them in courses." /><Load from={data}>{({ children, requests, incoming }) => <><ParentRequests people={incoming} onDone={data.reload} /><div className="grid-main"><div className="stack">
    {children.length ? children.map(child => <article key={child.id} className="card stack-md"><div className="row-tight" style={{ gap: 12 }}><Avatar name={child.name} fileId={child.avatarFileId} size={48} /><div style={{ minWidth: 0 }}><h2 style={{ fontSize: 17 }}>{child.name}</h2><span className="muted small">{[child.educationLevel, plural(child.courseCount, 'course'), child.username && `Username: ${child.username}`].filter(Boolean).join(' · ')}</span></div></div><Progress value={child.progress} label={`${child.name}'s overall progress`} />
      <div className="row"><ButtonLink size="sm" href={`/parent/overview?child=${child.id}`}>View progress</ButtonLink><ButtonLink size="sm" variant="secondary" href={`/parent/explore?child=${child.id}`}>Enroll in a course</ButtonLink>{child.managed ? <Button size="sm" variant="ghost" onClick={() => setPassword(child)}><KeyRound size={16} aria-hidden />Change password</Button> : <Button size="sm" variant="ghost" className="danger" onClick={() => unlink(child)}>Unlink</Button>}</div></article>) : <div className="card"><Empty icon={<Users size={20} />} title="No children yet" text="Create an account for your child, or connect to one they already have." /></div>}<SentRequests requests={requests} path="parent/links" onDone={data.reload} /></div>
    <Card title="Add a child"><AddChild onDone={data.reload} /></Card></div></>}</Load>{password && <ChildPassword child={password} onClose={() => setPassword(null)} />}</div>
}
