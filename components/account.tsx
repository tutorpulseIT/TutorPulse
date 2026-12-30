'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Bell, Check, CheckCheck } from 'lucide-react'
import type { CurrentUser, Page } from '../lib/types'
import { api, formatDateTime, plural, useAction, useApi, useQuery } from '../lib/client'
import { useSession } from './session'
import { Alert, Avatar, Button, Card, Checkbox, Empty, FileUpload, Load, PageHead, Pagination, PasswordField, SelectField, Tabs, TagPicker, TextArea, TextField, imageTypes, useFeedback } from './ui'

export const educationLevels = ['Primary school', 'Middle school', 'High school', 'Undergraduate', 'Postgraduate', 'Adult learner']
export const interestOptions = ['Problem solving', 'Writing', 'Technology', 'Nature', 'History', 'Languages', 'Art and design', 'Music', 'Business', 'Sport']
export type StudentProfile = { educationLevel: string | null; interests: string[]; preferredSubjects: string[]; learningGoals: string | null; weeklyGoalMinutes: number }
export type TeacherProfile = { biography: string | null; subjects: string[]; expertise: string | null; experienceYears: number | null; qualifications: string | null; acceptsMessages: boolean }
export type ProfileData = { user: CurrentUser; profile: StudentProfile | TeacherProfile | null; notificationTypes: string[] }
export type ProfileDraft = { name: string; phone: string; avatarFileId: string | null; student?: { educationLevel: string; interests: string[]; preferredSubjects: string[]; learningGoals: string; weeklyGoalMinutes: number }; teacher?: { biography: string; subjects: string[]; expertise: string; experienceYears: number | null; qualifications: string; acceptsMessages: boolean } }

export function draftFrom({ user, profile }: ProfileData): ProfileDraft {
  const draft: ProfileDraft = { name: user.name, phone: user.phone ?? '', avatarFileId: user.avatarFileId }
  if (user.role === 'Student') { const data = profile as StudentProfile | null; draft.student = { educationLevel: data?.educationLevel ?? '', interests: data?.interests ?? [], preferredSubjects: data?.preferredSubjects ?? [], learningGoals: data?.learningGoals ?? '', weeklyGoalMinutes: data?.weeklyGoalMinutes ?? 120 } }
  if (user.role === 'Teacher') { const data = profile as TeacherProfile | null; draft.teacher = { biography: data?.biography ?? '', subjects: data?.subjects ?? [], expertise: data?.expertise ?? '', experienceYears: data?.experienceYears ?? null, qualifications: data?.qualifications ?? '', acceptsMessages: data?.acceptsMessages ?? true } }
  return draft
}
export function useSubjects() { return (useApi<{ categories: Array<{ name: string }> }>('categories').data?.categories ?? []).map(item => item.name) }
type Edit = { draft: ProfileDraft; change: (draft: ProfileDraft) => void; errors: Record<string, string> }
export function BasicFields({ draft, change, errors, phone = true }: Edit & { phone?: boolean }) {
  return <><div className="row"><Avatar name={draft.name || '?'} fileId={draft.avatarFileId} size={72} /><div className="grow"><FileUpload label="Profile picture" purpose="avatar" accept={imageTypes} hint="PNG, JPG, WebP or GIF up to 2 MB" value={draft.avatarFileId ? { id: draft.avatarFileId, name: '' } : null} onChange={file => change({ ...draft, avatarFileId: file?.id ?? null })} /></div></div><div className="grid-2" style={{ gap: 16 }}><TextField label="Full name" value={draft.name} onChange={event => change({ ...draft, name: event.target.value })} error={errors.name} autoComplete="name" />{phone && <TextField label="Phone" optional type="tel" value={draft.phone} onChange={event => change({ ...draft, phone: event.target.value })} error={errors.phone} autoComplete="tel" />}</div></>
}
export function StudentFields({ draft, change, errors, part }: Edit & { part?: 'about' | 'goals' }) {
  const subjects = useSubjects()
  const data = draft.student!
  const set = (values: Partial<typeof data>) => change({ ...draft, student: { ...data, ...values } })
  return <>{part !== 'goals' && <SelectField label="Education level" placeholder="Choose your level" options={educationLevels.map(value => ({ value, label: value }))} value={data.educationLevel} onChange={event => set({ educationLevel: event.target.value })} error={errors['student.educationLevel']} />}
    {part !== 'about' && <><TagPicker label="Preferred subjects" hint="We use these to recommend courses." options={subjects} value={data.preferredSubjects} onChange={preferredSubjects => set({ preferredSubjects })} /><TagPicker label="Interests" options={interestOptions} value={data.interests} onChange={interests => set({ interests })} /><TextArea label="Learning goals" optional placeholder="For example: feel ready for my final maths exam" maxLength={1000} rows={3} value={data.learningGoals} onChange={event => set({ learningGoals: event.target.value })} /><SelectField label="Weekly learning goal" options={[0, 60, 120, 180, 300, 420, 600].map(value => ({ value: String(value), label: value ? `${value / 60} ${value === 60 ? 'hour' : 'hours'}` : 'No goal' }))} value={String(data.weeklyGoalMinutes)} onChange={event => set({ weeklyGoalMinutes: Number(event.target.value) })} /></>}</>
}
export function TeacherFields({ draft, change, errors, part }: Edit & { part?: 'about' | 'experience' }) {
  const subjects = useSubjects()
  const data = draft.teacher!
  const set = (values: Partial<typeof data>) => change({ ...draft, teacher: { ...data, ...values } })
  return <>{part !== 'experience' && <><TextArea label="Professional biography" hint="Shown on your course pages." rows={5} maxLength={3000} value={data.biography} onChange={event => set({ biography: event.target.value })} error={errors['teacher.biography']} /><TagPicker label="Subjects you teach" options={subjects} value={data.subjects} onChange={value => set({ subjects: value })} /></>}
    {part !== 'about' && <><TextField label="Expertise" optional placeholder="For example: algebra and exam preparation" maxLength={500} value={data.expertise} onChange={event => set({ expertise: event.target.value })} /><div className="grid-2" style={{ gap: 16 }}><TextField label="Years of experience" optional type="number" min={0} max={80} value={data.experienceYears ?? ''} onChange={event => set({ experienceYears: event.target.value === '' ? null : Number(event.target.value) })} error={errors['teacher.experienceYears']} /><TextField label="Qualifications" optional maxLength={1000} value={data.qualifications} onChange={event => set({ qualifications: event.target.value })} /></div></>}</>
}

