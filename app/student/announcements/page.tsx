'use client'

import type { Announcement } from '../../../lib/models'
import { useApi } from '../../../lib/client'
import { AnnouncementList } from '../../../components/academic'
import { Load, PageHead } from '../../../components/ui'

export default function StudentAnnouncements() {
  const data = useApi<{ announcements: Announcement[] }>('student/announcements')
  return <div className="stack"><PageHead title="Announcements" text="News from your teachers and the platform." /><Load from={data}>{({ announcements }) => <AnnouncementList items={announcements} empty="Messages from your teachers will appear here." />}</Load></div>
}
