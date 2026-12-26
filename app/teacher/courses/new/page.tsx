'use client'

import { useRouter } from 'next/navigation'
import { api, useAction } from '../../../../lib/client'
import { Alert, Button, ButtonLink, PageHead, TextField } from '../../../../components/ui'

export default function NewCoursePage() {
  const router = useRouter()
  const create = useAction(async (title: string) => router.replace(`/teacher/courses/${(await api<{ course: { id: string } }>('teacher/courses', { method: 'POST', body: { title } })).course.id}`))
  return <div className="stack" style={{ maxWidth: 640 }}><PageHead crumbs={[{ label: 'My courses', href: '/teacher/courses' }]} title="Create a course" text="Start with a title. Your course is saved as a draft and only you can see it." />
    <form className="card stack-md" noValidate onSubmit={event => { event.preventDefault(); void create.run(String(new FormData(event.currentTarget).get('title'))) }}><TextField name="title" label="Course title" placeholder="For example: Fractions made simple" maxLength={150} hint="Say what students will learn. You can change it later." error={create.fields.title} autoFocus />{create.error && !create.fields.title && <Alert tone="error">{create.error}</Alert>}<div className="row"><Button type="submit" busy={create.busy}>Create draft</Button><ButtonLink variant="secondary" href="/teacher/courses">Cancel</ButtonLink></div></form></div>
}
