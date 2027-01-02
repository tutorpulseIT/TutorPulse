'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { studentGroups } from '../../../../lib/models'
import { api, useAction, useApi } from '../../../../lib/client'
import { Alert, Button, ButtonLink, PageHead, SelectField, TextField } from '../../../../components/ui'
import type { Category } from '../../../../components/catalog'

export default function NewCoursePage() {
  const router = useRouter()
  const categories = useApi<{ categories: Category[] }>('categories')
  const [studentGroup, setGroup] = useState('All')
  const [categoryId, setCategory] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const create = useAction(async (title: string) => router.replace(`/teacher/courses/${(await api<{ course: { id: string } }>('teacher/courses', { method: 'POST', body: { title, studentGroup, categoryId: categoryId || null, difficulty: difficulty || null } })).course.id}`))
  return <div className="stack" style={{ maxWidth: 640 }}><PageHead crumbs={[{ label: 'My courses', href: '/teacher/courses' }]} title="Create a course" text="Choose who it is for and give it a title. Your course is saved as a draft and only you can see it." />
    <form className="card stack-md" noValidate onSubmit={event => { event.preventDefault(); void create.run(String(new FormData(event.currentTarget).get('title'))) }}>
      <div className="grid-3" style={{ gap: 16 }}><SelectField label="Class" hint="Only students of this class can enroll." options={[{ value: 'All', label: 'All classes' }, ...studentGroups.map(value => ({ value, label: value }))]} value={studentGroup} onChange={event => setGroup(event.target.value)} /><SelectField label="Subject" placeholder="Choose later" options={(categories.data?.categories ?? []).map(item => ({ value: item.id, label: item.name }))} value={categoryId} onChange={event => setCategory(event.target.value)} /><SelectField label="Level" placeholder="Choose later" hint="Each level has its own certificate." options={['Beginner', 'Intermediate', 'Advanced'].map(value => ({ value, label: value }))} value={difficulty} onChange={event => setDifficulty(event.target.value)} /></div>
      <TextField name="title" label="Course title" placeholder="For example: Class 7 English" maxLength={150} hint="You can change it later." error={create.fields.title} />{create.error && !create.fields.title && <Alert tone="error">{create.error}</Alert>}<div className="row"><Button type="submit" busy={create.busy}>Create draft</Button><ButtonLink variant="secondary" href="/teacher/courses">Cancel</ButtonLink></div></form></div>
}
