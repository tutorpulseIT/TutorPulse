'use client'

import { useRef } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { formatDate, useAction } from '../lib/client'
import { Alert, Button, ButtonLink } from './ui'

export type CertificateData = { id: string; code: string; level?: string | null; courseId: string | null; kind: 'course' | 'activity' | 'program'; programLevel: string | null; credits: number | null; studentName: string; courseTitle: string; completedAt: string }
export const certificateTitle = ({ kind, programLevel, level }: Pick<CertificateData, 'kind' | 'programLevel' | 'level'>) => kind === 'activity' ? 'Extracurricular certificate' : kind !== 'program' ? (level ? `${level} level certificate` : 'Certificate of completion') : programLevel === 'diploma' ? 'Diploma' : 'Program certificate'
export const programDisclaimer = 'Awarded for completing a TutorPulse program. It is not a school board, university or government qualification.'
const escapeText = (text: string) => text.replace(/[&<>"']/g, letter => `&#${letter.charCodeAt(0)};`)
const fit = (text: string, size: number, limit: number) => Math.min(size, Math.floor(size * limit / Math.max(text.length, 1)))
function wrap(text: string) {
  if (text.length <= 48) return [text]
  const middle = text.lastIndexOf(' ', Math.ceil(text.length / 2) + 6)
  return middle < 1 ? [text] : [text.slice(0, middle), text.slice(middle + 1)]
}
function certificateSvg(data: CertificateData, platform: string, address: string) {
  const { studentName, courseTitle, completedAt, code, credits, kind } = data
  const title = wrap(courseTitle)
  const font = 'font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif"'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1414 1000" width="1414" height="1000"><rect width="1414" height="1000" fill="#fff"/><rect x="0" width="36" height="1000" fill="#4338ca"/><rect x="36" width="10" height="1000" fill="#0f766e"/><g ${font} fill="#172033"><text x="130" y="140" font-size="34" font-weight="700">${escapeText(platform)}</text><text x="130" y="290" font-size="62" font-weight="700">${certificateTitle(data)}</text><text x="130" y="380" font-size="26" fill="#5b6b82">This certifies that</text><text x="130" y="460" font-size="${fit(studentName, 60, 34)}" font-weight="700" fill="#4338ca">${escapeText(studentName)}</text><text x="130" y="530" font-size="26" fill="#5b6b82">${kind === 'program' ? 'completed every course of' : 'met all the requirements of'}</text>${title.map((line, index) => `<text x="130" y="${600 + index * 52}" font-size="${fit(line, 42, 52)}" font-weight="700">${escapeText(line)}</text>`).join('')}<line x1="130" x2="1300" y1="770" y2="770" stroke="#e2e8f0" stroke-width="2"/><text x="130" y="826" font-size="22" fill="#5b6b82">Completed</text><text x="130" y="862" font-size="26" font-weight="600">${escapeText(formatDate(completedAt))}</text><text x="560" y="826" font-size="22" fill="#5b6b82">Certificate code</text><text x="560" y="862" font-size="26" font-weight="600">${escapeText(code)}</text>${credits ? `<text x="1100" y="826" font-size="22" fill="#5b6b82">Credits</text><text x="1100" y="862" font-size="26" font-weight="600">${credits}</text>` : ''}${kind === 'program' ? `<text x="130" y="966" font-size="18" fill="#5b6b82">${escapeText(programDisclaimer)}</text>` : ''}<text x="130" y="930" font-size="20" fill="#5b6b82">Verify at ${escapeText(address)}/verify/${escapeText(code)}</text></g></svg>`
}

export function Certificate({ data, platform }: { data: CertificateData; platform: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const svg = certificateSvg(data, platform, typeof window === 'undefined' ? '' : window.location.host)
  const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  const download = useAction(async () => {
    const image = new Image()
    image.src = source
    await image.decode()
    const target = canvas.current!
    target.width = 2828; target.height = 2000
    target.getContext('2d')!.drawImage(image, 0, 0, target.width, target.height)
    const blob = await new Promise<Blob | null>(resolve => target.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('The certificate could not be created. Please try again.')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob); link.download = `certificate-${data.code}.png`; link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  })
  return <article className="card stack-md">
    {/* eslint-disable-next-line @next/next/no-img-element -- generated in the browser */}
    <img className="certificate" src={source} alt={`${certificateTitle(data)} for ${data.courseTitle}`} /><canvas ref={canvas} hidden />
    <div className="spread"><div><h2 style={{ fontSize: 17 }}>{data.courseTitle}</h2><span className="muted small">{certificateTitle(data)}{data.credits ? ` · ${data.credits} credits` : ''} · Completed {formatDate(data.completedAt)} · {data.code}</span></div><div className="row-tight"><ButtonLink href={`/verify/${data.code}`} variant="secondary" size="sm"><ExternalLink size={16} aria-hidden />Verify</ButtonLink><Button size="sm" busy={download.busy} onClick={() => void download.run()}><Download size={16} aria-hidden />Download</Button></div></div>{download.error && <Alert tone="error">{download.error}</Alert>}</article>
}
