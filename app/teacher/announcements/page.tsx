'use client'

import { classLabel, type Announcement, type TeacherCourse } from '../../../lib/models'
import { useApi, useQuery } from '../../../lib/client'
import { AnnouncementList } from '../../../components/academic'
import { AnnouncementManager } from '../../../components/announcement-manager'
import { Load, PageHead, Tabs } from '../../../components/ui'

export default function TeacherAnnouncements() {
  const query = useQuery()
  const courses = useApi<{ courses: TeacherCourse[] }>('teacher/courses')
  const data = useApi<{ announcements: Announcement[]; platform: Announcement[] }>('teacher/announcements')
  const tab = query.get('tab') || 'mine'
  return <div className="stack"><PageHead title="Announcements" text="Keep students and their parents up to date." /><Tabs label="Announcement source" value={tab} onChange={value => query.set({ tab: value === 'mine' ? null : value })} tabs={[{ value: 'mine', label: 'Your courses' }, { value: 'platform', label: 'From the platform' }]} />
    <Load from={data}>{({ announcements, platform }) => tab === 'platform' ? <AnnouncementList items={platform.map(item => ({ ...item, courseTitle: null }))} empty="News from the platform team will appear here." /> : <Load from={courses}>{list => <AnnouncementManager items={announcements} endpoint="teacher/announcements" onChange={data.reload} target={{ name: 'courseId', label: 'Course', fixed: true, options: list.courses.filter(course => course.status !== 'archived').map(course => ({ value: course.id, label: classLabel(course.title, course.studentGroup) })) }} />}</Load>}</Load></div>
}
