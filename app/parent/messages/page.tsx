'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api, useAction, useApi, useQuery } from '../../../lib/client'
import type { ChildrenData } from '../../../components/children'
import { Messages } from '../../../components/messages'
import { Alert, Button, Empty, Load, Modal, PageHead, SelectField, TextArea } from '../../../components/ui'

type Teacher = { teacherId: string; name: string; courseId: string; courseTitle: string; acceptsMessages: boolean }
export default function ParentMessages() {
  const query = useQuery()
  const [open, setOpen] = useState(false)
  const [version, setVersion] = useState(0)
  return <div className="stack"><PageHead title="Teacher messages" text="Write to the teachers of your child’s courses."><Button onClick={() => setOpen(true)}><Plus size={16} aria-hidden />New message</Button></PageHead><Messages version={version} empty="Start a conversation with one of your child’s teachers." />{open && <Modal title="New message" onClose={() => setOpen(false)}><NewMessage onSent={id => { setOpen(false); setVersion(version + 1); query.set({ conversation: id }) }} /></Modal>}</div>
}
function NewMessage({ onSent }: { onSent: (id: string) => void }) {
  const family = useApi<ChildrenData>('parent/children')
  const [picked, setPicked] = useState('')
  const childId = picked || family.data?.children[0]?.id || null
  const teachers = useApi<{ teachers: Teacher[] }>(childId && `parent/children/${childId}/teachers`)
  const send = useAction(async (form: FormData) => onSent((await api<{ conversation: { id: string } }>('parent/conversations', { method: 'POST', body: { studentId: childId, courseId: form.get('courseId'), body: form.get('body') } })).conversation.id))
  return <Load from={family}>{({ children }) => children.length ? <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void send.run(new FormData(event.currentTarget)) }}><SelectField label="About" options={children.map(child => ({ value: child.id, label: child.name }))} value={childId ?? ''} onChange={event => setPicked(event.target.value)} />
    <Load from={teachers}>{({ teachers: list }) => { const available = list.filter(item => item.acceptsMessages); return available.length ? <><SelectField name="courseId" label="Teacher" options={available.map(item => ({ value: item.courseId, label: `${item.name} (${item.courseTitle})` }))} /><TextArea name="body" label="Message" rows={5} maxLength={4000} error={send.fields.body} />{send.error && !send.fields.body && <Alert tone="error">{send.error}</Alert>}<div><Button type="submit" busy={send.busy}>Send message</Button></div></> : <Alert>No teacher is available to message for this child. A teacher appears here once your child joins their course, unless they have turned messages off.</Alert> }}</Load></form> : <Empty compact title="Link your child first" text="You can write to teachers once your child approves your request." />}</Load>
}
