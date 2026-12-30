'use client'

import { studentGroups } from '../lib/models'
import { useApi, useQuery } from '../lib/client'
import { SelectField } from './ui'

// The class being browsed: the one in the address, otherwise the student's saved class. An empty value means every class.
// Browsing another class does not change the student's own class.
export function useMyClass() {
  const query = useQuery()
  const saved = useApi<{ classGroup: string | null }>('student/class')
  const chosen = query.get('class')
  const choose = (value: string) => query.set({ class: value, page: null })
  return { group: chosen === 'all' ? '' : chosen || saved.data?.classGroup || '', ready: Boolean(chosen || !saved.loading), choose }
}

export function ClassPicker({ mine }: { mine: ReturnType<typeof useMyClass> }) {
  return <div className="filters"><SelectField label="Class" options={[{ value: 'all', label: 'All classes' }, ...studentGroups.map(value => ({ value, label: value }))]} value={mine.group || 'all'} onChange={event => mine.choose(event.target.value)} /></div>
}
