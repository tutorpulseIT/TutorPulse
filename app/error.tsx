'use client'

import { Button, Empty } from '../components/ui'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="auth"><div className="card"><Empty title="Something went wrong on this page" text="Your saved work is not affected. Try again, or reload the page."><Button onClick={reset}>Try again</Button></Empty></div></main>
}
