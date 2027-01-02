'use client'

import { use } from 'react'
import { BadgeCheck } from 'lucide-react'
import { formatDate, useApi } from '../../../../lib/client'
import { certificateTitle, programDisclaimer, type CertificateData } from '../../../../components/certificate'
import { ButtonLink, Empty, Load } from '../../../../components/ui'

export default function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params)
  const result = useApi<{ certificate: { kind: CertificateData['kind']; level: string | null; programLevel: string | null; credits: number | null; code: string; studentName: string; courseTitle: string; completedAt: string } }>(`certificates/${encodeURIComponent(code)}`)
  return <div className="auth"><title>Verify a certificate | TutorPulse</title><div className="card stack">{result.status === 404 ? <Empty page title="No certificate has this code" text="Check that the code was copied in full."><ButtonLink href="/contact" variant="secondary">Contact support</ButtonLink></Empty> : <Load from={result}>{({ certificate }) => <><div className="center stack-sm" style={{ justifyItems: 'center' }}><span className="icon-tile teal"><BadgeCheck size={22} aria-hidden /></span><h1>Certificate verified</h1></div><dl className="stack-md">{[['Awarded to', certificate.studentName], ['Certificate', certificateTitle(certificate)], [certificate.kind === 'program' ? 'Program' : 'Course', certificate.courseTitle], ...(certificate.credits ? [['Credits', String(certificate.credits)]] : []), ['Completed', formatDate(certificate.completedAt)], ['Certificate code', certificate.code]].map(([label, value]) => <div key={label}><dt className="muted small">{label}</dt><dd className="strong">{value}</dd></div>)}</dl>{certificate.kind === 'program' && <p className="muted small">{programDisclaimer}</p>}</>}</Load>}</div></div>
}
