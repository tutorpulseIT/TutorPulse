import { one, rows, run } from './db'
import { ApiError, notFound, type SessionUser } from './http'
import type { PublicSettings } from '../lib/types'

export type Settings = PublicSettings & { moderation: boolean; notifyAdmins: boolean; notifyParents: boolean }
export const defaultSettings: Settings = {
  name: 'TutorPulse',
  description: 'A modern learning platform connecting students, educators and parents through engaging courses, personalized learning and meaningful academic progress.',
  supportEmail: '',
  logoFileId: null,
  registration: { Student: true, Teacher: true, Parent: true },
  moderation: true,
  notifyAdmins: true,
  notifyParents: true,
}
export async function getSettings(): Promise<Settings> {
  const saved = await rows<{ key: string; value: unknown }>('SELECT key, value FROM platform_settings')
  return { ...defaultSettings, ...Object.fromEntries(saved.map(row => [row.key, row.value])) }
}

export type Notice = { type: 'assignment' | 'quiz' | 'grade' | 'course' | 'announcement' | 'message' | 'enrollment' | 'submission' | 'link' | 'achievement' | 'system'; title: string; body: string; link: string; dedupe?: string }
export async function notify(userIds: string[], notice: Notice) {
  if (!userIds.length) return
  await run(`INSERT INTO notifications (user_id, type, title, body, link, dedupe_key)
    SELECT id, $2, $3, $4, $5, $6 FROM users WHERE id = ANY($1::uuid[]) AND is_active AND COALESCE((notification_prefs ->> $2)::boolean, true)
    ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`, [userIds, notice.type, notice.title.slice(0, 200), notice.body.slice(0, 500), notice.link, notice.dedupe ?? null])
}
export const parentIds = async (studentIds: string[]) => (await rows<{ id: string }>("SELECT DISTINCT parent_id AS id FROM parent_child_links WHERE student_id = ANY($1::uuid[]) AND status = 'approved'", [studentIds])).map(row => row.id)
export async function notifyParents(studentId: string, notice: Notice) {
  if ((await getSettings()).notifyParents) await notify(await parentIds([studentId]), notice)
}
export const courseStudentIds = async (courseId: string) => (await rows<{ id: string }>("SELECT student_id AS id FROM enrollments WHERE course_id = $1 AND status IN ('active', 'completed')", [courseId])).map(row => row.id)
export const adminIds = async () => (await rows<{ id: string }>("SELECT id FROM users WHERE role = 'Admin' AND is_active")).map(row => row.id)

export async function audit(actor: SessionUser, action: string, target: { type: string; id?: string; label?: string }, detail: Record<string, unknown> = {}) {
  await run('INSERT INTO audit_logs (actor_id, actor_name, action, target_type, target_id, target_label, detail) VALUES ($1, $2, $3, $4, $5, $6, $7)', [actor.id, actor.name, action, target.type, target.id ?? null, target.label ?? '', JSON.stringify(detail)])
}

export type OwnedCourse = { id: string; teacher_id: string | null; title: string; status: string }
export async function ownedCourse(user: SessionUser, courseId: string) {
  const course = await one<OwnedCourse>('SELECT id, teacher_id, title, status FROM courses WHERE id = $1 AND teacher_id = $2', [courseId, user.id])
  if (!course) throw notFound('Course')
  return course
}
export async function activeEnrollment(studentId: string, courseId: string) {
  const enrollment = await one<{ id: string; status: string }>("SELECT id, status FROM enrollments WHERE student_id = $1 AND course_id = $2 AND status IN ('active', 'completed')", [studentId, courseId])
  if (!enrollment) throw new ApiError(403, 'Enroll in this course to open it.')
  return enrollment
}
export async function assertLinkedChild(parentId: string, studentId: string) {
  if (!await one("SELECT 1 FROM parent_child_links WHERE parent_id = $1 AND student_id = $2 AND status = 'approved'", [parentId, studentId])) throw notFound('Child')
}
export async function canViewStudent(user: SessionUser, studentId: string) {
  if (user.id === studentId || user.role === 'Admin') return true
  if (user.role === 'Parent') return Boolean(await one("SELECT 1 FROM parent_child_links WHERE parent_id = $1 AND student_id = $2 AND status = 'approved'", [user.id, studentId]))
  if (user.role === 'Teacher') return Boolean(await one('SELECT 1 FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE c.teacher_id = $1 AND e.student_id = $2', [user.id, studentId]))
  return false
}

// A file may only be attached by the person who uploaded it, and only for the purpose it was uploaded for.
export async function assertOwnFile(user: SessionUser, fileId: string | null | undefined, purpose: string) {
  if (!fileId) return
  if (!await one('SELECT 1 FROM files WHERE id = $1 AND owner_id = $2 AND purpose = $3', [fileId, user.id, purpose])) throw new ApiError(400, 'That upload is no longer available. Upload the file again.')
}
