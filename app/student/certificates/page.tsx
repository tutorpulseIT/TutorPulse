'use client'

import { Award } from 'lucide-react'
import { useApi } from '../../../lib/client'
import { Certificate, type CertificateData } from '../../../components/certificate'
import { ButtonLink, Empty, Load, PageHead } from '../../../components/ui'

export default function CertificatesPage() {
  const data = useApi<{ certificates: CertificateData[]; platform: string }>('student/certificates')
  return <div className="stack"><PageHead title="Certificates" text="Proof of every program, course and activity you have completed." /><Load from={data}>{({ certificates, platform }) => certificates.length ? <>{([['program', 'Programs and diplomas'], ['course', 'Courses'], ['activity', 'Extracurricular']] as const).map(([kind, heading]) => { const items = certificates.filter(item => item.kind === kind); return items.length ? <section key={kind} className="stack-md"><h2>{heading}</h2><div className="grid-2">{items.map(item => <Certificate key={item.id} data={item} platform={platform} />)}</div></section> : null })}</> : <div className="card"><Empty icon={<Award size={20} />} title="No certificates yet" text="Complete a course and your certificate will be ready to download here."><ButtonLink href="/student/learning">Go to my learning</ButtonLink></Empty></div>}</Load></div>
}
