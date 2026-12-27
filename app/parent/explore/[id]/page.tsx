import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { CourseDetails } from '../../../../components/course-details'

export default async function ParentCourseDetails({ params }: { params: Promise<{ id: string }> }) {
  return <div className="stack"><Link href="/parent/explore" className="row-tight strong small"><ChevronLeft size={16} aria-hidden />Explore courses</Link><CourseDetails id={(await params).id} base="/parent/explore" /></div>
}
