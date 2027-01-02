'use client'

import { Award, BarChart3, BookOpen, LayoutDashboard, LifeBuoy, Megaphone, Settings, UserCheck, Users } from 'lucide-react'
import { Portal, type NavItem } from '../../components/portal'

const nav: NavItem[] = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/users', label: 'People', icon: Users, tabs: [{ href: '/admin/users', label: 'Everyone' }, { href: '/admin/students', label: 'Students' }, { href: '/admin/teachers', label: 'Teachers' }, { href: '/admin/parents', label: 'Parents' }] },
  { href: '/admin/courses', label: 'Courses', icon: BookOpen, badge: 'course to review', tabs: [{ href: '/admin/courses', label: 'All courses' }, { href: '/admin/approvals', label: 'Approvals' }, { href: '/admin/categories', label: 'Categories' }, { href: '/admin/programs', label: 'Programs' }] },
  { href: '/admin/certificates', label: 'Certificates', icon: Award, badge: 'certificate to approve', badgeCount: 'certificatesWaiting' },
  { href: '/admin/enrollments', label: 'Enrollments', icon: UserCheck },
  { href: '/admin/analytics', label: 'Insights', icon: BarChart3, tabs: [{ href: '/admin/analytics', label: 'Analytics' }, { href: '/admin/reports', label: 'Reports' }] },
  { href: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { href: '/admin/support', label: 'Support', icon: LifeBuoy },
  { href: '/admin/settings', label: 'Settings', icon: Settings, tabs: [{ href: '/admin/settings', label: 'Platform' }, { href: '/admin/audit-logs', label: 'Audit logs' }] },
]
export default function AdminLayout({ children }: { children: React.ReactNode }) { return <Portal role="Admin" nav={nav}>{children}</Portal> }
