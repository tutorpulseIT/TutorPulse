'use client'

import { AccountCard, NotificationPreferences, PasswordCard } from '../../../components/account'
import { ButtonLink, Card, PageHead } from '../../../components/ui'

export default function ParentSettings() {
  return <div className="stack"><PageHead title="Settings" text="Control your account and notifications."><ButtonLink variant="secondary" href="/parent/profile">Edit profile</ButtonLink></PageHead><Card title="Linked children"><div className="spread"><p className="muted">Send requests or remove a link to a child’s account.</p><ButtonLink variant="secondary" href="/parent/children">Manage children</ButtonLink></div></Card><NotificationPreferences /><PasswordCard /><AccountCard /></div>
}
