'use client'

import Link from 'next/link'
import { use, useState } from 'react'
import type { Role } from '../../../../lib/types'
import { api, useAction, formatDate, formatDateTime, formatPercent, plural, useApi } from '../../../../lib/client'
import { useSession } from '../../../../components/session'
import { useUserActions } from '../../../../components/admin'
import { Alert, Avatar, Badge, Button, Card, Empty, Load, PageHead, Progress, SelectField, Status, Table, TextField, useFeedback } from '../../../../components/ui'

type Data = {
  user: { id: string; name: string; email: string | null; username: string | null; role: Role; phone: string | null; isActive: boolean; avatarFileId: string | null; createdAt: string; lastActiveAt: string | null; onboardedAt: string | null; educationLevel: string | null; biography: string | null; expertise: string | null; subjects: string[] | null; experienceYears: number | null; qualifications: string | null }
  courses: Array<{ id: string; title: string; status: string; progress?: number; enrollmentCount?: number }>; averages: { quiz: number | null; assignment: number | null } | null
  links: Array<{ id: string; status: string; createdAt: string; parentName: string; parentId: string | null; studentName: string | null; studentId: string | null; studentEmail: string }>
}
export default function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { user: me } = useSession()
  const { confirm, toast } = useFeedback()
  const data = useApi<Data>(`admin/users/${use(params).id}`)
  const actions = useUserActions(data.reload)
  return <Load from={data}>{({ user, courses, averages, links }) => {
    const details: Array<[string, React.ReactNode]> = [['Email', user.email], ['Username', user.username], ['Phone', user.phone], ['Registered', formatDate(user.createdAt)], ['Last active', formatDateTime(user.lastActiveAt, 'Never')], ['Setup', user.role === 'Admin' ? null : user.onboardedAt ? `Finished ${formatDate(user.onboardedAt)}` : 'Not finished'], ['Education level', user.educationLevel], ['Expertise', user.expertise], ['Subjects', user.subjects?.join(', ')], ['Experience', user.experienceYears === null ? null : plural(user.experienceYears, 'year')], ['Qualifications', user.qualifications], ['Quiz average', averages && formatPercent(averages.quiz)], ['Assignment average', averages && formatPercent(averages.assignment)]]
    return <div className="stack"><PageHead crumbs={[{ label: 'Users', href: '/admin/users' }]} title={user.name}><Badge plain tone="primary">{user.role}</Badge><Badge tone={user.isActive ? 'success' : 'error'}>{user.isActive ? 'Active' : 'Deactivated'}</Badge></PageHead>
      <div className="grid-main"><div className="stack"><Card title="Details"><div className="stack-md"><Avatar name={user.name} fileId={user.avatarFileId} size={64} /><dl className="grid-2" style={{ gap: 16 }}>{details.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="muted small">{label}</dt><dd className="strong" style={{ overflowWrap: 'anywhere' }}>{value}</dd></div>)}</dl>{user.biography && <p className="prose">{user.biography}</p>}</div></Card>
        {(user.role === 'Student' || user.role === 'Teacher') && <Card title="Courses">{courses.length ? <Table caption="Courses" head={['Course', 'Status', user.role === 'Student' ? 'Progress' : 'Students']}>{courses.map(course => <tr key={course.id}><td><Link className="strong" href={`/admin/courses/${course.id}`}>{course.title}</Link></td><td><Status value={course.status} /></td><td style={{ minWidth: 140 }}>{course.progress === undefined ? course.enrollmentCount : <Progress value={course.progress} label={course.title} />}</td></tr>)}</Table> : <Empty compact title="No courses" />}</Card>}
        {(user.role === 'Student' || user.role === 'Parent') && <Card title="Family links">{links.length ? <ul className="list">{links.map(link => <li key={link.id} className="spread"><div>{user.role === 'Parent' ? link.studentId ? <Link className="strong" href={`/admin/users/${link.studentId}`}>{link.studentName}</Link> : <span className="strong">{link.studentEmail}</span> : link.parentId ? <Link className="strong" href={`/admin/users/${link.parentId}`}>{link.parentName}</Link> : <span className="strong">{link.parentName}</span>}<div className="muted small">{formatDate(link.createdAt)}</div></div><div className="row-tight"><Status value={link.status} label={link.status === 'approved' ? 'Linked' : undefined} />{(link.status === 'approved' || link.status === 'pending') && <Button size="sm" variant="secondary" onClick={() => confirm({ title: 'Remove this family link?', text: 'The parent immediately loses access to the student’s record.', confirm: 'Remove link', danger: true, action: async () => { await api(`admin/links/${link.id}`, { method: 'DELETE' }); toast('Family link removed.'); data.reload() } })}>Remove</Button>}</div></li>)}</ul> : <Empty compact title="No family links" />}</Card>}</div>
        <Card title="Access">{user.id === me?.id ? <Alert>This is your own account. Another administrator must change its access.</Alert> : <div className="stack-md"><SelectField label="Role" hint="A role can change only while the account has no courses, enrollments or family links." options={['Student', 'Teacher', 'Parent', 'Admin'].map(value => ({ value, label: value }))} value={user.role} onChange={event => actions.changeRole(user, event.target.value)} /><Button variant={user.isActive ? 'danger' : 'primary'} onClick={() => actions.toggle(user)}>{user.isActive ? 'Deactivate account' : 'Activate account'}</Button>{user.isActive && user.role !== 'Admin' && <ResetLink user={user} />}</div>}</Card></div></div>
  }}</Load>
}
function ResetLink({ user }: { user: { id: string; name: string } }) {
  const { toast } = useFeedback()
  const [link, setLink] = useState('')
  const create = useAction(async () => setLink(new URL((await api<{ path: string }>(`admin/users/${user.id}/reset-link`, { method: 'POST' })).path, location.origin).href))
  const copy = () => navigator.clipboard.writeText(link).then(() => toast('Link copied.'), () => toast('Select the link and copy it.', 'error'))
  return <div className="stack-sm">{link ? <><TextField label="Password reset link" hint={`Send this only to ${user.name}. It works once, for 24 hours.`} readOnly value={link} onFocus={event => event.target.select()} /><Button variant="secondary" onClick={copy}>Copy link</Button></> : <Button variant="secondary" busy={create.busy} onClick={() => void create.run()}>Create password reset link</Button>}{create.error && <Alert tone="error">{create.error}</Alert>}</div>
}
