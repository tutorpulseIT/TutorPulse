import assert from 'node:assert/strict'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import pg from 'pg'

export const base = process.env.TEST_BASE_URL
const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 3 })
export const sql = async (text, params = []) => (await pool.query(text, params)).rows
export const closeDatabase = () => pool.end()
export const password = 'Learning123'
export const uniqueEmail = label => `${label}-${randomBytes(5).toString('hex')}@example.test`
export const sha256 = value => createHash('sha256').update(value).digest('hex')
const randomIp = () => `10.${randomBytes(3).join('.')}`

export class Client {
  cookie = ''
  ip = randomIp()
  async raw(method, path, body, headers = {}) {
    const form = body instanceof FormData
    const response = await fetch(`${base}/api/backend/${path}`, { method, body: body === undefined ? undefined : form ? body : JSON.stringify(body), headers: { 'cf-connecting-ip': this.ip, ...(this.cookie && { cookie: this.cookie }), ...(body !== undefined && !form && { 'content-type': 'application/json' }), ...headers } })
    const cookie = response.headers.get('set-cookie')
    if (cookie) this.cookie = cookie.split(';')[0]
    return response
  }
  async call(method, path, body, status = 200) {
    const response = await this.raw(method, path, body)
    const text = await response.text()
    assert.equal(response.status, status, `${method} ${path} returned ${response.status}: ${text.slice(0, 300)}`)
    return text ? JSON.parse(text) : null
  }
  get(path, status) { return this.call('GET', path, undefined, status) }
  post(path, body = {}, status) { return this.call('POST', path, body, status) }
  put(path, body = {}, status) { return this.call('PUT', path, body, status) }
  del(path, status) { return this.call('DELETE', path, undefined, status) }
  async upload(purpose, name, type, content, status = 200) {
    const form = new FormData()
    form.set('purpose', purpose); form.set('file', new File([content], name, { type }))
    return (await this.call('POST', 'files', form, status)).file
  }
}

export async function register(role, name = `${role} Person`) {
  const client = new Client()
  client.email = uniqueEmail(role.toLowerCase())
  const { user } = await client.post('auth/register', { name, email: client.email, password, confirmPassword: password, role, acceptTerms: true })
  client.id = user.id; client.name = name
  return client
}
// Admin accounts cannot be registered, so tests promote one directly in the test database.
export async function makeAdmin() {
  const client = await register('Parent', 'Ada Admin')
  await sql("UPDATE users SET role = 'Admin' WHERE id = $1", [client.id])
  return client
}

export const lessonBody = (title, extra = {}) => ({ title, description: '', contentType: 'text', body: 'Read this carefully.', url: null, fileId: null, durationMinutes: 10, resources: [], ...extra })
export const question = (prompt = 'What is 2 + 2?') => ({ prompt, explanation: 'Two pairs make four.', marks: 1, options: [{ label: '4', isCorrect: true }, { label: '5', isCorrect: false }] })
export const quizBody = (courseId, extra = {}) => ({ courseId, title: 'Checkpoint quiz', description: '', dueAt: null, timeLimitMinutes: null, maxAttempts: 2, passingPercent: 60, shuffle: false, showAnswers: true, status: 'published', questions: [question(), question('What is 3 + 1?')], ...extra })
export const assignmentBody = (courseId, extra = {}) => ({ courseId, title: 'Short essay', description: '', instructions: 'Write a paragraph.', totalMarks: 20, dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), submissionType: 'both', allowLate: true, allowResubmit: true, attachmentFileId: null, status: 'published', ...extra })

export async function buildCourse(teacher, { title = `Course ${randomUUID().slice(0, 8)}`, lessons = 2, settings = {} } = {}) {
  const { categories } = await teacher.get('categories')
  const { course } = await teacher.post('teacher/courses', { title })
  await teacher.put(`teacher/courses/${course.id}`, { title, description: 'A complete course used to check the platform end to end.', categoryId: categories.find(item => item.name === 'Science').id, difficulty: 'Beginner', durationMinutes: 90, objectives: ['Explain the main idea'], ...settings })
  const { module } = await teacher.post(`teacher/courses/${course.id}/modules`, { title: 'Module one', description: '' })
  const ids = []
  for (let index = 0; index < lessons; index++) ids.push((await teacher.post(`teacher/modules/${module.id}/lessons`, lessonBody(`Lesson ${index + 1}`))).lesson.id)
  return { id: course.id, title, moduleId: module.id, lessons: ids }
}
export async function publishCourse(teacher, admin, options) {
  const course = await buildCourse(teacher, options)
  assert.equal((await teacher.post(`teacher/courses/${course.id}/status`, { action: 'publish' })).status, 'pending')
  await admin.post(`admin/courses/${course.id}/review`, { decision: 'approve', note: '', credits: options?.settings?.credits })
  return course
}
// Approves every certificate waiting for one student, as an administrator would.
export async function approveCertificates(admin, studentId) {
  for (const { id } of await sql("SELECT id FROM certificates WHERE student_id = $1 AND status = 'pending'", [studentId])) await admin.post(`admin/certificates/${id}/review`, { decision: 'approve', note: '' })
}

