'use client'

import { BarChart3, Compass, LayoutDashboard, Megaphone, MessageSquare, Users } from 'lucide-react'
import { Portal, type NavItem } from '../../components/portal'

const nav: NavItem[] = [
  { href: '/parent/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/parent/children', label: 'My Children', icon: Users, badge: 'family request' },
  { href: '/parent/explore', label: 'Explore Courses', icon: Compass },
  { href: '/parent/overview', label: 'Child Progress', icon: BarChart3, tabs: [{ href: '/parent/overview', label: 'Overview' }, { href: '/parent/progress', label: 'Learning' }, { href: '/parent/assignments', label: 'Assignments' }, { href: '/parent/performance', label: 'Results' }, { href: '/parent/report-cards', label: 'Report cards' }] },
  { href: '/parent/messages', label: 'Messages', icon: MessageSquare },
  { href: '/parent/announcements', label: 'Announcements', icon: Megaphone },
]
export default function ParentLayout({ children }: { children: React.ReactNode }) { return <Portal role="Parent" nav={nav}>{children}</Portal> }
