import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { assignmentBody, buildCourse, Client, closeDatabase, linkChild, makeAdmin, password, publishCourse, register, sql, uniqueEmail } from '../helpers.mjs'

let admin, teacher
before(async () => { [admin, teacher] = await Promise.all([makeAdmin(), register('Teacher', 'Tom Teacher')]) })
after(closeDatabase)

test('parents see a child only after approval, and lose access when it is removed', async () => {
  const [parent, stranger, first, second] = await Promise.all([register('Parent'), register('Parent'), register('Student', 'First Child'), register('Student', 'Second Child')])
  const course = await publishCourse(teacher, admin)
  await first.post('student/enrollments', { courseId: course.id })
  const known = await parent.post('parent/children', { email: first.email })
  const unknown = await parent.post('parent/children', { email: uniqueEmail('nobody') })
  assert.equal(known.message, unknown.message, 'the reply must not reveal which emails have accounts')
  await parent.post('parent/children', { email: first.email }, 409)
  const pending = await parent.get('parent/children')
  assert.equal(pending.children.length, 0); assert.equal(JSON.stringify(pending).includes('First Child'), false)
  await parent.get(`parent/children/${first.id}/overview`, 404)
  const [request] = (await first.get('student/parents')).links
  await second.post(`student/parents/${request.id}`, { decision: 'approve' }, 404)
  await first.post(`student/parents/${request.id}`, { decision: 'approve' })
  await linkChild(parent, second)
  assert.equal((await parent.get('parent/children')).children.length, 2)
  for (const view of ['overview', 'progress', 'assignments', 'performance', 'announcements', 'teachers']) { await parent.get(`parent/children/${first.id}/${view}`); await stranger.get(`parent/children/${first.id}/${view}`, 404) }
  await parent.put(`student/lessons/${course.lessons[0]}/complete`, { completed: true }, 403)

  await stranger.post('parent/conversations', { studentId: first.id, courseId: course.id, body: 'Hello' }, 404)
  await parent.post('parent/conversations', { studentId: second.id, courseId: course.id, body: 'Hello' }, 404)
  const { conversation } = await parent.post('parent/conversations', { studentId: first.id, courseId: course.id, body: 'How is it going?' })
  assert.equal((await teacher.get('conversations')).conversations[0].unread, 1)
  await teacher.get(`conversations/${conversation.id}`)
  await teacher.post(`conversations/${conversation.id}/messages`, { body: 'Very well.' })
  assert.equal((await parent.get(`conversations/${conversation.id}`)).messages.length, 2)
  await stranger.get(`conversations/${conversation.id}`, 404)
  await stranger.post(`conversations/${conversation.id}/messages`, { body: 'Hi' }, 404)

  await teacher.post('teacher/assignments', assignmentBody(course.id, { dueAt: new Date(Date.now() + 86_400_000).toISOString() }))
  await parent.get('notifications')
  assert.equal((await parent.get('notifications')).items.filter(item => item.title.startsWith('Due soon')).length, 1)

  const link = (await first.get('student/parents')).links[0]
  await first.post(`student/parents/${link.id}`, { decision: 'remove' })
  await parent.get(`parent/children/${first.id}/overview`, 404)
  await parent.get(`conversations/${conversation.id}`, 404)
  await teacher.post(`conversations/${conversation.id}/messages`, { body: 'Hello?' }, 404)
})

test('paid courses wait for an administrator to confirm payment', async () => {
  const student = await register('Student')
  const course = await publishCourse(teacher, admin, { settings: { priceCents: 49900 } })
  const { enrollment } = await student.post('student/enrollments', { courseId: course.id })
  assert.equal(enrollment.status, 'pending')
  await student.get(`student/lessons/${course.lessons[0]}`, 403)
  await admin.put(`admin/enrollments/${enrollment.id}`, { action: 'confirm' })
  await student.get(`student/lessons/${course.lessons[0]}`)
  await admin.put(`admin/enrollments/${enrollment.id}`, { action: 'cancel' })
  await student.get(`student/lessons/${course.lessons[0]}`, 403)
  await admin.put(`admin/enrollments/${enrollment.id}`, { action: 'reinstate' })
  await student.get(`student/lessons/${course.lessons[0]}`)
})

test('account controls take effect immediately and are audited', async () => {
  const user = await register('Student', 'Audited Person')
  await admin.put(`admin/users/${admin.id}/status`, { active: false }, 409)
  await admin.put(`admin/users/${admin.id}/role`, { role: 'Student' }, 409)
  await admin.put(`admin/users/${user.id}/status`, { active: false })
  await user.get('student/dashboard', 401)
  await new Client().post('auth/login', { email: user.email, password }, 403)
  await admin.put(`admin/users/${user.id}/status`, { active: true })
  await admin.put(`admin/users/${user.id}/role`, { role: 'Teacher' })
  const session = new Client()
  assert.equal((await session.post('auth/login', { email: user.email, password })).user.role, 'Teacher')
  await session.get('teacher/dashboard')
  await buildCourse(session)
  await admin.put(`admin/users/${user.id}/role`, { role: 'Student' }, 409)
  const logs = (await admin.get('admin/audit-logs?q=Audited')).items
  assert.deepEqual(logs.map(item => item.action), ['user.role_changed', 'user.activated', 'user.deactivated'])
  await assert.rejects(sql('DELETE FROM audit_logs'), /append-only/)
  await assert.rejects(sql("UPDATE audit_logs SET action = 'x'"), /append-only/)
  const detail = JSON.stringify(await admin.get(`admin/users/${user.id}`)) + JSON.stringify(await admin.get('admin/users'))
  assert.equal(/password|\$2b\$/.test(detail), false)
})