export async function linkChild(parent, student) {
  await parent.post('parent/children', { email: student.email })
  const request = (await student.get('student/parents')).links.find(link => link.email === parent.email)
  await student.post(`student/parents/${request.id}`, { decision: 'approve' })
}

export async function onboard(client, extra, classGroup = 'Class 8') {
  // Students choose a class before anything else.
  if (extra?.student) await client.put('student/class', { classGroup })
  return client.put('account/profile', { name: client.name, phone: '', avatarFileId: null, onboardingStep: 3, completeOnboarding: true, ...extra })
}
export const studentProfile = { student: { educationLevel: 'High school', interests: ['Technology'], preferredSubjects: ['Science'], learningGoals: 'Feel ready for my exams', weeklyGoalMinutes: 120 } }
export const teacherProfile = { teacher: { biography: 'I teach science with everyday examples.', subjects: ['Science'], expertise: 'Physics', experienceYears: 8, qualifications: 'MSc Physics', acceptsMessages: true } }

// One small school with activity in every module, so each page has something to show.
export async function seedSchool() {
  const [teacher, student, parent, admin] = await Promise.all([register('Teacher', 'Tara Teacher'), register('Student', 'Sam Student'), register('Parent', 'Priya Parent'), makeAdmin()])
  await Promise.all([onboard(teacher, teacherProfile), onboard(student, studentProfile), onboard(parent)])
  await linkChild(parent, student)
  await parent.post('parent/children/profiles', { name: 'Anu Parent', classGroup: 'Class 3', guardian: true })
  const [asking, follower] = await Promise.all([register('Student', 'Ravi Student'), register('Parent', 'Gita Parent')])
  await Promise.all([asking.post('student/parents', { email: parent.email }), follower.post('parent/children', { email: student.email })])
  const course = await publishCourse(teacher, admin, { title: 'Everyday physics', lessons: 3 })
  const finished = await publishCourse(teacher, admin, { title: 'How plants grow', lessons: 1 })
  const waiting = await buildCourse(teacher, { title: 'Chemistry at home' })
  await teacher.post(`teacher/courses/${waiting.id}/status`, { action: 'publish' })
  const draft = await buildCourse(teacher, { title: 'Space for beginners', lessons: 1 })
  const paid = await publishCourse(teacher, admin, { title: 'Advanced mechanics', settings: { priceCents: 49900 } })
  for (const item of [course, finished, paid]) await student.post('student/enrollments', { courseId: item.id })
  const { quiz } = await teacher.post('teacher/quizzes', quizBody(course.id))
  const { assignment } = await teacher.post('teacher/assignments', assignmentBody(course.id))
  const { assignment: open } = await teacher.post('teacher/assignments', assignmentBody(course.id, { title: 'Pendulum report' }))
  await teacher.post('teacher/announcements', { courseId: course.id, title: 'Lab day on Friday', body: 'Bring a notebook and a pencil.' })
  await admin.post('admin/announcements', { audience: 'All', title: 'Welcome to the new term', body: 'New courses are open for enrollment.' })
  for (const lesson of [course.lessons[0], finished.lessons[0]]) { await student.get(`student/lessons/${lesson}`); await student.post(`student/lessons/${lesson}/heartbeat`); await student.put(`student/lessons/${lesson}/complete`, { completed: true }) }
  await sql("INSERT INTO learning_activity (student_id, course_id, day, seconds) SELECT $1, $2, current_date - d, 900 + d * 200 FROM generate_series(1, 6) d ON CONFLICT DO NOTHING", [student.id, course.id])
  const { attemptId } = await student.post(`student/quizzes/${quiz.id}/attempts`)
  const { questions } = await student.get(`student/attempts/${attemptId}`)
  await student.post(`student/attempts/${attemptId}/submit`, { answers: questions.map((item, index) => ({ questionId: item.id, optionIds: [item.options[index ? 1 : 0].id] })) })
  await student.post(`student/assignments/${assignment.id}/submission`, { body: 'Friction turns motion into heat.', fileId: null })
  const [submission] = (await teacher.get('teacher/submissions')).items
  await teacher.put(`teacher/submissions/${submission.id}/grade`, { action: 'grade', marks: 17, feedback: 'Clear explanation. Add an example next time.', attempt: 1 })
  await student.put(`student/courses/${course.id}/review`, { rating: 5, comment: 'Easy to follow.' })
  await student.put('student/bookmarks', { kind: 'lesson', id: course.lessons[1], saved: true })
  const { conversation } = await parent.post('parent/conversations', { studentId: student.id, courseId: course.id, body: 'How is Sam doing in class?' })
  await teacher.post(`conversations/${conversation.id}/messages`, { body: 'Very well. The last report was excellent.' })
  await new Client().post('contact', { name: 'Visitor', email: 'visitor@example.test', subject: 'Joining', message: 'How do I enroll my class?' })
  await approveCertificates(admin, student.id)
  await teacher.post('teacher/live-sessions', { courseId: course.id, title: 'Doubt clearing class', startsAt: new Date(Date.now() + 86_400_000).toISOString(), durationMinutes: 45, link: 'https://meet.jit.si/TutorPulse-test' })
  return { teacher, student, parent, admin, course, finished, waiting, draft, paid, quiz, assignment, open, submission, attemptId, conversation }
}
