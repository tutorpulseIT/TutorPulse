'use client'

import { Users } from 'lucide-react'
import { api, plural, useApi } from '../../../lib/client'
import { LinkForm, LinkRequests, type ChildrenData } from '../../../components/children'
import { Avatar, Button, ButtonLink, Card, Empty, Load, PageHead, Progress, useFeedback } from '../../../components/ui'

export default function ChildrenPage() {
  const { confirm, toast } = useFeedback()
  const data = useApi<ChildrenData>('parent/children')
  return <div className="stack"><PageHead title="My children" text="You see a child’s record only after they approve your request." /><Load from={data}>{({ children, requests }) => <div className="grid-main"><div className="stack">{children.length ? children.map(child => <article key={child.id} className="card stack-md"><div className="spread"><div className="row-tight"><Avatar name={child.name} fileId={child.avatarFileId} size={48} /><div><h2 style={{ fontSize: 17 }}>{child.name}</h2><span className="muted small">{[child.educationLevel, plural(child.courseCount, 'course')].filter(Boolean).join(' · ')}</span></div></div><div className="row-tight"><ButtonLink size="sm" href={`/parent/overview?child=${child.id}`}>View progress</ButtonLink><Button size="sm" variant="ghost" className="danger" onClick={() => confirm({ title: `Unlink ${child.name}?`, text: 'You will stop seeing their record and receiving updates. To link again, they must approve a new request.', confirm: 'Unlink', danger: true, action: async () => { await api(`parent/links/${child.linkId}`, { method: 'DELETE' }); toast('Child unlinked.'); data.reload() } })}>Unlink</Button></div></div><Progress value={child.progress} label={`${child.name}'s overall progress`} /></article>) : <div className="card"><Empty icon={<Users size={20} />} title="No linked children yet" text="Send a request with your child’s email address." /></div>}<LinkRequests requests={requests} onDone={data.reload} /></div><Card title="Link a child"><LinkForm onDone={data.reload} /></Card></div>}</Load></div>
}
