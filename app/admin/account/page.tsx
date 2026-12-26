'use client'

import { AccountCard, NotificationPreferences, PasswordCard, ProfilePage } from '../../../components/account'

export default function AdminAccount() { return <div className="stack"><ProfilePage /><NotificationPreferences /><PasswordCard /><AccountCard /></div> }
