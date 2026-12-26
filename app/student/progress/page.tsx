'use client'

import type { Analytics } from '../../../lib/models'
import { useApi } from '../../../lib/client'
import { AnalyticsView } from '../../../components/academic'
import { Load, PageHead } from '../../../components/ui'

export default function ProgressPage() {
  const analytics = useApi<Analytics>('student/analytics')
  return <div className="stack"><PageHead title="Progress" text="Measured from the lessons, quizzes and assignments you have done." /><Load from={analytics}>{data => <AnalyticsView data={data} />}</Load></div>
}
