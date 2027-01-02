'use client'

import { BarChart3, BookOpen, ClipboardList, Compass, FileText, GraduationCap, Music, HeartHandshake, LayoutDashboard, Megaphone, Video } from 'lucide-react'
import { Portal, type NavItem } from '../../components/portal'

const nav: NavItem[] = [
  { href: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/student/learning', label: 'My Learning', icon: BookOpen, tabs: [{ href: '/student/learning', label: 'My courses' }, { href: '/student/bookmarks', label: 'Bookmarks' }], also: ['/student/courses', '/student/lessons'] },
  { href: '/student/explore', label: 'Explore Courses', icon: Compass },
  { href: '/student/live', label: 'Live Classes', icon: Video },
  { href: '/student/programs', label: 'Programs', icon: GraduationCap },
  { href: '/student/activities', label: 'Activities', icon: Music },
  { href: '/student/assignments', label: 'Coursework', icon: ClipboardList, tabs: [{ href: '/student/assignments', label: 'Assignments' }, { href: '/student/quizzes', label: 'Quizzes' }], also: ['/student/attempts'] },
  { href: '/student/progress', label: 'Progress', icon: BarChart3, tabs: [{ href: '/student/progress', label: 'Overview' }, { href: '/student/results', label: 'Results' }, { href: '/student/achievements', label: 'Achievements' }, { href: '/student/certificates', label: 'Certificates' }] },
  { href: '/student/report-cards', label: 'Report Cards', icon: FileText },
  { href: '/student/announcements', label: 'Announcements', icon: Megaphone },
  { href: '/student/family', label: 'Family', icon: HeartHandshake, badge: 'family request' },
]
export default function StudentLayout({ children }: { children: React.ReactNode }) { return <Portal role="Student" nav={nav}>{children}</Portal> }
