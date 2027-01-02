import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { approveCertificates, buildCourse, Client, closeDatabase, linkChild, makeAdmin, password, publishCourse, register, sql, uniqueEmail } from '../helpers.mjs'

let admin, teacher
before(async () => { [admin, teacher] = await Promise.all([makeAdmin(), register('Teacher', 'Tom Teacher')]) })
after(closeDatabase)
const profile = (name, extra = {}) => ({ name, classGroup: 'Class 2', guardian: true, ...extra })

test('a parent adds children without email, opens each profile and returns with their own password', async () => {
  const [parent, stranger, course] = await Promise.all([register('Parent'), register('Parent'), publishCourse(teacher, admin, { settings: { studentGroup: 'Class 2' } })])
  await parent.post('parent/children/profiles', profile('No Guardian', { guardian: false }), 400)
  await parent.post('parent/children/profiles', profile('No Class', { classGroup: 'Class 13' }), 400)
  const { child } = await parent.post('parent/children/profiles', profile('Little One'))
  const { child: second } = await parent.post('parent/children/profiles', profile('Little Two', { classGroup: 'Nursery' }))
  const listed = (await parent.get('parent/children')).children
  assert.deepEqual(listed.map(item => [item.name, item.classGroup, item.managed]), [['Little One', 'Class 2', true], ['Little Two', 'Nursery', true]])

  await stranger.post(`parent/children/${child.id}/session`, {}, 404)
  await stranger.put(`parent/children/${child.id}/class`, { classGroup: 'Class 3' }, 404)
  await parent.put(`parent/children/${second.id}/class`, { classGroup: 'LKG' })

  const device = Object.assign(new Client(), { cookie: parent.cookie })
  await device.post(`parent/children/${child.id}/session`)
  const { user } = await device.get('auth/me')
  assert.deepEqual([user.id, user.classGroup, user.email, user.openedByName], [child.id, 'Class 2', null, parent.name])
  await device.get('parent/children', 403)
  // The parent's old session ended when the child's began.
  await parent.get('parent/children', 401)
  assert.ok((await device.get('student/class-courses')).courses.some(item => item.id === course.id))
  await device.post('student/enrollments', { courseId: course.id })
  for (const id of course.lessons) await device.put(`student/lessons/${id}/complete`, { completed: true })
  await approveCertificates(admin, child.id)
  const [certificate] = (await device.get('student/certificates')).certificates
  assert.equal(certificate.studentName, 'Little One')
  assert.ok((await teacher.get('teacher/students?q=Little%20One')).items.length)

  await device.post('auth/return', { password: 'Wrong12345' }, 400)
  const back = await device.post('auth/return', { password })
  assert.equal(back.user.role, 'Parent')
  await device.post('auth/return', { password }, 409)
  assert.equal((await device.get('parent/children')).children.length, 2)

  // A profile opened by a parent closes when the parent's access ends.
  await device.post(`parent/children/${child.id}/session`)
  await sql('UPDATE users SET is_active = false WHERE id = $1', [parent.id])
  await device.get('student/dashboard', 401)
  await new Client().post('auth/login', { email: 'not-an-email', password }, 400)
})

test('a parent cannot open the account of a child who signs in themselves', async () => {
  const [parent, student] = await Promise.all([register('Parent'), register('Student')])
  await linkChild(parent, student)
  await parent.post(`parent/children/${student.id}/session`, {}, 403)
  await student.get('student/dashboard')
})

test('either side can ask to connect and only the other side can approve or deny', async () => {
  const [parent, stranger, student] = await Promise.all([register('Parent'), register('Parent'), register('Student', 'Asking Student')])
  const known = await student.post('student/parents', { email: parent.email })
  assert.equal(known.message, (await student.post('student/parents', { email: uniqueEmail('nobody') })).message, 'the reply must not reveal which emails have accounts')
  await student.post('student/parents', { email: parent.email }, 409)
  await student.post('student/parents', { email: student.email }, 400)
  await parent.post('parent/children', { email: student.email }, 409)
  const request = (await student.get('student/parents')).requests.find(item => item.email === parent.email)
  await student.post(`student/parents/${request.id}`, { decision: 'approve' }, 404)
  await stranger.post(`parent/requests/${request.id}`, { decision: 'approve' }, 404)
  assert.equal((await parent.get('auth/me')).user.waiting, 1)
  assert.equal((await parent.get('parent/children')).incoming[0].name, 'Asking Student')
  await parent.get(`parent/children/${student.id}/overview`, 404)

  await parent.post(`parent/requests/${request.id}`, { decision: 'reject' })
  await parent.post(`parent/requests/${request.id}`, { decision: 'approve' }, 404)
  await parent.get(`parent/children/${student.id}/overview`, 404)
  await student.post('student/parents', { email: parent.email })
  await parent.post(`parent/requests/${(await parent.get('parent/children')).incoming[0].id}`, { decision: 'approve' })
  await parent.get(`parent/children/${student.id}/overview`)
  assert.equal((await parent.get('auth/me')).user.waiting, 0)
  await student.post('student/parents', { email: parent.email }, 409)

  // The parent asks and the student sees it, denies it, and later approves it.
  const other = await register('Student', 'Asked Student')
  const ask = async () => { await parent.post('parent/children', { email: other.email }); assert.equal((await other.get('auth/me')).user.waiting, 1); return (await other.get('student/parents')).links[0].id }
  const first = await ask()
  await parent.post(`parent/requests/${first}`, { decision: 'approve' }, 404)
  await other.post('student/parents', { email: parent.email }, 409)
  await other.post(`student/parents/${first}`, { decision: 'reject' })
  await parent.get(`parent/children/${other.id}/overview`, 404)
  await other.post(`student/parents/${await ask()}`, { decision: 'approve' })
  await parent.get(`parent/children/${other.id}/overview`)
})

test('a course says what is missing, then reaches the administrator', async () => {
  const { course } = await teacher.post('teacher/courses', { title: 'Only a title' })
  const before = await teacher.get(`teacher/courses/${course.id}`)
  assert.deepEqual(before.issues.map(item => item.step), ['details', 'details', 'curriculum'])
  assert.equal(before.tips.length, 3)
  await teacher.post(`teacher/courses/${course.id}/status`, { action: 'publish' }, 400)
  const built = await buildCourse(teacher, { settings: { difficulty: null, durationMinutes: null, objectives: [] } })
  assert.equal((await teacher.post(`teacher/courses/${built.id}/status`, { action: 'publish' })).status, 'pending')
  await new Client().get(`courses/${built.id}`, 404)
  assert.ok((await admin.get('auth/me')).user.waiting >= 1)
  assert.ok((await admin.get('admin/courses?status=pending&pageSize=100')).items.some(item => item.id === built.id))
  await admin.post(`admin/courses/${built.id}/review`, { decision: 'reject', note: '' }, 400)
  await admin.post(`admin/courses/${built.id}/review`, { decision: 'reject', note: 'Please add more detail.' })
  assert.equal((await teacher.get(`teacher/courses/${built.id}`)).course.reviewNote, 'Please add more detail.')
  assert.equal((await teacher.post(`teacher/courses/${built.id}/status`, { action: 'publish' })).status, 'pending')
  await admin.post(`admin/courses/${built.id}/review`, { decision: 'approve', note: '' })
  await new Client().get(`courses/${built.id}`)
  const [row] = await sql('SELECT status FROM courses WHERE id = $1', [built.id])
  assert.equal(row.status, 'approved')
})
