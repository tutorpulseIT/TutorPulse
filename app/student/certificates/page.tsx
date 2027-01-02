'use client'

import { Award } from 'lucide-react'
import { formatDate, useApi } from '../../../lib/client'
import { Certificate, certificateTitle, type CertificateData } from '../../../components/certificate'
import { Badge, ButtonLink, Empty, Load, PageHead } from '../../../components/ui'

export default function CertificatesPage() {
  const data = useApi<{ certificates: Array<CertificateData & { status: 'pending' | 'approved' | 'rejected'; reviewNote: string }>; platform: string }>('student/certificates')
  return <div className="stack"><PageHead title="Certificates" text="Proof of every program, course and activity you have completed." /><Load from={data}>{({ certificates: all, platform }) => { const certificates = all.filter(item => item.status === 'approved'); const waiting = all.filter(item => item.status !== 'approved'); return all.length ? <>{waiting.length > 0 && <section className="card stack-md"><h2>Waiting for approval</h2><ul className="list">{waiting.map(item => <li key={item.id} className="spread"><div className="stack-sm"><b>{item.courseTitle}</b><span className="muted small">{certificateTitle(item)} · Completed {formatDate(item.completedAt)}</span>{item.status === 'rejected' && <span className="small">Reason: {item.reviewNote}</span>}</div>{item.status === 'pending' ? <Badge tone="warning">With the administrator</Badge> : <Badge tone="error">Not approved</Badge>}</li>)}</ul></section>}{([['program', 'Programs and diplomas'], ['course', 'Courses'], ['activity', 'Extracurricular']] as const).map(([kind, heading]) => { const items = certificates.filter(item => item.kind === kind); return items.length ? <section key={kind} className="stack-md"><h2>{heading}</h2><div className="grid-2">{items.map(item => <Certificate key={item.id} data={item} platform={platform} />)}</div></section> : null })}</> : <div className="card"><Empty icon={<Award size={20} />} title="No certificates yet" text="Complete a course and your certificate will be ready to download here."><ButtonLink href="/student/learning">Go to my learning</ButtonLink></Empty></div> }}</Load></div>
}
