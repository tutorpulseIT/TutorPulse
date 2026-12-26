import { CourseDetails } from '../../../../components/course-details'

export const metadata = { title: 'Course details' }
export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  return <div className="container" style={{ padding: '48px 0 88px' }}><CourseDetails id={(await params).id} /></div>
}
