import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { after, test } from 'node:test'
import { Client, approveCertificates, closeDatabase, sql, linkChild, makeAdmin, publishCourse, register } from '../helpers.mjs'

after(closeDatabase)
const name = label => `${label} ${randomBytes(4).toString('hex')}`
const finish = async (student, course) => { for (const id of course.lessons) await student.put(`student/lessons/${id}/complete`, { completed: true }) }

test('a program enrolls every course, awards credits and one certificate for each course and the program', async () => {
  const [teacher, admin, student] = await Promise.all([register('Teacher'), makeAdmin(), register('Student')])
  const { categories } = await teacher.get('categories')
  const music = categories.find(item => item.name === 'Music')
  assert.equal(music.extracurricular, true)
  const maths = await publishCourse(teacher, admin, { lessons: 1, settings: { credits: 10, studentGroup: 'Class 8' } })
  const singing = await publishCourse(teacher, admin, { lessons: 1, settings: { credits: 4, categoryId: music.id } })

  const found = await new Client().get('courses?kind=activity&group=Class%208&pageSize=100')
  assert.ok(found.items.some(item => item.id === singing.id))
  assert.ok(!found.items.some(item => item.id === maths.id))

  await admin.post('admin/programs', { title: name('Empty'), description: '', level: 'school', published: true, courseIds: [] }, 400)
  const input = { title: name('Class 8 Program'), description: '', level: 'school', published: false, courseIds: [maths.id, singing.id] }
  await student.post('admin/programs', input, 403)
  const { id } = await admin.post('admin/programs', input)
  await student.post(`student/programs/${id}/enrollment`, {}, 404)
  await admin.put(`admin/programs/${id}`, { ...input, published: true })
  await student.put('student/class', { classGroup: 'Class 8' })

  assert.deepEqual(await student.post(`student/programs/${id}/enrollment`), { joined: 2, waiting: 0 })
  await finish(student, maths)
  const halfway = (await student.get('student/programs')).programs.find(item => item.id === id)
  assert.deepEqual([halfway.earnedCredits, halfway.totalCredits, halfway.completedAt], [10, 14, null])

  // A later change to the course does not rewrite credits already earned.
  await admin.put(`admin/courses/${maths.id}/credits`, { credits: 30 })
  await finish(student, singing)
  const studentId = student.id
  await approveCertificates(admin, studentId)
  const { certificates } = await student.get('student/certificates')
  assert.deepEqual(certificates.map(item => [item.kind, item.credits]).sort(), [['activity', 4], ['course', 10], ['program', 14]])
  const program = certificates.find(item => item.kind === 'program')
  const { certificate } = await new Client().get(`certificates/${program.code}`)
  assert.deepEqual([certificate.kind, certificate.programLevel, certificate.courseTitle], ['program', 'school', input.title])
  assert.equal((await student.get('student/dashboard')).stats.creditsEarned, 14)

  await student.post(`student/programs/${id}/enrollment`)
  assert.equal((await student.get('student/certificates')).certificates.length, 3)
  await admin.put(`admin/programs/${id}`, { ...input, published: true, courseIds: [maths.id] }, 409)
  await admin.del(`admin/programs/${id}`, 409)
  await admin.del(`admin/courses/${maths.id}`, 409)

  // Courses finished before joining count at once.
  const later = await admin.post('admin/programs', { ...input, title: name('Diploma'), level: 'diploma', published: true })
  await student.post(`student/programs/${later.id}/enrollment`)
  await approveCertificates(admin, studentId)
  assert.equal((await student.get('student/certificates')).certificates.length, 4)
})

test('only the administrator sets credits, from 1 to 60', async () => {
  const [teacher, admin] = await Promise.all([register('Teacher'), makeAdmin()])
  const course = await publishCourse(teacher, admin, { lessons: 1, settings: { credits: 50 } })
  const credits = async () => (await teacher.get(`teacher/courses/${course.id}`)).course.credits
  assert.equal(await credits(), 50)
  // Whatever a teacher sends is ignored.
  await teacher.put(`teacher/courses/${course.id}`, { title: course.title, credits: 7 })
  assert.equal(await credits(), 50)
  await teacher.put(`admin/courses/${course.id}/credits`, { credits: 7 }, 403)
  for (const value of [0, 61]) await admin.put(`admin/courses/${course.id}/credits`, { credits: value }, 400)
  await admin.put(`admin/courses/${course.id}/credits`, { credits: 60 })
  assert.equal(await credits(), 60)
})

