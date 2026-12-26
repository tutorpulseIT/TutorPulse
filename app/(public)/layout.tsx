'use client'

import Link from 'next/link'
import { Suspense, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronDown, Menu as MenuIcon, X } from 'lucide-react'
import { roleHome } from '../../lib/types'
import { Brand } from '../../components/portal'
import { useSession } from '../../components/session'
import type { Category } from '../../components/catalog'
import { categoryIcon } from '../../components/course'
import { ButtonLink, Menu } from '../../components/ui'
import { useApi } from '../../lib/client'

const links = [['/', 'Home'], ['/courses', 'Explore Courses'], ['/#how-it-works', 'How It Works'], ['/about', 'About'], ['/contact', 'Contact']]

function CategoryMenu() {
  const { data } = useApi<{ categories: Category[] }>('categories')
  if (!data?.categories.length) return null
  return <div className="site-categories"><Menu className="site-category-btn" trigger={<>Categories<ChevronDown size={16} aria-hidden /></>}>{data.categories.map(item => <Link key={item.id} href={`/courses?category=${item.id}`}>{categoryIcon(item.name, 18)}<span className="grow">{item.name}</span><span className="muted small">{item.courseCount}<span className="sr-only"> courses</span></span></Link>)}</Menu></div>
}
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { user, settings } = useSession()
  const [open, setOpen] = useState(false)
  return <><a href="#content" className="skip-link">Skip to content</a>
    <header className="site-nav"><div className="container"><Brand /><button type="button" className="icon-btn site-toggle" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <MenuIcon />}</button>
      <div className={`site-menu ${open ? 'open' : ''}`} onClick={event => { if ((event.target as HTMLElement).closest('a')) setOpen(false) }}><nav className="site-links" aria-label="Main"><CategoryMenu />{links.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href || (href !== '/' && pathname.startsWith(`${href}/`)) ? 'page' : undefined}>{label}</Link>)}</nav>
        <div className="site-actions">{user ? <ButtonLink href={roleHome[user.role]}>Go to dashboard</ButtonLink> : <><ButtonLink href="/login" variant="ghost">Login</ButtonLink><ButtonLink href="/register">Get Started</ButtonLink></>}</div></div></div></header>
    <main id="content"><Suspense>{children}</Suspense></main>
    <footer className="site-footer"><div className="container"><div className="footer-grid"><div className="stack-md"><Brand /><p className="muted" style={{ maxWidth: '38ch' }}>{settings.description || 'One place for students to learn, teachers to teach, and parents to stay involved.'}</p></div>
      <nav aria-labelledby="footer-explore"><h2 id="footer-explore">Explore</h2><ul><li><Link href="/courses">All courses</Link></li><li><Link href="/about">About us</Link></li><li><Link href="/#faq">Questions</Link></li></ul></nav>
      <nav aria-labelledby="footer-join"><h2 id="footer-join">Join</h2><ul><li><Link href="/register?role=Student">As a student</Link></li><li><Link href="/register?role=Teacher">As a teacher</Link></li><li><Link href="/register?role=Parent">As a parent</Link></li></ul></nav>
      <nav aria-labelledby="footer-help"><h2 id="footer-help">Help</h2><ul><li><Link href="/contact">Contact support</Link></li>{settings.supportEmail && <li><a href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a></li>}<li><Link href="/terms">Terms of use</Link></li><li><Link href="/privacy">Privacy</Link></li></ul></nav></div>
      <p className="footer-end">© {new Date().getFullYear()} {settings.name}</p></div></footer></>
}