test('an admin can hand out a reset link that works once', async () => {
  const user = await register('Student', 'Forgetful Person')
  await user.post(`admin/users/${user.id}/reset-link`, {}, 403)
  await admin.post(`admin/users/${admin.id}/reset-link`, {}, 409)
  const { path } = await admin.post(`admin/users/${user.id}/reset-link`)
  const body = { token: path.split('token=')[1], password: 'Remembered1', confirmPassword: 'Remembered1' }
  await new Client().post('auth/reset-password', body)
  await user.get('student/dashboard', 401)
  await new Client().post('auth/login', { email: user.email, password: 'Remembered1' })
  await new Client().post('auth/reset-password', body, 400)
})

test('categories, subjects, courses and announcements', async () => {
  const name = `Category ${Date.now()}`
  const { category } = await admin.post('admin/categories', { name, description: '' })
  await admin.post('admin/categories', { name: name.toUpperCase(), description: '' }, 409)
  await admin.post(`admin/categories/${category.id}/subjects`, { name: 'Topic' })
  const course = await buildCourse(teacher, { settings: { categoryId: category.id } })
  await admin.post(`admin/categories/${category.id}/delete`, { moveTo: null }, 409)
  const target = (await admin.get('admin/categories')).categories.find(item => item.id !== category.id)
  await admin.post(`admin/categories/${category.id}/delete`, { moveTo: target.id })
  assert.equal((await admin.get(`admin/courses/${course.id}`)).course.categoryId, target.id)
  await admin.post(`admin/courses/${course.id}/status`, { action: 'archive' })
  await admin.post(`admin/courses/${course.id}/status`, { action: 'restore' })
  await admin.del(`admin/courses/${course.id}`)
  const { announcement } = await admin.post('admin/announcements', { title: 'Maintenance', body: 'Tonight at nine.', audience: 'Teacher' })
  assert.ok((await teacher.get('notifications')).items.some(item => item.title === 'Maintenance'))
  await admin.put(`admin/announcements/${announcement.id}`, { title: 'Maintenance moved', body: 'Tomorrow at nine.', audience: 'Teacher' })
  await admin.del(`admin/announcements/${announcement.id}`)
  await teacher.post('admin/announcements', { title: 'Nope', body: 'Not allowed', audience: 'All' }, 403)
})

test('reports, analytics and exports', async () => {
  await register('Student', '=HYPERLINK("http://evil")')
  for (const report of ['registrations', 'enrollments', 'performance', 'completion', 'teachers', 'activity']) await admin.get(`admin/reports/${report}`)
  await admin.get('admin/reports/constructor', 404)
  await admin.get('admin/reports/activity?from=2026-02-01&to=2026-01-01', 400)
  const csv = await (await admin.raw('GET', 'admin/reports/registrations?format=csv&role=Student')).text()
  assert.match(csv, /"Name","Email or username","Role"/); assert.match(csv, /"'=HYPERLINK/)
  const year = new Date().getFullYear()
  for (const query of ['', `?from=${year - 1}-01-01&to=${year}-12-31`]) { await admin.get(`admin/analytics${query}`); await admin.get(`admin/dashboard${query}`) }
  await admin.get('admin/support'); await admin.get('admin/enrollments?status=pending')
})

test('settings are validated and change platform behaviour', async () => {
  const { settings } = await admin.get('admin/settings')
  await admin.put('admin/settings', { ...settings, name: '' }, 400)
  await admin.put('admin/settings', { ...settings, supportEmail: 'help@example.test', registration: { ...settings.registration, Parent: false } })
  try {
    assert.equal((await new Client().get('settings')).supportEmail, 'help@example.test')
    await new Client().post('auth/register', { name: 'Late Parent', email: uniqueEmail('late'), password, confirmPassword: password, role: 'Parent', acceptTerms: true }, 403)
  } finally { await admin.put('admin/settings', settings) }
})

test('profiles, notification preferences and onboarding rules', async () => {
  const student = await register('Student')
  await student.put('account/profile', { name: 'New Name', completeOnboarding: true, student: { interests: [] } }, 400)
  const { user } = await student.put('account/profile', { name: 'New Name', completeOnboarding: true, student: { educationLevel: 'High school', interests: ['Music'], preferredSubjects: ['Science'], learningGoals: '', weeklyGoalMinutes: 90 } })
  assert.equal(user.onboarded, true)
  assert.equal((await student.get('account/profile')).profile.weeklyGoalMinutes, 90)
  const foreign = await teacher.upload('avatar', 'a.png', 'image/png', Buffer.from('\x89PNG....', 'latin1'))
  await student.put('account/profile', { name: 'New Name', avatarFileId: foreign.id }, 400)
  await student.put('account/notifications', { prefs: { announcement: false, bogus: false } })
  await admin.post('admin/announcements', { title: 'Muted news', body: 'For students only.', audience: 'Student' })
  assert.equal((await student.get('notifications')).items.some(item => item.title === 'Muted news'), false)
  const course = await publishCourse(teacher, admin)
  await student.post('student/enrollments', { courseId: course.id })
  await teacher.post('teacher/assignments', assignmentBody(course.id))
  const { items } = await student.get('notifications?unread=true')
  assert.ok(items.length)
  await teacher.post(`notifications/${items[0].id}/read`, {}, 404)
  await student.post(`notifications/${items[0].id}/read`); await student.post('notifications/read-all')
  assert.equal((await student.get('auth/me')).user.unreadNotifications, 0)
})
