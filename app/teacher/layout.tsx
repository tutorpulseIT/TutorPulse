'use client'

import { BarChart3, BookOpen, ClipboardCheck, ClipboardList, FileText, LayoutDashboard, Megaphone, MessageSquare, Users, Video } from 'lucide-react'
import { Portal, type NavItem } from '../../components/portal'

const nav: NavItem[] = [
  { href: '/teacher/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/teacher/courses', label: 'Courses', icon: BookOpen, tabs: [{ href: '/teacher/courses', label: 'All courses' }, { href: '/teacher/drafts', label: 'Drafts' }] },
  { href: '/teacher/assignments', label: 'Coursework', icon: ClipboardList, tabs: [{ href: '/teacher/assignments', label: 'Assignments' }, { href: '/teacher/quizzes', label: 'Quizzes' }] },
  { href: '/teacher/live', label: 'Live Classes', icon: Video },
  { href: '/teacher/submissions', label: 'Grading', icon: ClipboardCheck, badge: 'submission to grade' },
  { href: '/teacher/students', label: 'Students', icon: Users },
  { href: '/teacher/report-cards', label: 'Report Cards', icon: FileText },
  { href: '/teacher/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/teacher/messages', label: 'Messages', icon: MessageSquare },
  { href: '/teacher/announcements', label: 'Announcements', icon: Megaphone },
]
export default function TeacherLayout({ children }: { children: React.ReactNode }) { return <Portal role="Teacher" nav={nav}>{children}</Portal> }
