'use client'

import Link from 'next/link'
import { useState } from 'react'
import { FolderTree, Pencil, Plus, X } from 'lucide-react'
import type { Category } from '../../../lib/models'
import { api, plural, useAction, useApi } from '../../../lib/client'
import { Alert, Button, Empty, Load, Modal, PageHead, SelectField, TextArea, TextField, useFeedback } from '../../../components/ui'

type Editing = { kind: 'category'; item?: Category } | { kind: 'subject'; categoryId: string; item?: { id: string; name: string } } | { kind: 'delete'; item: Category }
export default function CategoriesPage() {
  const { confirm, toast } = useFeedback()
  const [editing, setEditing] = useState<Editing | null>(null)
  const data = useApi<{ categories: Category[] }>('admin/categories')
  const done = (message: string) => { setEditing(null); toast(message); data.reload() }
  return <div className="stack"><PageHead title="Categories" text="Organise the course catalog by category and subject."><Button onClick={() => setEditing({ kind: 'category' })}><Plus size={16} aria-hidden />Add category</Button></PageHead><Load from={data}>{({ categories }) => <>{categories.length ? <div className="grid-2">{categories.map(item => <article key={item.id} className="card stack-md"><div className="spread"><div><h2 style={{ fontSize: 17 }}>{item.name}</h2><Link className="small" href={`/admin/courses?category=${item.id}`}>{plural(item.courseCount ?? 0, 'course')}</Link></div><div className="row-tight"><Button size="sm" variant="secondary" onClick={() => setEditing({ kind: 'category', item })}>Edit</Button><Button size="sm" variant="ghost" className="danger" onClick={() => setEditing({ kind: 'delete', item })}>Delete</Button></div></div>{item.description && <p className="muted">{item.description}</p>}
      <ul className="chips" aria-label={`Subjects in ${item.name}`}>{item.subjects.map(subject => <li key={subject.id} className="chip">{subject.name}<button type="button" aria-label={`Rename ${subject.name}`} onClick={() => setEditing({ kind: 'subject', categoryId: item.id, item: subject })}><Pencil size={13} /></button><button type="button" aria-label={`Delete ${subject.name}`} onClick={() => confirm({ title: `Delete ${subject.name}?`, text: 'Only subjects that no course uses can be deleted.', confirm: 'Delete', danger: true, action: async () => { await api(`admin/subjects/${subject.id}`, { method: 'DELETE' }); toast('Subject deleted.'); data.reload() } })}><X size={14} /></button></li>)}<li><Button size="sm" variant="ghost" onClick={() => setEditing({ kind: 'subject', categoryId: item.id })}><Plus size={14} aria-hidden />Add subject</Button></li></ul></article>)}</div> : <div className="card"><Empty icon={<FolderTree size={20} />} title="No categories yet" text="Teachers need a category before they can publish a course." /></div>}
    {editing?.kind === 'category' && <Modal title={editing.item ? 'Edit category' : 'Add category'} onClose={() => setEditing(null)}><SaveForm path={editing.item ? `admin/categories/${editing.item.id}` : 'admin/categories'} update={Boolean(editing.item)} onDone={() => done('Category saved.')}>{fields => <><TextField name="name" label="Category name" maxLength={60} defaultValue={editing.item?.name} error={fields.name} /><TextArea name="description" label="Description" optional rows={3} maxLength={300} defaultValue={editing.item?.description} /></>}</SaveForm></Modal>}
    {editing?.kind === 'subject' && <Modal title={editing.item ? 'Rename subject' : 'Add subject'} onClose={() => setEditing(null)}><SaveForm path={editing.item ? `admin/subjects/${editing.item.id}` : `admin/categories/${editing.categoryId}/subjects`} update={Boolean(editing.item)} onDone={() => done('Subject saved.')}>{fields => <TextField name="name" label="Subject name" maxLength={60} defaultValue={editing.item?.name} error={fields.name} />}</SaveForm></Modal>}
    {editing?.kind === 'delete' && <Modal title={`Delete ${editing.item.name}?`} onClose={() => setEditing(null)}><DeleteForm item={editing.item} others={categories.filter(item => item.id !== editing.item.id)} onDone={() => done('Category deleted.')} /></Modal>}</>}</Load></div>
}
function SaveForm({ path, update, children, onDone }: { path: string; update: boolean; children: (fields: Record<string, string>) => React.ReactNode; onDone: () => void }) {
  const save = useAction(async (form: FormData) => { await api(path, { method: update ? 'PUT' : 'POST', body: Object.fromEntries(form) }); onDone() })
  return <form className="stack-md" noValidate onSubmit={event => { event.preventDefault(); void save.run(new FormData(event.currentTarget)) }}>{children(save.fields)}{save.error && !save.fields.name && <Alert tone="error">{save.error}</Alert>}<div><Button type="submit" busy={save.busy}>Save</Button></div></form>
}
function DeleteForm({ item, others, onDone }: { item: Category; others: Category[]; onDone: () => void }) {
  const [moveTo, setMoveTo] = useState('')
  const remove = useAction(async () => { await api(`admin/categories/${item.id}/delete`, { method: 'POST', body: { moveTo: moveTo || null } }); onDone() })
  return <form className="stack-md" onSubmit={event => { event.preventDefault(); void remove.run() }}><p className="muted">{item.courseCount ? `${plural(item.courseCount, 'course')} use this category. Choose where to move them.` : 'No courses use this category.'} Its subjects are deleted.</p>{Boolean(item.courseCount) && <SelectField label="Move courses to" placeholder="Choose a category" options={others.map(other => ({ value: other.id, label: other.name }))} value={moveTo} onChange={event => setMoveTo(event.target.value)} error={remove.fields.moveTo} />}{remove.error && !remove.fields.moveTo && <Alert tone="error">{remove.error}</Alert>}<div><Button type="submit" variant="danger" busy={remove.busy} disabled={Boolean(item.courseCount) && !moveTo}>Delete category</Button></div></form>
}
