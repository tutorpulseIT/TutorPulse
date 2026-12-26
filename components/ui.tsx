'use client'
/* eslint-disable @next/next/no-img-element -- images come from the authenticated file API, which the image optimizer cannot read */

import Link from 'next/link'
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { AlertCircle, AlertTriangle, Check, CheckCircle2, ChevronLeft, ChevronRight, Eye, EyeOff, FileText, Info, Loader2, Search, Star, Upload, X } from 'lucide-react'
import { api, fileUrl, useAction } from '../lib/client'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
type Size = 'sm' | 'md' | 'lg'
const buttonClass = (variant: Variant, size: Size, extra = '') => `btn btn-${variant} ${size === 'md' ? '' : `btn-${size}`} ${extra}`.trim()
export function Button({ variant = 'primary', size = 'md', busy = false, className, children, type = 'button', disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; busy?: boolean }) {
  return <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>{busy && <Loader2 size={16} className="spin" aria-hidden />}{children}</button>
}
export function ButtonLink({ href, variant = 'primary', size = 'md', className, children }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode }) {
  return <Link href={href} className={buttonClass(variant, size, className)}>{children}</Link>
}

type FieldProps = { label: string; hint?: string; error?: string; optional?: boolean }
function FieldShell({ id, label, hint, error, optional, children }: FieldProps & { id: string; children: ReactNode }) {
  return <div className="field"><label htmlFor={id}>{label}{optional && <span className="muted small"> (optional)</span>}</label>{children}{hint && !error && <span className="hint" id={`${id}-note`}>{hint}</span>}{error && <span className="error" id={`${id}-note`}>{error}</span>}</div>
}
const describe = (id: string, { hint, error }: { hint?: string; error?: string }) => ({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': hint || error ? `${id}-note` : undefined })
export function TextField({ label, hint, error, optional, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return <FieldShell {...{ id, label, hint, error, optional }}><input className="input" {...describe(id, { hint, error })} {...rest} /></FieldShell>
}
export function PasswordField({ label, hint, error, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return <FieldShell {...{ id, label, hint, error }}><div className="input-wrap"><input className="input" {...describe(id, { hint, error })} {...rest} type={visible ? 'text' : 'password'} /><button type="button" className="icon-btn" aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></FieldShell>
}
export function TextArea({ label, hint, error, optional, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return <FieldShell {...{ id, label, hint, error, optional }}><textarea className="input" {...describe(id, { hint, error })} {...rest} /></FieldShell>
}
export function SelectField({ label, hint, error, optional, options, placeholder, ...rest }: FieldProps & SelectHTMLAttributes<HTMLSelectElement> & { options: Array<{ value: string; label: string }>; placeholder?: string }) {
  const id = useId()
  return <FieldShell {...{ id, label, hint, error, optional }}><select className="input" {...describe(id, { hint, error })} {...rest}>{placeholder !== undefined && <option value="">{placeholder}</option>}{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></FieldShell>
}
export function Checkbox({ label, hint, ...rest }: { label: ReactNode; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <label className="check"><input type="checkbox" {...rest} /><span>{label}{hint && <small>{hint}</small>}</span></label>
}
// Waits for a pause in typing before updating the results.
export function SearchField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value)
  const [seen, setSeen] = useState(value)
  const [sent, setSent] = useState(value)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  // Follow changes made elsewhere, such as "Clear filters", without touching what is being typed.
  if (value !== seen) { setSeen(value); if (value !== sent) { setText(value); setSent(value) } }
  const commit = (next: string) => { clearTimeout(timer.current); const query = next.trim(); setSent(query); if (query !== value) onChange(query) }
  // Following a link cancels a search that has not started, which would otherwise pull the person back to this page.
  return <form className="search" role="search" onSubmit={event => { event.preventDefault(); commit(text) }} onBlur={event => { if (event.relatedTarget?.closest('a')) clearTimeout(timer.current) }}><Search size={18} aria-hidden /><input className="input" type="search" aria-label={label} placeholder={placeholder ?? label} value={text} onChange={event => { const next = event.target.value; setText(next); clearTimeout(timer.current); timer.current = setTimeout(() => commit(next), 350) }} /></form>
}
export function TagPicker({ label, options, value, onChange, hint }: { label: string; options: string[]; value: string[]; onChange: (value: string[]) => void; hint?: string }) {
  const [custom, setCustom] = useState('')
  const add = () => { const next = custom.trim(); if (next && !value.includes(next)) onChange([...value, next]); setCustom('') }
  return <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}><legend className="field-label" style={{ padding: 0, marginBottom: 6 }}>{label}</legend>{hint && <span className="hint">{hint}</span>}<div className="chips">{[...new Set([...options, ...value])].map(option => <button type="button" key={option} className="chip" aria-pressed={value.includes(option)} onClick={() => onChange(value.includes(option) ? value.filter(item => item !== option) : [...value, option])}>{value.includes(option) && <Check size={14} aria-hidden />}{option}</button>)}</div><div className="row-tight"><input className="input" style={{ maxWidth: 260 }} aria-label={`Add another to ${label.toLowerCase()}`} placeholder="Add another" maxLength={60} value={custom} onChange={event => setCustom(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add() } }} /><Button variant="secondary" onClick={add} disabled={!custom.trim()}>Add</Button></div></fieldset>
}

export type Uploaded = { id: string; name: string }
export function FileUpload({ label, purpose, value, onChange, accept, hint, error }: { label: string; purpose: string; value: Uploaded | null; onChange: (file: Uploaded | null) => void; accept: string; hint?: string; error?: string }) {
  const id = useId()
  const upload = useAction(async (file: File) => {
    const body = new FormData()
    body.set('purpose', purpose); body.set('file', file)
    onChange((await api<{ file: Uploaded }>('files', { method: 'POST', body })).file)
  })
  const image = ['avatar', 'thumbnail', 'branding'].includes(purpose)
  return <div className="field"><label htmlFor={id}>{label}</label><div className="upload">
    {value ? <>{image ? <img src={fileUrl(value.id)} alt="" width={64} height={48} style={{ objectFit: 'cover', borderRadius: 8 }} /> : <FileText size={20} aria-hidden />}<span className="grow truncate">{image ? 'Image uploaded' : value.name}</span></> : <span className="muted grow small">{hint}</span>}
    <input id={id} type="file" className="sr-only" accept={accept} disabled={upload.busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload.run(file) }} />
    <Button variant="secondary" size="sm" busy={upload.busy} onClick={() => document.getElementById(id)?.click()}>{!upload.busy && <Upload size={16} aria-hidden />}{upload.busy ? 'Uploading…' : value ? 'Replace' : 'Choose file'}</Button>
    {value && <Button variant="ghost" size="sm" className="danger" onClick={() => onChange(null)}>Remove</Button>}
  </div>{(upload.error || error) && <span className="error" role="alert">{upload.error || error}</span>}</div>
}
export const imageTypes = 'image/png,image/jpeg,image/webp,image/gif'
export const documentTypes = `.pdf,.docx,.pptx,.xlsx,.txt,.csv,${imageTypes}`

export function Card({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{(title || action) && <div className="card-head"><h2 style={{ fontSize: 17 }}>{title}</h2>{action}</div>}{children}</section>
}
export function Stat({ label, value, note, icon, href }: { label: string; value: ReactNode; note?: string; icon?: ReactNode; href?: string }) {
  const content = <><span className="label">{label}{icon}</span><strong>{value}</strong>{note && <small>{note}</small>}</>
  return href ? <Link href={href} className="card stat">{content}</Link> : <div className="card stat">{content}</div>
}
export type Tone = 'success' | 'warning' | 'error' | 'primary' | 'neutral'
export function Badge({ tone = 'neutral', plain, children }: { tone?: Tone; plain?: boolean; children: ReactNode }) { return <span className={`badge ${tone} ${plain ? 'plain' : ''}`}>{children}</span> }
const statusMap: Record<string, [string, Tone]> = {
  draft: ['Draft', 'neutral'], pending: ['Pending', 'warning'], changes_requested: ['Changes requested', 'warning'], approved: ['Published', 'success'], published: ['Published', 'success'], rejected: ['Rejected', 'error'], archived: ['Archived', 'neutral'],
  active: ['Active', 'success'], completed: ['Completed', 'success'], cancelled: ['Cancelled', 'neutral'], submitted: ['Submitted', 'primary'], graded: ['Graded', 'success'], returned: ['Returned', 'warning'], overdue: ['Overdue', 'error'], open: ['Open', 'warning'], resolved: ['Resolved', 'success'], revoked: ['Removed', 'neutral'],
}
export function Status({ value, label }: { value: string; label?: string }) { const [text, tone] = statusMap[value] ?? [value, 'neutral']; return <Badge tone={tone}>{label ?? text}</Badge> }
export function Alert({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning' | 'error'; children: ReactNode }) {
  const Icon = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: AlertCircle }[tone]
  return <div className={`alert ${tone}`} role={tone === 'error' ? 'alert' : 'status'}><Icon size={18} aria-hidden /><div>{children}</div></div>
}
export function Progress({ value, label = 'Progress' }: { value: number; label?: string }) {
  return <div className={`progress ${value >= 100 ? 'done' : ''}`}><div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${value}%` }} /></div><span className="num">{value}%</span></div>
}
export function Avatar({ name, fileId, size = 40 }: { name: string; fileId?: string | null; size?: number }) {
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * .36 }} aria-hidden>{fileId ? <img src={fileUrl(fileId)} alt="" /> : name.split(/\s+/).filter(Boolean).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
}
export function Stars({ value }: { value: number }) { return <span className="stars" role="img" aria-label={`${value} out of 5`}>{[1, 2, 3, 4, 5].map(star => <Star key={star} size={16} fill={value >= star - .25 ? 'currentColor' : 'none'} />)}</span> }
export function Tooltip({ text, children }: { text: string; children: ReactNode }) { return <span className="tip">{children}<span role="tooltip">{text}</span></span> }

export function Empty({ icon, title, text, children, compact, page }: { page?: boolean; icon?: ReactNode; title: string; text?: string; children?: ReactNode; compact?: boolean }) {
  return <div className={`empty ${compact ? 'compact' : ''}`}>{icon && <span className="icon-tile">{icon}</span>}{page ? <h1>{title}</h1> : <h3>{title}</h3>}{text && <p>{text}</p>}{children}</div>
}
export function Skeleton({ height = 120, count = 1 }: { height?: number; count?: number }) { return <>{Array.from({ length: count }, (_, index) => <div key={index} className="skeleton" style={{ height }} />)}</> }
type Loadable<T> = { data?: T; error?: string; loading: boolean; reload: () => void }
export function Load<T>({ from, children, skeleton }: { from: Loadable<T>; children: (data: T) => ReactNode; skeleton?: ReactNode }) {
  if (from.data !== undefined && !from.error) return <>{children(from.data)}</>
  if (from.error) return <div className="card"><Empty icon={<AlertCircle size={20} />} title="This could not be loaded" text={from.error}><Button variant="secondary" onClick={from.reload}>Try again</Button></Empty></div>
  return <div className="stack" role="status"><span className="sr-only">Loading</span>{skeleton ?? <><Skeleton height={96} /><Skeleton height={280} /></>}</div>
}

export function PageHead({ title, text, children, crumbs }: { title: ReactNode; text?: ReactNode; children?: ReactNode; crumbs?: Array<{ label: string; href: string }> }) {
  return <div>{crumbs && <nav className="crumbs" aria-label="Breadcrumb">{crumbs.map(crumb => <span key={crumb.href} className="row-tight" style={{ gap: 4 }}><Link href={crumb.href}>{crumb.label}</Link><ChevronRight aria-hidden /></span>)}<span aria-current="page" className="truncate" style={{ maxWidth: 280 }}>{title}</span></nav>}<header className="page-head"><div><h1>{title}</h1>{text && <p>{text}</p>}</div>{children && <div className="row">{children}</div>}</header></div>
}
export function Tabs({ label, tabs, value, onChange }: { label: string; tabs: Array<{ value: string; label: string; count?: number }>; value: string; onChange: (value: string) => void }) {
  const list = useRef<HTMLDivElement>(null)
  return <div className="tabs" role="tablist" aria-label={label} ref={list} onKeyDown={event => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (tabs.findIndex(tab => tab.value === value) + step + tabs.length) % tabs.length
    onChange(tabs[next].value); (list.current?.children[next] as HTMLElement).focus()
  }}>{tabs.map(tab => <button key={tab.value} type="button" role="tab" aria-selected={tab.value === value} tabIndex={tab.value === value ? 0 : -1} onClick={() => onChange(tab.value)}>{tab.label}{tab.count !== undefined && <span className="num">{tab.count}</span>}</button>)}</div>
}
export function Pagination({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null
  return <nav className="pagination" aria-label="Pages"><span>Page {page} of {pages} · {total.toLocaleString()} total</span><div className="row-tight"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={16} aria-hidden />Previous</Button><Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next<ChevronRight size={16} aria-hidden /></Button></div></nav>
}
export function Table({ caption, head, children }: { caption: string; head: ReactNode[]; children: ReactNode }) {
  return <div className="table-wrap" tabIndex={0} role="region" aria-label={caption}><table><caption className="sr-only">{caption}</caption><thead><tr>{head.map((cell, index) => <th key={index} scope="col">{cell}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { const element = dialog.current; if (element && !element.open) element.showModal(); return () => element?.close() }, [])
  return <dialog ref={dialog} className={`modal ${wide ? 'wide' : ''}`} aria-labelledby={id} onCancel={event => { if (event.target === event.currentTarget) { event.preventDefault(); onClose() } }}><div className="modal-head"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button></div><div className="modal-body">{children}</div></dialog>
}

type ConfirmRequest = { title: string; text: string; confirm: string; danger?: boolean; action: () => Promise<unknown> }
const FeedbackContext = createContext<{ toast: (text: string, tone?: 'success' | 'error') => void; confirm: (request: ConfirmRequest) => void } | null>(null)
export function useFeedback() { const value = useContext(FeedbackContext); if (!value) throw new Error('FeedbackProvider is missing.'); return value }
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Array<{ id: number; text: string; tone: 'success' | 'error' }>>([])
  const [request, setRequest] = useState<ConfirmRequest | null>(null)
  const next = useRef(0)
  const dismiss = useCallback((id: number) => setToasts(list => list.filter(item => item.id !== id)), [])
  const toast = useCallback((text: string, tone: 'success' | 'error' = 'success') => { const id = ++next.current; setToasts(list => [...list.slice(-2), { id, text, tone }]); setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 5000) }, [dismiss])
  const value = useMemo(() => ({ toast, confirm: setRequest }), [toast])
  return <FeedbackContext.Provider value={value}>{children}{request && <ConfirmDialog request={request} onClose={() => setRequest(null)} />}<div className="toasts" aria-live="polite">{toasts.map(item => <div key={item.id} className={`toast ${item.tone}`}>{item.tone === 'error' ? <AlertCircle size={18} aria-hidden /> : <CheckCircle2 size={18} aria-hidden />}<span>{item.text}</span><button type="button" aria-label="Dismiss" onClick={() => dismiss(item.id)}><X size={16} /></button></div>)}</div></FeedbackContext.Provider>
}
function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const action = useAction(request.action)
  return <Modal title={request.title} onClose={onClose}><p className="muted">{request.text}</p>{action.error && <Alert tone="error">{action.error}</Alert>}<div className="form-actions" style={{ justifyContent: 'flex-end' }}><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={request.danger ? 'danger' : 'primary'} busy={action.busy} onClick={async () => { if (await action.run()) onClose() }}>{request.confirm}</Button></div></Modal>
}

export function Menu({ label, trigger, className = 'icon-btn', children }: { label?: string; trigger: ReactNode; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])
  return <div className="menu" ref={root}><button type="button" className={className} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>{trigger}</button>{open && <div className="menu-pop" onClick={() => setOpen(false)}>{children}</div>}</div>
}

export type Point = { label: string; value: number; title?: string }
export function Columns({ data, name, unit = '', max }: { data: Point[]; name: string; unit?: string; max?: number }) {
  const peak = max ?? Math.max(...data.map(point => point.value), 0)
  if (!data.length || !data.some(point => point.value > 0)) return <Empty compact title="Nothing recorded yet" text={`${name} will appear here once there is activity.`} />
  const step = max ? max / 4 : niceStep(peak)
  const top = max ?? Math.ceil(peak / step) * step
  const every = Math.ceil(data.length / 8)
  return <figure><div className="columns"><div className="columns-plot">{Array.from({ length: Math.round(top / step) }, (_, index) => (index + 1) * step).map(line => <div key={line} className="rule" style={{ bottom: `${100 * line / top}%` }} aria-hidden><span>{line.toLocaleString()}</span></div>)}{data.map((point, index) => <button type="button" key={index} className="col" aria-label={`${point.title ?? point.label}: ${point.value}${unit}`}><i style={{ height: `${100 * point.value / top}%` }} /><span className="bubble" style={{ marginBottom: 0 }}>{point.title ?? point.label} · <b>{point.value.toLocaleString()}{unit}</b></span></button>)}</div><div className="columns-axis" aria-hidden>{data.map((point, index) => <span key={index} className={index % (every * 2) ? 'wide-label' : undefined}>{index % every === 0 ? point.label : ''}</span>)}</div></div><figcaption className="sr-only">{name}</figcaption></figure>
}
const niceStep = (peak: number) => { const rough = peak / 4; const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1))); return Math.max(1, [1, 2, 5, 10].map(unit => unit * power).find(value => value >= rough) ?? power) }
export function Bars({ data, unit = '', max, empty = 'Nothing recorded yet' }: { data: Array<{ label: string; value: number | null; note?: string }>; unit?: string; max?: number; empty?: string }) {
  if (!data.length) return <Empty compact title={empty} />
  const top = max ?? Math.max(...data.map(item => item.value ?? 0), 1)
  return <ul className="hbars">{data.map((item, index) => <li className="hbar" key={index}><div><span className="truncate">{item.label}</span><b className="num nowrap">{item.value === null ? 'No data' : `${item.value.toLocaleString()}${unit}`}{item.note && <span className="muted" style={{ fontWeight: 400 }}> {item.note}</span>}</b></div><div className="track" aria-hidden>{Boolean(item.value) && <i style={{ width: `${100 * item.value! / top}%` }} />}</div></li>)}</ul>
}
