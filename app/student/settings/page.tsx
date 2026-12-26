'use client'

import { api, formatDate, useApi } from '../../../lib/client'
import { AccountCard, NotificationPreferences, PasswordCard } from '../../../components/account'
import { Button, ButtonLink, Card, Empty, Load, PageHead, Status, useFeedback } from '../../../components/ui'

type Link = { id: string; status: string; createdAt: string; name: string; email: string }
export default function StudentSettings() {
  return <div className="stack"><PageHead title="Settings" text="Control your account, notifications and family access."><ButtonLink variant="secondary" href="/student/profile">Learning preferences</ButtonLink></PageHead><FamilyAccess /><NotificationPreferences /><PasswordCard /><AccountCard /></div>
}
function FamilyAccess() {
  const { confirm, toast } = useFeedback()
  const links = useApi<{ links: Link[] }>('student/parents')
  const decide = (link: Link, decision: 'approve' | 'reject' | 'remove') => confirm({
    title: { approve: `Give ${link.name} access?`, reject: 'Decline this request?', remove: `Remove ${link.name}?` }[decision],
    text: { approve: `${link.name} (${link.email}) will see your courses, progress, assignments and grades. They cannot change anything. Approve only a parent or guardian you know.`, reject: `${link.name} will not see any of your information.`, remove: `${link.name} will immediately lose access to your academic record.` }[decision],
    confirm: { approve: 'Give access', reject: 'Decline', remove: 'Remove access' }[decision], danger: decision !== 'approve',
    action: async () => { await api(`student/parents/${link.id}`, { method: 'POST', body: { decision } }); toast({ approve: 'Access given.', reject: 'Request declined.', remove: 'Access removed.' }[decision]); links.reload() },
  })
  return <div id="family"><Card title="Family access"><Load from={links}>{data => data.links.length ? <ul className="list">{data.links.map(link => <li key={link.id} className="spread"><div><div className="strong">{link.name}</div><span className="muted small">{link.email} · Requested {formatDate(link.createdAt)}</span></div><div className="row-tight"><Status value={link.status} label={link.status === 'approved' ? 'Has access' : 'Waiting for you'} />{link.status === 'pending' ? <><Button size="sm" onClick={() => decide(link, 'approve')}>Approve</Button><Button size="sm" variant="secondary" onClick={() => decide(link, 'reject')}>Decline</Button></> : <Button size="sm" variant="secondary" onClick={() => decide(link, 'remove')}>Remove</Button>}</div></li>)}</ul> : <Empty compact title="No one else can see your record" text="When a parent asks to follow your learning, their request will appear here for you to approve." />}</Load></Card></div>
}
