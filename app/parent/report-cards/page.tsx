'use client'

import { useApi } from '../../../lib/client'
import type { ReportCard } from '../../../lib/models'
import { ChildPage } from '../../../components/children'
import { ReportCardView } from '../../../components/report-cards'
import { Empty, Load } from '../../../components/ui'

export default function ParentReportCards() { return <ChildPage title="Report cards" text="Scores and remarks from your child’s teachers.">{child => <Cards id={child.id} />}</ChildPage> }
function Cards({ id }: { id: string }) {
  const data = useApi<{ cards: ReportCard[] }>(`parent/children/${id}/report-cards`)
  return <Load from={data}>{({ cards }) => cards.length ? <div className="grid-2" style={{ alignItems: 'start' }}>{cards.map(card => <ReportCardView key={card.id} card={card} />)}</div> : <div className="card"><Empty title="No report cards yet" text="A report card appears here when a teacher publishes one." /></div>}</Load>
}
