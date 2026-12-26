'use client'

import type { Announcement } from '../../../lib/models'
import { useApi, useQuery } from '../../../lib/client'
import type { ChildrenData } from '../../../components/children'
import { AnnouncementList } from '../../../components/academic'
import { Load, PageHead, Tabs } from '../../../components/ui'

export default function ParentAnnouncements() {
  const query = useQuery()
  const family = useApi<ChildrenData>('parent/children')
  return <div className="stack"><PageHead title="Announcements" text="News from teachers and the platform." /><Load from={family}>{({ children }) => {
    const selected = children.find(child => child.id === query.get('child')) ?? children[0]
    return <>{children.length > 1 && <Tabs label="Child" value={selected.id} onChange={value => query.set({ child: value })} tabs={children.map(child => ({ value: child.id, label: child.name }))} />}<News key={selected?.id} path={selected ? `parent/children/${selected.id}/announcements` : 'parent/announcements'} /></>
  }}</Load></div>
}
function News({ path }: { path: string }) {
  const data = useApi<{ announcements: Announcement[] }>(path)
  return <Load from={data}>{({ announcements }) => <AnnouncementList items={announcements} empty="Messages from your child’s teachers will appear here." />}</Load>
}
