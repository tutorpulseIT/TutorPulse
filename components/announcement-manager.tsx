'use client'

import { useState } from 'react'
import { Megaphone, Plus } from 'lucide-react'
import type { Announcement } from '../lib/models'
import { api, formatDateTime, useAction, useQuery } from '../lib/client'
import { Alert, Badge, Button, Empty, Modal, SelectField, TextArea, TextField, useFeedback } from './ui'

type Target = { name: 'courseId' | 'audience'; label: string; options: Array<{ value: string; label: string }>; fixed?: boolean }
export function AnnouncementManager({ items, endpoint, target, onChange }: { items: Announcement[]; endpoint: string; target: Target; onChange: () => void }) {
  const query = useQuery()
  const { confirm, toast } = useFeedback()
  const [editing, setEditing] = useState<Announcement | 'new' | null>(query.get('new') ? 'new' : null)
  const close = () => { setEditing(null); if (query.get('new')) query.set({ new: null }) }
  return <div className="stack-md"><div><Button disabled={!target.options.length} onClick={() => setEditing('new')}><Plus size={16} aria-hidden />New announcement</Button></div>
    {items.length ? items.map(item => <article key={item.id} className="card stack-sm"><div className="spread"><h2 style={{ fontSize: 17 }}>{item.title}</h2><Badge plain tone="primary">{target.options.find(option => option.value === item[target.name])?.label ?? item.courseTitle}</Badge></div><p className="prose">{item.body}</p><div className="spread"><span className="muted small">{formatDateTime(item.createdAt)}{item.updatedAt && item.updatedAt !== item.createdAt && ` · Edited ${formatDateTime(item.updatedAt)}`}</span><div className="row-tight"><Button size="sm" variant="secondary" onClick={() => setEditing(item)}>Edit</Button><Button size="sm" variant="ghost" className="danger" onClick={() => confirm({ title: `Delete ${item.title}?`, text: 'It disappears for everyone. Notifications already sent stay in their inbox.', confirm: 'Delete', danger: true, action: async () => { await api(`${endpoint}/${item.id}`, { method: 'DELETE' }); toast('Announcement deleted.'); onChange() } })}>Delete</Button></div></div></article>) : <div className="card"><Empty icon={<Megaphone size={20} />} title="No announcements yet" text={target.options.length ? 'Share news, reminders or changes.' : 'Create a course before posting an announcement.'} /></div>}
    {editing && target.options.length > 0 && <Modal title={editing === 'new' ? 'New announcement' : 'Edit announcement'} onClose={close}><AnnouncementForm item={editing === 'new' ? null : editing} endpoint={endpoint} target={target} onDone={() => { toast(editing === 'new' ? 'Announcement published.' : 'Announcement updated.'); close(); onChange() }} /></Modal>}</div>
}
function AnnouncementForm({ item, endpoint, target, onDone }: { item: Announcement | null; endpoint: string; target: Target; onDone: () => void }) {
  const fixed = Boolean(item && target.fixed)
  const save = useAction(async (form: FormData) => { await api(item ? `${endpoint}/${item.id}` : endpoint, { method: item ? 'PUT' : 'POST', body: { ...Object.fromEntries(form), ...(fixed && { [target.name]: item![target.name] }) } }); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run(new FormData(event.currentTarget)) }}><SelectField name={target.name} label={target.label} disabled={fixed} options={target.options} defaultValue={item?.[target.name]} /><TextField name="title" label="Title" maxLength={150} defaultValue={item?.title} error={save.fields.title} /><TextArea name="body" label="Message" rows={6} maxLength={5000} defaultValue={item?.body} error={save.fields.body} />{!item && <p className="muted small">Everyone in this group gets a notification.</p>}{save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>{item ? 'Save changes' : 'Publish'}</Button></div></form>
}
