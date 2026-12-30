import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Terms of use' }
export default function TermsPage() {
  return <article className="container stack" style={{ maxWidth: 760, paddingBottom: 88 }}><header className="page-banner" style={{ paddingBottom: 16 }}><h1>Terms of use</h1></header>
    <section className="stack-sm"><h2>Your account</h2><p>Use your own name and email. Parents may add a profile for a child in their care and use it from their own account. Please keep your password private, and tell us if you think someone else has used your account. You are responsible for what is done with it.</p></section>
    <section className="stack-sm"><h2>Learning honestly</h2><p>Submit your own work and credit the sources you use. Teachers may decline to grade work that is not yours.</p></section>
    <section className="stack-sm"><h2>Course content</h2><p>Teachers keep ownership of the material they publish and must have the right to share it. Students may use it for their own study, but may not republish or sell it.</p></section>
    <section className="stack-sm"><h2>Family links</h2><p>Parents may only request access to children in their care. Either side can deny a request. A student can remove a link at any time, except for a parent who created and looks after their account.</p></section>
    <section className="stack-sm"><h2>Moderation</h2><p>Administrators may review courses before they are published, and may deactivate accounts that harm others or break these terms.</p></section></article>
}
