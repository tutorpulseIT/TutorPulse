import type { Metadata } from 'next'
import '../src/styles.css'
import '../src/login.css'
import '../src/landing.css'
import '../src/landing-overrides.css'
import '../src/role-switcher.css'
import '../src/enrollment.css'
import '../src/workspace.css'
import '../src/admin.css'
import '../src/tutor-pulse.css'
import '../src/ui-enhancements.css'
import '../src/design-system.css'
import '../src/landing-premium.css'
import '../src/student-dashboard.css'

export const metadata: Metadata = { title: 'Tutor Pulse', description: 'A connected learning platform for students, parents, teachers, and administrators.' }
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>
}
