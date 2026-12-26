'use client'

import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { api, formatDate, formatDateTime, useAction, useApi, useQuery } from '../lib/client'
import { useSession } from './session'
import { Alert, Avatar, Badge, Button, Empty, Load } from './ui'

type Conversation = { id: string; updatedAt: string; courseTitle: string; studentId: string; studentName: string; otherName: string; otherAvatar: string | null; lastMessage: string | null; unread: number }
type Message = { id: string; body: string; mine: boolean; createdAt: string; readAt: string | null }
export function Messages({ empty, version = 0 }: { empty: string; version?: number }) {
  const query = useQuery()
  const list = useApi<{ conversations: Conversation[] }>(`conversations?v=${version}`)
  const selected = query.get('conversation')
  return <Load from={list}>{({ conversations }) => {
    const current = conversations.find(item => item.id === selected)
    if (!conversations.length) return <div className="card"><Empty icon={<MessageSquare size={20} />} title="No conversations yet" text={empty} /></div>
    return <div className="card chat"><ul className="chat-list" aria-label="Conversations">{conversations.map(item => <li key={item.id}><button type="button" aria-current={item.id === selected ? 'true' : undefined} onClick={() => query.set({ conversation: item.id })}><Avatar name={item.otherName} fileId={item.otherAvatar} size={36} /><span className="grow"><span className="spread" style={{ flexWrap: 'nowrap' }}><b className="truncate">{item.otherName}</b><time className="muted small nowrap">{formatDate(item.updatedAt)}</time></span><span className="muted small truncate" style={{ display: 'block' }}>{item.studentName} · {item.courseTitle}</span><span className="small truncate" style={{ display: 'block' }}>{item.lastMessage}</span></span>{item.unread > 0 && <Badge plain tone="primary">{item.unread}<span className="sr-only"> unread</span></Badge>}</button></li>)}</ul>{current ? <Thread key={current.id} conversation={current} onChange={list.reload} /> : <div className="chat-pane"><Empty icon={<MessageSquare size={20} />} title="Choose a conversation" /></div>}</div>
  }}</Load>
}
function Thread({ conversation, onChange }: { conversation: Conversation; onChange: () => void }) {
  const { refresh } = useSession()
  const thread = useApi<{ messages: Message[] }>(`conversations/${conversation.id}`)
  const [body, setBody] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const { reload } = thread
  const count = thread.data?.messages.length ?? 0
  useEffect(() => { const timer = setInterval(() => { if (document.visibilityState === 'visible') reload() }, 15_000); return () => clearInterval(timer) }, [reload])
  useEffect(() => { if (count) { end.current?.scrollTo({ top: end.current.scrollHeight }); onChange(); void refresh() } }, [count, onChange, refresh])
  const send = useAction(async () => { await api(`conversations/${conversation.id}/messages`, { method: 'POST', body: { body } }); setBody(''); reload() })
  return <section className="chat-pane" aria-label={`Conversation with ${conversation.otherName}`}><header style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)" }}><strong>{conversation.otherName}</strong><div className="muted small">About {conversation.studentName} in {conversation.courseTitle}</div></header><div className="chat-log" ref={end} aria-live="polite" tabIndex={0}><Load from={thread}>{({ messages }) => <>{messages.map(message => <div key={message.id} className={`bubble-msg ${message.mine ? 'mine' : ''}`}><p>{message.body}</p><small>{formatDateTime(message.createdAt)}{message.mine && message.readAt && ' · Read'}</small></div>)}</>}</Load></div>
    {send.error && <Alert tone="error">{send.error}</Alert>}<form className="chat-form" onSubmit={event => { event.preventDefault(); if (body.trim()) void send.run() }}><textarea className="input" rows={2} style={{ minHeight: 48 }} maxLength={4000} aria-label="Write a message" placeholder="Write a message" value={body} onChange={event => setBody(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} /><Button type="submit" busy={send.busy} disabled={!body.trim()}><Send size={16} aria-hidden />Send</Button></form></section>
}
