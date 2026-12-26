'use client'

import type { Announcement } from '../../../lib/models'
import { useApi } from '../../../lib/client'
import { AnnouncementManager } from '../../../components/announcement-manager'
import { Load, PageHead } from '../../../components/ui'

const audiences = [{ value: 'All', label: 'Everyone' }, { value: 'Student', label: 'Students' }, { value: 'Teacher', label: 'Teachers' }, { value: 'Parent', label: 'Parents' }]
export default function AdminAnnouncements() {
  const data = useApi<{ announcements: Announcement[] }>('admin/announcements')
  return <div className="stack"><PageHead title="Announcements" text="Share platform news with everyone or one group." /><Load from={data}>{({ announcements }) => <AnnouncementManager items={announcements} endpoint="admin/announcements" onChange={data.reload} target={{ name: 'audience', label: 'Audience', options: audiences }} />}</Load></div>
}
