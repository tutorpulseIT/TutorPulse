export type Role = 'Student' | 'Parent' | 'Teacher' | 'Admin'
export type CurrentUser = {
  id: string
  name: string
  email: string | null
  username: string | null
  role: Role
  phone: string | null
  avatarFileId: string | null
  onboardingStep: number
  onboarded: boolean
  // The class a student has chosen. A student without one is asked before anything else.
  classGroup: string | null
  // Set while a parent is using a young child's profile.
  openedByName: string | null
  notificationPrefs: Record<string, boolean>
  unreadNotifications: number
  // Work that needs this person: family requests, submissions to grade or courses to review, depending on the role.
  waiting: number
  certificatesWaiting: number
}
export type Page<T> = { items: T[]; page: number; pageSize: number; total: number; pages: number }
export type PublicSettings = { name: string; description: string; supportEmail: string; logoFileId: string | null; registration: { Student: boolean; Teacher: boolean; Parent: boolean } }

export const roleHome: Record<Role, string> = { Student: '/student/dashboard', Teacher: '/teacher/dashboard', Parent: '/parent/dashboard', Admin: '/admin/dashboard' }
export const roleOnboarding: Partial<Record<Role, string>> = { Student: '/student/onboarding', Teacher: '/teacher/onboarding', Parent: '/parent/onboarding' }
