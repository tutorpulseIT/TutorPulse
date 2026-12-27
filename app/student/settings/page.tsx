'use client'

import { AccountCard, NotificationPreferences, PasswordCard } from '../../../components/account'
import { ButtonLink, Card, PageHead } from '../../../components/ui'

export default function StudentSettings() {
  return <div className="stack"><PageHead title="Settings" text="Control your account, notifications and family access."><ButtonLink variant="secondary" href="/student/profile">Learning preferences</ButtonLink></PageHead><div id="family"><Card title="Family access"><div className="spread"><p className="muted">Approve requests and choose who can follow your learning.</p><ButtonLink variant="secondary" href="/student/family">Manage family</ButtonLink></div></Card></div><NotificationPreferences /><PasswordCard /><AccountCard /></div>
}
