import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { buildCourse, Client, closeDatabase, linkChild, makeAdmin, password, publishCourse, register, sql, uniqueEmail } from '../helpers.mjs'

let admin, teacher
before(async () => { [admin, teacher] = await Promise.all([makeAdmin(), register('Teacher', 'Tom Teacher')]) })
after(closeDatabase)
const username = () => `child.${Math.random().toString(36).slice(2, 10)}`
const account = (name, extra = {}) => ({ name: 'Little Learner', username: name, password, confirmPassword: password, educationLevel: 'Primary school', guardian: true, ...extra })

test('a parent creates an account for a child without email, enrolls them and resets the password', async () => {
  const [parent, stranger, course, paid] = await Promise.all([register('Parent'), register('Parent'), publishCourse(teacher, admin), publishCourse(teacher, admin, { settings: { priceCents: 49900 } })])
  const name = username()
  await parent.post('parent/children/accounts', account(name, { guardian: false }), 400)
  await parent.post('parent/children/accounts', account('has space'), 400)
  await parent.post('parent/children/accounts', account('someone@example.test'), 400)
  const { child } = await parent.post('parent/children/accounts', account(name.toUpperCase()))
  assert.equal(child.username, name)
  await stranger.post('parent/children/accounts', account(name), 409)
  const [listed] = (await parent.get('parent/children')).children
  assert.deepEqual([listed.id, listed.managed, listed.username], [child.id, true, name])

  const kid = new Client()
  const { user } = await kid.post('auth/login', { email: name, password })
  assert.deepEqual([user.role, user.onboarded, user.email], ['Student', true, null])
  await kid.get('student/dashboard')

  await stranger.post(`parent/children/${child.id}/enrollments`, { courseId: course.id }, 404)
  assert.deepEqual((await parent.get(`courses/${course.id}`)).children.map(item => item.status), [null])
  assert.equal((await parent.post(`parent/children/${child.id}/enrollments`, { courseId: course.id })).enrollment.status, 'active')
  await parent.post(`parent/children/${child.id}/enrollments`, { courseId: course.id }, 409)
  assert.equal((await parent.get(`courses/${course.id}`)).children[0].status, 'active')
  await kid.get(`student/lessons/${course.lessons[0]}`)
  assert.equal((await parent.post(`parent/children/${child.id}/enrollments`, { courseId: paid.id })).enrollment.status, 'pending')
  await kid.get(`student/lessons/${paid.lessons[0]}`, 403)
  assert.ok((await admin.get(`admin/enrollments?q=${name}`)).items.length === 2)
  assert.ok((await teacher.get(`teacher/students?q=${name}`)).items.length === 1)

  // The account stays with the parent who looks after it.
  const family = await kid.get('student/parents')
  assert.equal(family.managed, true)
  await kid.post(`student/parents/${family.links[0].id}`, { decision: 'remove' }, 403)
  await kid.post('student/parents', { email: uniqueEmail('other') }, 403)
  await parent.del(`parent/links/${listed.linkId}`, 409)

  await stranger.put(`parent/children/${child.id}/password`, { password: 'Another123', confirmPassword: 'Another123' }, 404)
  await parent.put(`parent/children/${child.id}/password`, { password: 'Another123', confirmPassword: 'Another123' })
  await kid.get('student/dashboard', 401)
  await new Client().post('auth/login', { email: name, password }, 401)
  await new Client().post('auth/login', { email: name, password: 'Another123' })
  assert.equal((await admin.get(`admin/users/${child.id}`)).user.username, name)
})

test('a parent cannot set the password of a child who manages their own account', async () => {
  const [parent, student] = await Promise.all([register('Parent'), register('Student')])
  await linkChild(parent, student)
  await parent.put(`parent/children/${student.id}/password`, { password: 'Another123', confirmPassword: 'Another123' }, 403)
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