test('a student saves their class and is only recommended courses for it', async () => {
  const [teacher, admin, student] = await Promise.all([register('Teacher'), makeAdmin(), register('Student')])
  const nursery = await publishCourse(teacher, admin, { lessons: 1, settings: { studentGroup: 'Nursery' } })
  const senior = await publishCourse(teacher, admin, { lessons: 1, settings: { studentGroup: 'Class 12' } })
  assert.equal((await student.get('student/class')).classGroup, null)
  await student.put('student/class', { classGroup: 'Class 13' }, 400)
  await student.put('student/class', { classGroup: 'Nursery' })
  assert.equal((await student.get('student/class')).classGroup, 'Nursery')
  const { recommended } = await student.get('student/dashboard')
  assert.ok(recommended.every(item => ['All', 'Nursery'].includes(item.studentGroup)), JSON.stringify(recommended.map(item => item.studentGroup)))
  const found = (await student.get('courses?group=Nursery&pageSize=100')).items.map(item => item.id)
  assert.ok(found.includes(nursery.id) && !found.includes(senior.id))
  const { id } = await admin.post('admin/programs', { title: name('Nursery Program'), description: '', level: 'preprimary', studentGroup: 'Nursery', published: true, courseIds: [nursery.id] })
  assert.equal((await student.get('student/programs')).programs.find(item => item.id === id).studentGroup, 'Nursery')
})

test('students can join only what is for their own class, and cannot switch class to get around it', async () => {
  const [teacher, admin, student, parent] = await Promise.all([register('Teacher'), makeAdmin(), register('Student'), register('Parent')])
  const own = await publishCourse(teacher, admin, { lessons: 1, settings: { studentGroup: 'Class 8' } })
  const other = await publishCourse(teacher, admin, { lessons: 1, settings: { studentGroup: 'Class 12' } })
  const open = await publishCourse(teacher, admin, { lessons: 1 })
  const { id } = await admin.post('admin/programs', { title: name('Class 12 Program'), description: '', level: 'intermediate', studentGroup: 'Class 12', published: true, courseIds: [other.id] })
  await student.post('student/enrollments', { courseId: other.id }, 403)
  await student.put('student/class', { classGroup: 'Class 8' })
  const refused = await student.post('student/enrollments', { courseId: other.id }, 403)
  assert.match(JSON.stringify(refused), /not eligible/)
  await student.post(`student/programs/${id}/enrollment`, {}, 403)
  await student.put('student/class', { classGroup: 'Class 12' }, 403)
  await student.put(`admin/users/${student.id}/class`, { classGroup: 'Class 12' }, 403)
  await student.post('student/enrollments', { courseId: own.id })
  await student.post('student/enrollments', { courseId: open.id })

  const { child } = await parent.post('parent/children/profiles', { name: 'Young One', classGroup: 'Class 3', guardian: true })
  await parent.post(`parent/children/${child.id}/enrollments`, { courseId: other.id }, 403)
  await parent.post(`parent/children/${child.id}/enrollments`, { courseId: open.id })

  await admin.put(`admin/users/${student.id}/class`, { classGroup: 'Class 12' })
  await student.post(`student/programs/${id}/enrollment`)
  assert.equal((await student.get('student/courses')).courses.length, 3)
})

test('a teacher writes a report card; the student and parent see it only once published', async () => {
  const [teacher, other, admin, student, parent] = await Promise.all([register('Teacher'), register('Teacher'), makeAdmin(), register('Student'), register('Parent')])
  const course = await publishCourse(teacher, admin, { lessons: 2 })
  await linkChild(parent, student)
  await student.post('student/enrollments', { courseId: course.id })
  await student.put(`student/lessons/${course.lessons[0]}/complete`, { completed: true })
  const path = `teacher/students/${student.id}/report-cards`
  const input = { courseId: course.id, term: 'Term 1', remarks: 'Good start.', improvements: 'Practise more.', ratings: { participation: 'Good' }, publish: false }
  await teacher.put(path, input, 400)
  await teacher.put(path, { ...input, examPercent: 101 }, 400)
  await teacher.put(path, { ...input, examPercent: 82 })
  await other.get(path, 404)
  await other.put(path, { ...input, examPercent: 10 }, 404)
  await student.put(path, { ...input, examPercent: 100 }, 403)
  assert.equal((await student.get('student/report-cards')).cards.length, 0)
  await teacher.put(path, { ...input, examPercent: 82, publish: true })
  const [card] = (await student.get('student/report-cards')).cards
  assert.deepEqual([card.grade, card.overallPercent, card.lessonsDone, card.lessonsTotal], ['A', 82, 1, 2])
  assert.equal((await parent.get(`parent/children/${student.id}/report-cards`)).cards.length, 1)
  assert.equal((await teacher.get(path)).cards.length, 1)
})

