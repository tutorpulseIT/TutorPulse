import type { Metadata, Viewport } from 'next'
import { Inter, Plus_Jakarta_Sans } from 'next/font/google'
import { SessionProvider } from '../components/session'
import { FeedbackProvider } from '../components/ui'
import './globals.css'

const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' })
const heading = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-heading', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'TutorPulse – Learn smarter, grow faster', template: '%s | TutorPulse' },
  description: 'A modern learning platform connecting students, educators and parents through engaging courses, personalized learning and meaningful academic progress.',
}
export const viewport: Viewport = { themeColor: '#4338ca' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${body.variable} ${heading.variable}`}><body><SessionProvider><FeedbackProvider>{children}</FeedbackProvider></SessionProvider></body></html>
}
