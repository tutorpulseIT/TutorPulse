import { z } from 'zod'
import { one, rows, run, transaction } from '../db'
import { ApiError, field, notFound, paged, type Router } from '../http'
import { checkPassword, clearRateLimit, dropSession, endOtherSessions, endSession, hashPassword, hashToken, randomToken, rateLimit, startSession } from '../auth'
import { emailConfigured, sendEmail } from '../email'
import { adminIds, assertOwnFile, getSettings, notify } from '../services'
import { ensureReminders } from '../academic'
import type { CurrentUser, Role } from '../../lib/types'

const loadCurrentUser = (id: string, openedByName: string | null = null) => one<CurrentUser>(`SELECT $2::text AS "openedByName", (SELECT class_group FROM student_profiles WHERE user_id = users.id) AS "classGroup", id, name, email, username, role, phone, avatar_file_id AS "avatarFileId", onboarding_step AS "onboardingStep",
  (onboarding_completed_at IS NOT NULL OR role = 'Admin') AS onboarded, notification_prefs AS "notificationPrefs",
  (SELECT count(*)::int FROM notifications WHERE user_id = users.id AND read_at IS NULL) AS "unreadNotifications",
  CASE role WHEN 'Student' THEN (SELECT count(*)::int FROM parent_child_links WHERE status = 'pending' AND requested_by = 'parent' AND student_email = lower(users.email))
    WHEN 'Parent' THEN (SELECT count(*)::int FROM parent_child_links WHERE status = 'pending' AND requested_by = 'student' AND parent_email = lower(users.email))
    WHEN 'Teacher' THEN (SELECT count(*)::int FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = users.id AND s.status = 'submitted')
    ELSE (SELECT count(*)::int FROM courses WHERE status = 'pending') END AS waiting,
  CASE WHEN role = 'Admin' THEN (SELECT count(*)::int FROM certificates WHERE status = 'pending') ELSE 0 END AS "certificatesWaiting" FROM users WHERE id = $1`, [id, openedByName])

export const notificationTypes: Record<Role, string[]> = {
  Student: ['assignment', 'quiz', 'grade', 'course', 'announcement', 'achievement', 'link'],
  Teacher: ['enrollment', 'submission', 'quiz', 'course', 'message', 'announcement'],
  Parent: ['assignment', 'grade', 'course', 'announcement', 'message', 'link'],
  Admin: ['course', 'system', 'enrollment', 'announcement'],
}

