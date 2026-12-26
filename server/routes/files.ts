import { one } from '../db'
import { ApiError, isUuid, notFound, type Router, type SessionUser } from '../http'
import { canViewStudent } from '../services'
import { rateLimit } from '../auth'

const images: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }
const documents: Record<string, string> = {
  'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
}
const MB = 1024 * 1024
const purposes: Record<string, { roles: string[]; types: Record<string, string>; max: number }> = {
  avatar: { roles: ['Student', 'Teacher', 'Parent', 'Admin'], types: images, max: 2 * MB },
  thumbnail: { roles: ['Teacher'], types: images, max: 3 * MB },
  course: { roles: ['Teacher'], types: { ...images, ...documents }, max: 10 * MB },
  submission: { roles: ['Student'], types: { ...images, ...documents }, max: 10 * MB },
  branding: { roles: ['Admin'], types: images, max: 2 * MB },
}

function looksLike(mime: string, data: Buffer) {
  const start = data.subarray(0, 12).toString('latin1')
  if (mime === 'image/png') return start.startsWith('\x89PNG')
  if (mime === 'image/jpeg') return start.startsWith('\xff\xd8\xff')
  if (mime === 'image/gif') return start.startsWith('GIF8')
  if (mime === 'image/webp') return start.startsWith('RIFF') && start.endsWith('WEBP')
  if (mime === 'application/pdf') return start.startsWith('%PDF')
  if (mime.startsWith('application/vnd.openxml')) return start.startsWith('PK')
  return true
}

type StoredFile = { id: string; owner_id: string | null; owner_role: string | null; purpose: string }
async function mayRead(user: SessionUser | null, file: StoredFile) {
  if (file.purpose === 'thumbnail' || file.purpose === 'branding') return true
  if (file.purpose === 'avatar' && file.owner_role === 'Teacher') return true
  if (!user) return false
  if (user.id === file.owner_id || user.role === 'Admin') return true
  if (file.purpose === 'avatar') return file.owner_id !== null && canViewStudent(user, file.owner_id)
  if (file.purpose === 'submission') return Boolean(await one('SELECT 1 FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id WHERE s.file_id = $1 AND c.teacher_id = $2', [file.id, user.id]))
  return Boolean(await one(`SELECT 1 FROM (
      SELECT course_id FROM lessons WHERE file_id = $1
      UNION SELECT l.course_id FROM lesson_resources r JOIN lessons l ON l.id = r.lesson_id WHERE r.file_id = $1
      UNION SELECT course_id FROM assignments WHERE attachment_file_id = $1 AND status = 'published') used
    JOIN enrollments e ON e.course_id = used.course_id AND e.student_id = $2 AND e.status IN ('active', 'completed')`, [file.id, user.id]))
}

export function fileRoutes(router: Router) {
  router.add('POST', 'files', 'any', async context => {
    if (Number(context.request.headers.get('content-length') ?? 0) > 11 * MB) throw new ApiError(413, 'That file is too large.')
    await rateLimit(`upload:${context.user.id}`, 120, 3600)
    const form = await context.request.formData().catch(() => { throw new ApiError(400, 'Choose a file to upload.') })
    const file = form.get('file')
    const rule = purposes[String(form.get('purpose'))]
    if (!rule || !rule.roles.includes(context.user.role)) throw new ApiError(403, 'You cannot upload this kind of file.')
    if (!(file instanceof File) || file.size === 0) throw new ApiError(400, 'Choose a file to upload.')
    if (!rule.types[file.type]) throw new ApiError(400, `That file type is not supported. Use ${[...new Set(Object.values(rule.types))].join(', ')}.`)
    if (file.size > rule.max) throw new ApiError(413, `Use a file of ${rule.max / MB} MB or less.`)
    const data = Buffer.from(await file.arrayBuffer())
    if (!looksLike(file.type, data)) throw new ApiError(400, 'The file contents do not match its type.')
    const name = file.name.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(-120) || `file.${rule.types[file.type]}`
    return { file: await one('INSERT INTO files (owner_id, purpose, name, mime, size, data) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, mime, size', [context.user.id, String(form.get('purpose')), name, file.type, file.size, data]) }
  })

  router.add('GET', 'files/:id', 'public', async context => {
    if (!isUuid(context.params.id)) throw notFound('File')
    const file = await one<StoredFile>('SELECT f.id, f.owner_id, u.role AS owner_role, f.purpose FROM files f LEFT JOIN users u ON u.id = f.owner_id WHERE f.id = $1', [context.params.id])
    if (!file || !await mayRead(context.optionalUser, file)) throw notFound('File')
    const content = await one<{ name: string; mime: string; data: Buffer }>('SELECT name, mime, data FROM files WHERE id = $1', [file.id])
    const inline = content!.mime in images || content!.mime === 'application/pdf'
    return new Response(new Uint8Array(content!.data), { headers: {
      'content-type': content!.mime,
      'content-disposition': `${inline && context.search.get('download') !== '1' ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(content!.name)}`,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
      'cache-control': ['thumbnail', 'branding'].includes(file.purpose) ? 'public, max-age=86400' : 'private, max-age=300',
    } })
  })
}
