'use client'

import type { Result } from '../../../lib/models'
import { useApi } from '../../../lib/client'
import { ResultsTable } from '../../../components/academic'
import { Load, PageHead } from '../../../components/ui'

export default function ResultsPage() {
  const results = useApi<{ results: Result[] }>('student/results')
  return <div className="stack"><PageHead title="Results" text="Your quiz scores, assignment grades and teacher feedback." /><Load from={results}>{data => <ResultsTable results={data.results} linkBase />}</Load></div>
}
