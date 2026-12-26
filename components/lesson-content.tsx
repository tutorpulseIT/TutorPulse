'use client'
/* eslint-disable @next/next/no-img-element -- lesson images come from the file API */

import { Download, ExternalLink } from 'lucide-react'
import { fileUrl } from '../lib/client'
import { Empty } from './ui'

export type LessonContentData = { title: string; contentType: string; body: string; url: string | null; fileId: string | null; fileName: string | null }
function embedUrl(link: string) {
  const url = new URL(link)
  const host = url.hostname.replace(/^www\.|^m\./, '')
  const youtube = host === 'youtu.be' ? url.pathname.slice(1) : host === 'youtube.com' ? url.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1] : null
  if (youtube && /^[\w-]{6,20}$/.test(youtube)) return `https://www.youtube-nocookie.com/embed/${youtube}`
  const vimeo = host === 'vimeo.com' || host === 'player.vimeo.com' ? /(\d{5,})/.exec(url.pathname)?.[1] : null
  return vimeo ? `https://player.vimeo.com/video/${vimeo}` : null
}
export function LessonContent({ lesson }: { lesson: LessonContentData }) {
  const embed = lesson.contentType === 'video' && lesson.url ? embedUrl(lesson.url) : null
  const directVideo = lesson.url && /\.(mp4|webm|ogg)(\?|$)/i.test(lesson.url)
  const file = lesson.fileName?.toLowerCase() ?? ''
  return <div className="stack-md">
    {lesson.contentType === 'video' && lesson.url && (embed ? <iframe className="frame" src={embed} title={lesson.title} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : directVideo ? <video className="frame" src={lesson.url} controls preload="metadata" /> : <ExternalCard url={lesson.url} label="Watch the video" />)}
    {lesson.contentType === 'link' && lesson.url && <ExternalCard url={lesson.url} label="Open the lesson page" />}
    {lesson.contentType === 'document' && (lesson.fileId ? <>{file.endsWith('.pdf') ? <iframe className="frame doc" src={fileUrl(lesson.fileId)} title={lesson.fileName ?? lesson.title} /> : /\.(png|jpe?g|webp|gif)$/.test(file) ? <img src={fileUrl(lesson.fileId)} alt={lesson.title} style={{ borderRadius: 12 }} /> : null}<div><a className="btn btn-secondary" href={fileUrl(lesson.fileId, true)}><Download size={16} aria-hidden />Download {lesson.fileName}</a></div></> : <Empty title="This document is no longer available" text="Ask your teacher to upload it again." />)}
    {lesson.body && <div className="prose" style={{ fontSize: 16, lineHeight: 1.75 }}>{lesson.body}</div>}
  </div>
}
function ExternalCard({ url, label }: { url: string; label: string }) {
  return <div className="card"><Empty icon={<ExternalLink size={20} />} title="This lesson is on another website" text={new URL(url).hostname}><a className="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer">{label}<ExternalLink size={16} aria-hidden /></a></Empty></div>
}
