import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy' }
export default function PrivacyPage() {
  return <article className="container stack" style={{ maxWidth: 760, paddingBottom: 88 }}><header className="page-banner" style={{ paddingBottom: 16 }}><h1>Privacy</h1></header>
    <section className="stack-sm"><h2>What we store</h2><p>Your profile details, the courses you take or teach, lesson progress and learning time, submitted work, quiz answers, grades, messages and notifications. Passwords are stored only as a one-way hash.</p></section>
    <section className="stack-sm"><h2>Who can see it</h2><p>Teachers see the work and progress of students in their own courses. Parents see a child’s academic record only after both sides are connected: one asks and the other approves. A parent who creates an account for a younger child is connected to it from the start. Administrators can see account and academic summaries to run the platform.</p></section>
    <section className="stack-sm"><h2>Public information</h2><p>A teacher’s name, photo and biography appear on their course pages. Course reviews show a student’s first name. Anyone with a certificate code can confirm the name, course and completion date on it.</p></section>
    <section className="stack-sm"><h2>Cookies</h2><p>We use one essential cookie to keep you signed in. We do not use advertising or tracking cookies.</p></section>
    <section className="stack-sm"><h2>Your choices</h2><p>You can change your profile and notification preferences in your settings. To ask for a copy of your data or for your account to be removed, <Link href="/contact">contact support</Link>.</p></section></article>
}
