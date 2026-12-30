'use client'

import { FileText } from 'lucide-react'
import { useApi } from '../../../lib/client'
import type { ReportCard } from '../../../lib/models'
import { ReportCardView } from '../../../components/report-cards'
import { Empty, Load, PageHead } from '../../../components/ui'

export default function ReportCardsPage() {
  const data = useApi<{ cards: ReportCard[] }>('student/report-cards')
  return <div className="stack"><PageHead title="Report cards" text="Scores and remarks from your teachers." />
    <Load from={data}>{({ cards }) => cards.length ? <div className="grid-2" style={{ alignItems: 'start' }}>{cards.map(card => <ReportCardView key={card.id} card={card} />)}</div> : <div className="card"><Empty icon={<FileText size={20} />} title="No report cards yet" text="A report card appears here when a teacher publishes one." /></div>}</Load></div>
}
