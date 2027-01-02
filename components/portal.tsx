'use client'
/* eslint-disable @next/next/no-img-element -- the logo comes from the file API */

import Form from 'next/form'
import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Bell, ChevronDown, GraduationCap, LogOut, Menu as MenuIcon, Search, Settings, User, X } from 'lucide-react'
import type { Role } from '../lib/types'
import { roleHome, roleOnboarding } from '../lib/types'
import { fileUrl } from '../lib/client'
import { Avatar, Button, Empty, Menu, Skeleton, useFeedback } from './ui'
import { useSession } from './session'
import { ChildBanner } from './child-banner'

// A main menu item. "badge" names what the waiting count on it stands for. Related pages are listed as tabs, and "also" lists detail pages that belong to it.
export type NavItem = { href: string; label: string; icon: ComponentType<{ size?: number }>; tabs?: Array<{ href: string; label: string }>; also?: string[]; badge?: string; badgeCount?: 'certificatesWaiting' }

const gradePage = '/student/grade'
const extraTitles: Record<string, string> = { notifications: 'Notifications', profile: 'Profile', settings: 'Settings', account: 'My account' }

export function Brand({ href = '/' }: { href?: string }) {
  const { settings } = useSession()
  return <Link href={href} className="brand"><span className="brand-mark">{settings.logoFileId ? <img src={fileUrl(settings.logoFileId)} alt="" /> : <GraduationCap size={20} aria-hidden />}</span>{settings.name}</Link>
}

export function Portal({ role, nav, children }: { role: Role; nav: NavItem[]; children: ReactNode }) {
  const { user, loading, error, refresh, signOut } = useSession()
  const { toast } = useFeedback()
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const onboarding = roleOnboarding[role]
  const needsClass = user?.role === 'Student' && !user.classGroup
  const target = loading || error ? null : !user ? `/login?next=${encodeURIComponent(pathname)}` : user.role !== role ? roleHome[user.role] : needsClass ? (pathname === gradePage ? null : gradePage) : !user.onboarded && onboarding && pathname !== onboarding ? onboarding : null
  useEffect(() => { if (target) router.replace(target) }, [target, router])
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])

  if (error) return <div className="auth"><div className="card"><Empty title="We could not load your account" text="Check your connection and try again."><Button onClick={() => void refresh()}>Try again</Button></Empty></div></div>
  if (!user || target) return <div className="portal-main stack" role="status"><span className="sr-only">Loading your workspace</span><Skeleton height={64} /><Skeleton height={320} /></div>

  const base = `/${role.toLowerCase()}`
  const leave = () => signOut().catch(() => toast('You could not be signed out. Please try again.', 'error'))
  if (pathname === onboarding || (role === 'Student' && pathname === gradePage)) return <><header className="topbar"><Brand /><span className="grow" /><Button variant="ghost" onClick={leave}>Sign out</Button></header><main className="portal-main" style={{ maxWidth: 760 }}><Suspense>{children}</Suspense></main></>
  const within = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  const active = nav.find(item => [item.href, ...(item.tabs ?? []).map(tab => tab.href), ...(item.also ?? [])].some(within))
  const tabs = active?.tabs?.some(tab => tab.href === pathname) ? active.tabs : null
  return <div className="portal"><a href="#content" className="skip-link">Skip to content</a>
    <div className={`sidebar ${open ? 'open' : ''}`}><div className="sidebar-brand"><Brand href={roleHome[role]} /><button type="button" className="icon-btn menu-button" aria-label="Close menu" onClick={() => setOpen(false)}><X size={20} /></button></div>
      <nav aria-label={`${role} menu`}>{nav.map(item => <Link key={item.href} href={item.href} className="nav-link" aria-current={item === active ? 'page' : undefined} onClick={() => setOpen(false)}><item.icon size={18} aria-hidden />{item.label}{item.badge && user[item.badgeCount ?? 'waiting'] > 0 && <span className="count nav-count">{user[item.badgeCount ?? 'waiting'] > 99 ? '99+' : user[item.badgeCount ?? 'waiting']}<span className="sr-only"> waiting: {item.badge}</span></span>}</Link>)}</nav></div>
    {open && <button type="button" className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
    <div><header className="topbar"><button type="button" className="icon-btn menu-button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><MenuIcon size={22} /></button><span className="grow strong truncate">{active?.label ?? extraTitles[pathname.split('/')[2]]}</span>
      {(role === 'Student' || role === 'Parent') && pathname !== `${base}/explore` && <Form action={`${base}/explore`} className="search topbar-search" role="search"><Search size={18} aria-hidden /><input className="input" type="search" name="q" aria-label="Search courses" placeholder="Search courses" /></Form>}
      <Link href={`${base}/notifications`} className="icon-btn" aria-label={`Notifications, ${user.unreadNotifications} unread`}><Bell size={20} />{user.unreadNotifications > 0 && <span className="count dot">{user.unreadNotifications > 99 ? '99+' : user.unreadNotifications}</span>}</Link>
      <Menu className="account-btn" trigger={<><Avatar name={user.name} fileId={user.avatarFileId} size={36} /><span>{user.name.split(' ')[0]}</span><ChevronDown size={16} aria-hidden /><span className="sr-only">Account menu</span></>}><div className="menu-label"><strong>{user.name}</strong>{user.email ?? 'Child profile'}</div>{role !== 'Admin' && <Link href={`${base}/profile`}><User size={16} aria-hidden />Profile</Link>}<Link href={role === 'Admin' ? '/admin/account' : `${base}/settings`}><Settings size={16} aria-hidden />{role === 'Admin' ? 'My account' : 'Settings'}</Link><button type="button" className="danger" onClick={leave}><LogOut size={16} aria-hidden />Sign out</button></Menu>
    </header>{user.openedByName && <ChildBanner name={user.name} parent={user.openedByName} />}{tabs && <nav className="subnav" aria-label={`${active!.label} pages`}><div>{tabs.map(tab => <Link key={tab.href} href={tab.href} aria-current={tab.href === pathname ? 'page' : undefined}>{tab.label}</Link>)}</div></nav>}<main className="portal-main" id="content"><Suspense fallback={<Skeleton height={320} />}>{children}</Suspense></main></div></div>
}