export function accountRoutes(router: Router) {
  router.add('POST', 'auth/register', 'public', async context => {
    const input = await context.body(z.object({
      name: field.name, email: field.email, password: field.password, confirmPassword: z.string(),
      role: z.enum(['Student', 'Teacher', 'Parent'], { error: 'Choose Student, Teacher or Parent.' }),
      acceptTerms: z.literal(true, { error: 'Accept the terms to create an account.' }),
    }).refine(value => value.password === value.confirmPassword, { path: ['confirmPassword'], message: 'The passwords do not match.' }))
    await rateLimit(`register:${context.ip}`, 20, 3600)
    if (!(await getSettings()).registration[input.role]) throw new ApiError(403, `${input.role} registration is currently closed.`)
    const hash = await hashPassword(input.password)
    const id = await transaction(async () => {
      const user = await one<{ id: string }>('INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING RETURNING id', [input.name, input.email, hash, input.role])
      if (!user) throw new ApiError(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' })
      if (input.role === 'Student') await run('INSERT INTO student_profiles (user_id) VALUES ($1)', [user.id])
      if (input.role === 'Teacher') await run('INSERT INTO teacher_profiles (user_id) VALUES ($1)', [user.id])
      return user.id
    })
    await startSession(context, id, false)
    return { user: await loadCurrentUser(id) }
  })

  router.add('POST', 'auth/login', 'public', async context => {
    const input = await context.body(z.object({ email: field.email, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200), remember: z.boolean().default(false) }))
    await rateLimit(`login-ip:${context.ip}`, 60, 900)
    await rateLimit(`login:${input.email}`, 8, 900)
    const user = await one<{ id: string; password_hash: string; is_active: boolean }>('SELECT id, password_hash, is_active FROM users WHERE lower(email) = $1', [input.email])
    if (!await checkPassword(input.password, user?.password_hash) || !user) throw new ApiError(401, 'Your email or password is incorrect.')
    if (!user.is_active) throw new ApiError(403, 'This account has been deactivated. Contact support for help.')
    await clearRateLimit(`login:${input.email}`)
    await startSession(context, user.id, input.remember)
    return { user: await loadCurrentUser(user.id) }
  })

  router.add('POST', 'auth/logout', 'public', async context => { await endSession(context); return { ok: true } })
  router.add('GET', 'auth/me', 'public', async context => ({ user: context.optionalUser ? await loadCurrentUser(context.optionalUser.id, context.optionalUser.openedByName) : null }))

  // Leaving a child's profile needs the parent's password, so a child cannot walk into the parent account.
  router.add('POST', 'auth/return', 'any', async context => {
    const { password } = await context.body(z.object({ password: z.string().min(1, 'Enter your password.').max(200) }))
    const parentId = context.user.openedBy
    if (!parentId) throw new ApiError(409, 'You are already using your own account.')
    await rateLimit(`return:${parentId}`, 8, 900)
    const parent = await one<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [parentId])
    if (!await checkPassword(password, parent?.password_hash)) throw new ApiError(400, 'That password is incorrect.', { password: 'That password is incorrect.' })
    await clearRateLimit(`return:${parentId}`)
    await dropSession(context)
    await startSession(context, parentId, false)
    return { user: await loadCurrentUser(parentId) }
  })

  router.add('POST', 'auth/forgot-password', 'public', async context => {
    const { email } = await context.body(z.object({ email: field.email }))
    await rateLimit(`forgot-ip:${context.ip}`, 20, 3600)
    await rateLimit(`forgot:${email}`, 5, 3600)
    // Reported before any lookup, so the answer is the same whether or not the account exists.
    if (!emailConfigured()) throw new ApiError(503, 'Password reset email is not available right now. Please use the contact page and we will help you.')
    const user = await one<{ id: string; name: string }>('SELECT id, name FROM users WHERE lower(email) = $1 AND is_active', [email])
    if (user) {
      const token = randomToken()
      await run('DELETE FROM password_reset_tokens WHERE user_id = $1', [user.id])
      await run("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [await hashToken(token), user.id])
      await sendEmail(email, 'Reset your TutorPulse password', `Hello ${user.name},\n\nUse this link to choose a new password. It works once and expires in one hour.\n\n${process.env.APP_URL!.replace(/\/$/, '')}/reset-password?token=${token}\n\nIf you did not ask for this, you can ignore this email.`)
        .catch(error => console.error('password reset email failed', (error as Error).message))
    }
    return { message: 'If an account uses that email address, a reset link is on its way.' }
  })

  router.add('POST', 'auth/reset-password', 'public', async context => {
    const input = await context.body(z.object({ token: z.string().regex(/^[0-9a-f]{64}$/, 'This reset link is invalid or has expired.'), password: field.password, confirmPassword: z.string() })
      .refine(value => value.password === value.confirmPassword, { path: ['confirmPassword'], message: 'The passwords do not match.' }))
    await rateLimit(`reset:${context.ip}`, 20, 3600)
    const hash = await hashPassword(input.password)
    await transaction(async () => {
      const token = await one<{ user_id: string }>('UPDATE password_reset_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id', [await hashToken(input.token)])
      if (!token) throw new ApiError(400, 'This reset link is invalid or has expired.')
      await run('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [token.user_id, hash])
      await run('DELETE FROM sessions WHERE user_id = $1 OR opened_by = $1', [token.user_id])
    })
    return { ok: true }
  })

  router.add('PUT', 'account/password', 'any', async context => {
    const input = await context.body(z.object({ currentPassword: z.string().min(1, 'Enter your current password.').max(200), password: field.password, confirmPassword: z.string() })
      .refine(value => value.password === value.confirmPassword, { path: ['confirmPassword'], message: 'The passwords do not match.' }))
    await rateLimit(`password:${context.user.id}`, 10, 900)
    const user = await one<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [context.user.id])
    if (!await checkPassword(input.currentPassword, user?.password_hash)) throw new ApiError(400, 'Your current password is incorrect.', { currentPassword: 'Your current password is incorrect.' })
    await run('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [context.user.id, await hashPassword(input.password)])
    await endOtherSessions(context, context.user.id)
    return { ok: true }
  })

  router.add('GET', 'account/profile', 'any', async context => {
    const { id, role } = context.user
    const profile = role === 'Student'
      ? await one(`SELECT education_level AS "educationLevel", interests, preferred_subjects AS "preferredSubjects", learning_goals AS "learningGoals", weekly_goal_minutes AS "weeklyGoalMinutes" FROM student_profiles WHERE user_id = $1`, [id])
      : role === 'Teacher' ? await one(`SELECT biography, subjects, expertise, experience_years AS "experienceYears", qualifications, accepts_messages AS "acceptsMessages" FROM teacher_profiles WHERE user_id = $1`, [id]) : null
    return { user: await loadCurrentUser(id, context.user.openedByName), profile, notificationTypes: notificationTypes[role] }
  })

  router.add('PUT', 'account/profile', 'any', async context => {
    const { id, role } = context.user
    const input = await context.body(z.object({
      name: field.name, phone: z.string().trim().regex(/^[+()\d\s-]{0,25}$/, 'Enter a valid phone number.').default(''), avatarFileId: field.id.nullable().default(null),
      student: z.object({ educationLevel: field.optionalText('Education level', 80), interests: field.tags, preferredSubjects: field.tags, learningGoals: field.optionalText('Learning goals', 1000), weeklyGoalMinutes: z.number().int().min(0).max(6000).default(120) }).optional(),
      teacher: z.object({ biography: field.optionalText('Biography', 3000), subjects: field.tags, expertise: field.optionalText('Expertise', 500), experienceYears: z.number().int('Enter whole years.').min(0, 'Enter 0 or more years.').max(80, 'Enter 80 or fewer years.').nullable().default(null), qualifications: field.optionalText('Qualifications', 1000), acceptsMessages: z.boolean().default(true) }).optional(),
      onboardingStep: z.number().int().min(0).max(10).optional(), completeOnboarding: z.boolean().default(false),
    }))
    const current = await one<{ avatar_file_id: string | null }>('SELECT avatar_file_id FROM users WHERE id = $1', [id])
    if (input.avatarFileId !== current?.avatar_file_id) await assertOwnFile(context.user, input.avatarFileId, 'avatar')
    if (input.completeOnboarding && role === 'Student' && !input.student?.educationLevel) throw new ApiError(400, 'Choose your education level.', { 'student.educationLevel': 'Choose your education level.' })
    if (input.completeOnboarding && role === 'Teacher' && (!input.teacher?.biography || !input.teacher.subjects.length)) throw new ApiError(400, 'Add a short biography and at least one subject.')
    await transaction(async () => {
      await run(`UPDATE users SET name = $2, phone = $3, avatar_file_id = $4, onboarding_step = COALESCE($5, onboarding_step),
        onboarding_completed_at = CASE WHEN $6 THEN COALESCE(onboarding_completed_at, now()) ELSE onboarding_completed_at END, updated_at = now() WHERE id = $1`,
      [id, input.name, input.phone || null, input.avatarFileId, input.onboardingStep ?? null, input.completeOnboarding])
      if (current?.avatar_file_id && current.avatar_file_id !== input.avatarFileId) await run('DELETE FROM files WHERE id = $1 AND owner_id = $2', [current.avatar_file_id, id])
      if (role === 'Student' && input.student) {
        const profile = input.student
        await run(`INSERT INTO student_profiles (user_id, education_level, interests, preferred_subjects, learning_goals, weekly_goal_minutes) VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (user_id) DO UPDATE SET education_level = $2, interests = $3, preferred_subjects = $4, learning_goals = $5, weekly_goal_minutes = $6, updated_at = now()`,
        [id, profile.educationLevel || null, profile.interests, profile.preferredSubjects, profile.learningGoals || null, profile.weeklyGoalMinutes])
      }
      if (role === 'Teacher' && input.teacher) {
        const profile = input.teacher
        await run(`INSERT INTO teacher_profiles (user_id, biography, subjects, expertise, experience_years, qualifications, accepts_messages) VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (user_id) DO UPDATE SET biography = $2, subjects = $3, expertise = $4, experience_years = $5, qualifications = $6, accepts_messages = $7, updated_at = now()`,
        [id, profile.biography || null, profile.subjects, profile.expertise || null, profile.experienceYears, profile.qualifications || null, profile.acceptsMessages])
      }
    })
    return { user: await loadCurrentUser(id, context.user.openedByName) }
  })

  router.add('PUT', 'account/notifications', 'any', async context => {
    const { prefs } = await context.body(z.object({ prefs: z.record(z.string(), z.boolean()) }))
    const allowed = Object.fromEntries(Object.entries(prefs).filter(([key]) => notificationTypes[context.user.role].includes(key)))
    await run('UPDATE users SET notification_prefs = $2, updated_at = now() WHERE id = $1', [context.user.id, JSON.stringify(allowed)])
    return { user: await loadCurrentUser(context.user.id, context.user.openedByName) }
  })

  router.add('GET', 'notifications', 'any', async context => {
    await ensureReminders(context.user)
    const page = context.page(15)
    const unread = context.search.get('unread') === 'true'
    return paged(await rows<{ total: number }>(`SELECT id, type, title, body, link, read_at AS "readAt", created_at AS "createdAt", count(*) OVER ()::int AS total
      FROM notifications WHERE user_id = $1 AND (NOT $2 OR read_at IS NULL) ORDER BY created_at DESC, id LIMIT $3 OFFSET $4`, [context.user.id, unread, page.size, page.offset]), page)
  })
  router.add('POST', 'notifications/read-all', 'any', async context => ({ updated: await run('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [context.user.id]) }))
  router.add('POST', 'notifications/:id/read', 'any', async context => {
    if (!await run('UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND user_id = $2', [context.params.id, context.user.id])) throw notFound('Notification')
    return { ok: true }
  })

  router.add('POST', 'contact', 'public', async context => {
    const input = await context.body(z.object({ name: field.name, email: field.email, subject: field.text('Subject', 150, 3), message: field.text('Message', 4000, 10) }))
    await rateLimit(`contact:${context.ip}`, 10, 3600)
    await run('INSERT INTO contact_requests (name, email, subject, message) VALUES ($1, $2, $3, $4)', [input.name, input.email, input.subject, input.message])
    await notify(await adminIds(), { type: 'system', title: 'New support request', body: input.subject, link: '/admin/support' })
    return { ok: true }
  })
}