test('a teacher tells courses and students apart by class', async () => {
  const [teacher, admin, student] = await Promise.all([register('Teacher'), makeAdmin(), register('Student')])
  const seventh = await publishCourse(teacher, admin, { title: 'English', lessons: 1, settings: { studentGroup: 'Class 7' } })
  await publishCourse(teacher, admin, { title: 'English', lessons: 1, settings: { studentGroup: 'Class 8' } })
  const { course } = await teacher.post('teacher/courses', { title: 'English grammar', studentGroup: 'Class 6' })
  await teacher.post('teacher/courses', { title: 'Wrong class', studentGroup: 'Class 13' }, 400)
  const { courses } = await teacher.get('teacher/courses')
  assert.deepEqual(courses.map(item => item.studentGroup).sort(), ['Class 6', 'Class 7', 'Class 8'])
  assert.equal(courses.find(item => item.id === course.id).studentGroup, 'Class 6')
  await student.put('student/class', { classGroup: 'Class 7' })
  await student.post('student/enrollments', { courseId: seventh.id })
  assert.equal((await teacher.get('teacher/students?class=Class%207')).items.length, 1)
  assert.equal((await teacher.get('teacher/students?class=Class%208')).items.length, 0)
  const titles = (await teacher.get('teacher/analytics')).courses.map(item => item.title)
  assert.ok(titles.includes('English (Class 7)') && titles.includes('English (Class 8)'))
})

test('each level of a course has its own certificate, which only an administrator can issue', async () => {
  const [teacher, admin, student] = await Promise.all([register('Teacher'), makeAdmin(), register('Student')])
  await student.put('student/class', { classGroup: 'Class 10' })
  const title = name('Class 10 Ethical Hacking')
  const beginner = await publishCourse(teacher, admin, { lessons: 1, title, settings: { studentGroup: 'Class 10', difficulty: 'Beginner' } })
  const advanced = await publishCourse(teacher, admin, { lessons: 1, title: `${title} Advanced`, settings: { studentGroup: 'Class 10', difficulty: 'Advanced' } })
  for (const course of [beginner, advanced]) { await student.post('student/enrollments', { courseId: course.id }); await finish(student, course) }

  const queue = (await admin.get(`admin/certificates?status=pending&q=${encodeURIComponent(title)}`)).items
  assert.deepEqual(queue.map(item => [item.level, item.lessonsDone, item.lessonsTotal]).sort(), [['Advanced', 1, 1], ['Beginner', 1, 1]])
  const [first, second] = queue
  const [{ code }] = await sql('SELECT code FROM certificates WHERE id = $1', [first.id])
  // Nothing proves the course until it is approved, and nobody but an administrator can approve it.
  await new Client().get(`certificates/${code}`, 404)
  for (const other of [student, teacher]) await other.post(`admin/certificates/${first.id}/review`, { decision: 'approve', note: '' }, 403)

  await admin.post(`admin/certificates/${first.id}/review`, { decision: 'reject', note: '' }, 400)
  await admin.post(`admin/certificates/${first.id}/review`, { decision: 'reject', note: 'Please revise the lab.' })
  await admin.post(`admin/certificates/${second.id}/review`, { decision: 'approve', note: '' })
  await admin.post(`admin/certificates/${second.id}/review`, { decision: 'reject', note: 'Changed my mind.' }, 409)
  const mine = (await student.get('student/certificates')).certificates
  assert.deepEqual(mine.map(item => [item.status, item.code === null]).sort(), [['approved', false], ['rejected', true]])
  assert.equal(mine.find(item => item.status === 'rejected').reviewNote, 'Please revise the lab.')
  await admin.post(`admin/certificates/${first.id}/review`, { decision: 'approve', note: '' })
  await new Client().get(`certificates/${code}`)
  assert.equal((await student.get('student/certificates')).certificates.filter(item => item.status === 'approved' && item.studentName).length, 2)
})

test('a teacher schedules a live class that only students of the course can see', async () => {
  const [teacher, other, admin, student, outsider] = await Promise.all([register('Teacher'), register('Teacher'), makeAdmin(), register('Student'), register('Student')])
  const course = await publishCourse(teacher, admin, { lessons: 1 })
  await student.put('student/class', { classGroup: 'Class 8' })
  await student.post('student/enrollments', { courseId: course.id })
  const session = { courseId: course.id, title: 'Doubt class', startsAt: new Date(Date.now() + 3_600_000).toISOString(), durationMinutes: 45, link: 'https://meet.example.test/room' }
  await teacher.post('teacher/live-sessions', { ...session, link: 'javascript:alert(1)' }, 400)
  await teacher.post('teacher/live-sessions', { ...session, startsAt: new Date(Date.now() - 3_600_000).toISOString() }, 400)
  await other.post('teacher/live-sessions', session, 404)
  const { session: saved } = await teacher.post('teacher/live-sessions', session)
  assert.deepEqual((await student.get('student/live-sessions')).sessions.map(item => [item.link, item.ended, item.started]), [[session.link, false, false]])
  assert.equal((await outsider.get('student/live-sessions')).sessions.length, 0)
  await other.del(`teacher/live-sessions/${saved.id}`, 404)
  await teacher.del(`teacher/live-sessions/${saved.id}`)
  assert.equal((await student.get('student/live-sessions')).sessions.length, 0)
})
