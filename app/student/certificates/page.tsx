'use client'

import { Award } from 'lucide-react'
import { useApi } from '../../../lib/client'
import { Certificate, type CertificateData } from '../../../components/certificate'
import { ButtonLink, Empty, Load, PageHead } from '../../../components/ui'

export default function CertificatesPage() {
  const data = useApi<{ certificates: CertificateData[]; platform: string }>('student/certificates')
  return <div className="stack"><PageHead title="Certificates" text="Issued when you meet a course’s completion requirements." /><Load from={data}>{({ certificates, platform }) => certificates.length ? <div className="grid-2">{certificates.map(item => <Certificate key={item.id} data={item} platform={platform} />)}</div> : <div className="card"><Empty icon={<Award size={20} />} title="No certificates yet" text="Complete a course and your certificate will be ready to download here."><ButtonLink href="/student/learning">Go to my learning</ButtonLink></Empty></div>}</Load></div>
}