export function ProfilePage() {
  const profile = useApi<ProfileData>('account/profile')
  return <div className="stack"><PageHead title="Profile" text="Keep your details up to date." /><Load from={profile}>{data => <ProfileForm data={data} />}</Load></div>
}
function ProfileForm({ data }: { data: ProfileData }) {
  const { setUser } = useSession()
  const { toast } = useFeedback()
  const [draft, setDraft] = useState(() => draftFrom(data))
  const save = useAction(async () => { setUser((await api<{ user: CurrentUser }>('account/profile', { method: 'PUT', body: draft })).user); toast('Profile saved.') })
  const edit = { draft, change: setDraft, errors: save.fields }
  return <form className="stack" noValidate onSubmit={event => { event.preventDefault(); void save.run() }}><Card title="Personal information"><div className="stack-md"><BasicFields {...edit} />{data.user.email ? <TextField label="Email" value={data.user.email} disabled hint="Contact support to change your email address." /> : <TextField label="Username" value={data.user.username ?? ''} disabled hint="You sign in with this." />}</div></Card>
    {draft.student && <Card title="Learning profile"><div className="stack"><StudentFields {...edit} /></div></Card>}{draft.teacher && <Card title="Professional profile"><div className="stack"><TeacherFields {...edit} /></div></Card>}
    {save.error && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Save profile</Button></div></form>
}

const preferenceLabels: Record<string, [string, string]> = {
  assignment: ['Assignments', 'New work and deadlines'], quiz: ['Quizzes', 'New quizzes and attempts'], grade: ['Grades', 'New marks and feedback'], course: ['Courses', 'Enrollment, approval and completion updates'], announcement: ['Announcements', 'News from teachers and the platform'],
  achievement: ['Achievements', 'When a milestone is reached'], link: ['Family links', 'Requests and changes'], enrollment: ['Enrollments', 'When someone joins a course'], submission: ['Submissions', 'When a student hands in work'], message: ['Messages', 'New messages about a student'], system: ['Support', 'New support requests'],
}
export function NotificationPreferences() {
  const profile = useApi<ProfileData>('account/profile')
  return <Card title="Notification preferences"><Load from={profile}>{data => <PreferenceForm data={data} />}</Load></Card>
}
function PreferenceForm({ data }: { data: ProfileData }) {
  const { setUser } = useSession()
  const { toast } = useFeedback()
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() => Object.fromEntries(data.notificationTypes.map(type => [type, data.user.notificationPrefs[type] ?? true])))
  const save = useAction(async () => { setUser((await api<{ user: CurrentUser }>('account/notifications', { method: 'PUT', body: { prefs } })).user); toast('Notification preferences saved.') })
  return <form className="stack-md" onSubmit={event => { event.preventDefault(); void save.run() }}>{data.notificationTypes.map(type => <Checkbox key={type} label={preferenceLabels[type][0]} hint={preferenceLabels[type][1]} checked={prefs[type]} onChange={event => setPrefs({ ...prefs, [type]: event.target.checked })} />)}{save.error && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Save preferences</Button></div></form>
}
export function PasswordCard() {
  const { toast } = useFeedback()
  const { user } = useSession()
  const save = useAction(async (form: HTMLFormElement) => { await api('account/password', { method: 'PUT', body: Object.fromEntries(new FormData(form)) }); form.reset(); toast('Password changed. Other devices were signed out.') })
  // A child profile has no password of its own.
  if (user && !user.email) return null
  return <Card title="Password"><form className="stack-md" style={{ maxWidth: 420 }} noValidate onSubmit={event => { event.preventDefault(); void save.run(event.currentTarget) }}><PasswordField name="currentPassword" label="Current password" autoComplete="current-password" error={save.fields.currentPassword} /><PasswordField name="password" label="New password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={save.fields.password} /><PasswordField name="confirmPassword" label="Confirm new password" autoComplete="new-password" error={save.fields.confirmPassword} />{save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Change password</Button></div></form></Card>
}
export function AccountCard() {
  const { user, signOut } = useSession()
  const leave = useAction(signOut)
  return <Card title="Account"><div className="spread"><div><div className="strong">{user?.email ?? 'Child profile'}</div><span className="muted small">{user?.role} account. To close your account, <Link href="/contact">contact support</Link>.</span></div><Button variant="secondary" busy={leave.busy} onClick={() => void leave.run()}>Sign out</Button></div>{leave.error && <Alert tone="error">{leave.error}</Alert>}</Card>
}

type Notification = { id: string; type: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }
export function NotificationsPage() {
  const query = useQuery()
  const { user, refresh } = useSession()
  const view = query.get('view') === 'unread' ? 'unread' : 'all'
  const list = useApi<Page<Notification>>(`notifications?page=${query.get('page') || 1}&unread=${view === 'unread'}`)
  const mark = useAction(async (id?: string) => { await api(id ? `notifications/${id}/read` : 'notifications/read-all', { method: 'POST' }); list.reload(); await refresh() })
  return <div className="stack"><PageHead title="Notifications" text={user?.unreadNotifications ? `You have ${plural(user.unreadNotifications, 'unread notification')}.` : 'You are up to date.'}><Button variant="secondary" disabled={!user?.unreadNotifications} busy={mark.busy} onClick={() => void mark.run()}><CheckCheck size={16} aria-hidden />Mark all as read</Button></PageHead>
    <Tabs label="Notification filter" value={view} onChange={value => query.set({ view: value === 'all' ? null : value })} tabs={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }]} />{mark.error && <Alert tone="error">{mark.error}</Alert>}
    <Load from={list}>{data => <div className="card">{data.items.length ? <><ul className="list">{data.items.map(item => <li key={item.id} className="list-item" style={{ alignItems: 'flex-start' }}><span className={`icon-tile ${item.readAt ? 'teal' : ''}`} style={item.readAt ? { opacity: .6 } : undefined}><Bell size={18} aria-hidden /></span><div className="grow">{item.link ? <Link href={item.link} className={item.readAt ? '' : 'strong'} style={{ color: 'inherit' }} onClick={() => { if (!item.readAt) void mark.run(item.id) }}>{item.title}</Link> : <span className={item.readAt ? '' : 'strong'}>{item.title}</span>}{!item.readAt && <span className="sr-only"> (unread)</span>}<p className="muted small" style={{ overflowWrap: 'anywhere' }}>{item.body}</p><time className="muted small">{formatDateTime(item.createdAt)}</time></div>{!item.readAt && <button type="button" className="icon-btn" aria-label={`Mark “${item.title}” as read`} onClick={() => void mark.run(item.id)}><Check size={18} /></button>}</li>)}</ul><Pagination {...data} onChange={page => query.set({ page: String(page) })} /></> : <Empty icon={<Bell size={20} />} title={view === 'unread' ? 'Nothing unread' : 'No notifications yet'} text="Updates about your courses and account will appear here." />}</div>}</Load></div>
}
