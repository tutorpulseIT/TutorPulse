import { ButtonLink, Empty } from '../components/ui'

export const metadata = { title: 'Page not found' }
export default function NotFound() {
  return <main className="auth"><div className="card"><Empty page title="We could not find that page" text="The link may be old, or the address may have a typo."><ButtonLink href="/">Go to the homepage</ButtonLink></Empty></div></main>
}
