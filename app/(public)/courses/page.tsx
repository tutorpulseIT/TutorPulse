import type { Metadata } from 'next'
import { Catalog } from '../../../components/catalog'

export const metadata: Metadata = { title: 'Explore courses', description: 'Search and filter every course published on TutorPulse.' }
export default function CoursesPage() {
  return <div className="container" style={{ paddingBottom: 88 }}><header className="page-banner"><h1>Explore courses</h1><p>Search by topic, compare levels and lengths, and read the full curriculum before you enroll.</p></header><Catalog /></div>
}
