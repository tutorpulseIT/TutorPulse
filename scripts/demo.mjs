// Runs TutorPulse with sample programs and activities on a separate database. Usage: npm run demo
// The "tutorpulse_demo" database is rebuilt on every start. The real database is never touched.
import { spawn } from 'node:child_process'
import path from 'node:path'
import pg from 'pg'
import { connectionConfig, loadEnv, root } from './env.mjs'
import { migrate } from './migrate.mjs'
import { about, academic, activities, allClasses, diploma, lessonText, preprimary, levelled, quizzes, senior, streams } from './demo-data.mjs'

loadEnv()
const database = 'tutorpulse_demo'
const port = Number(process.env.DEMO_PORT || 3210)
const base = `http://localhost:${port}`
if (await fetch(base).then(() => true, () => false)) { console.error(`Something is already running on ${base}. Close it, or set DEMO_PORT to another number.`); process.exit(1) }

const owner = new pg.Client(connectionConfig('postgres'))
await owner.connect()
await owner.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`)
await owner.query(`CREATE DATABASE ${database}`)
await owner.end()
await migrate(connectionConfig(database), { log: () => {} })

const server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'dev', '-H', 'localhost', '-p', String(port)], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DATABASE_NAME: database, RESEND_API_KEY: '', APP_URL: '', NEXT_TELEMETRY_DISABLED: '1' } })
server.on('exit', code => process.exit(code ?? 0))
for (const deadline = Date.now() + 120_000; !await fetch(`${base}/api/backend/health`).then(response => response.ok, () => false);) {
  if (Date.now() > deadline) { console.error('The server did not start.'); server.kill(); process.exit(1) }
  await new Promise(resolve => setTimeout(resolve, 500))
}

// The sample data is created through the website itself, so it follows the same rules real data does.
process.env.TEST_BASE_URL = base
process.env.TEST_DATABASE_URL = connectionConfig(database).connectionString
const { Client, assignmentBody, closeDatabase, quizBody, lessonBody, onboard, password, sql, studentProfile, teacherProfile } = await import('../tests/helpers.mjs')

async function account(role, name, email) {
  const client = new Client()
  const { user } = await client.post('auth/register', { name, email, password, confirmPassword: password, role: role === 'Admin' ? 'Parent' : role, acceptTerms: true })
  client.id = user.id; client.name = name
  if (role === 'Admin') await sql("UPDATE users SET role = 'Admin' WHERE id = $1", [user.id])
  return client
}
const teacher = await account('Teacher', 'Meera Sharma', 'teacher@demo.test')
const artsTeacher = await account('Teacher', 'Kabir Menon', 'arts@demo.test')
await onboard(artsTeacher, teacherProfile)
const admin = await account('Admin', 'Ada Admin', 'admin@demo.test')
await onboard(teacher, teacherProfile)
async function learner(name, email, classGroup) {
  const client = await account('Student', name, email)
  await onboard(client, studentProfile, classGroup)
  return client
}
const student = await learner('Sam Student', 'student@demo.test', 'Class 7')
await learner('Nia Nursery', 'nursery@demo.test', 'Nursery')
await learner('Vik Fifth', 'class5@demo.test', 'Class 5')
await learner('Tanu Twelfth', 'class12@demo.test', 'Class 12')

// Not yet asked for a class, to try the first sign-in.
await account('Student', 'Neha Newcomer', 'newstudent@demo.test')
// A parent with two young children who have no email.
const parent = await account('Parent', 'Priya Parent', 'parent@demo.test')
await onboard(parent)
for (const [name, classGroup] of [['Anu', 'Nursery'], ['Aarav', 'Class 3']]) await parent.post('parent/children/profiles', { name, classGroup, guardian: true })

// Subjects that the usual categories do not cover.
for (const name of ['Hindi', 'Social Science', 'Commerce']) await admin.post('admin/categories', { name, description: '' })
const { categories } = await teacher.get('categories')

async function course({ group, name, category, credits, topics, level = 'Beginner', description = about[name] }) {
  const title = group === 'Diploma' ? name : `${group} ${name}`
  const author = activities.some(item => item.group === group && item.name === name) ? artsTeacher : teacher
  const { course } = await author.post('teacher/courses', { title })
  await author.put(`teacher/courses/${course.id}`, { title, description, categoryId: categories.find(item => item.name === category).id, difficulty: level, durationMinutes: 180, objectives: topics, credits, studentGroup: group })
  const { module } = await author.post(`teacher/courses/${course.id}/modules`, { title: 'Unit 1', description: '' })
  const lessons = []
  for (const topic of [...topics, 'Revision and practice']) lessons.push((await author.post(`teacher/modules/${module.id}/lessons`, lessonBody(topic, { body: lessonText(topic, name) }))).lesson.id)
  await author.post(`teacher/courses/${course.id}/status`, { action: 'publish' })
  await admin.post(`admin/courses/${course.id}/review`, { decision: 'approve', note: '', credits })
  return { id: course.id, group, name, level, lessons }
}
const wanted = [...academic, ...senior, ...diploma, ...activities, ...levelled]
console.log(`Creating ${wanted.length} sample courses. This takes a few minutes.`)
const made = []
for (let index = 0; index < wanted.length; index += 5) made.push(...await Promise.all(wanted.slice(index, index + 5).map(course)))
const find = (group, name) => made.find(item => item.group === group && item.name === name)

const program = async (title, level, group, courses) => (await admin.post('admin/programs', { title, level, studentGroup: group, description: `${courses.map(item => item.name).join(', ')}.`, published: true, courseIds: courses.map(item => item.id) })).id
const programs = {}
for (const group of allClasses.slice(0, 13)) {
  const level = preprimary.includes(group) ? 'preprimary' : 'school'
  programs[group] = await program(`${group} Program`, level, group, made.filter(item => item.group === group && academic.some(entry => entry.group === group && entry.name === item.name)))
}
for (const group of ['Class 11', 'Class 12']) for (const [stream, names] of Object.entries(streams)) await program(`${group} ${stream} Program`, 'intermediate', group, names.map(name => find(group, name)))
await program('Diploma in Computer Applications', 'diploma', 'Diploma', diploma.map(item => find('Diploma', item.name)))

// The sample student finished Class 7 and is partway through Class 8, with activities of their own.
const finish = async (item, lessons = item.lessons) => { for (const id of lessons) { await student.get(`student/lessons/${id}`); await student.put(`student/lessons/${id}/complete`, { completed: true }) } }
await student.post(`student/programs/${programs['Class 7']}/enrollment`)
for (const item of made.filter(item => item.group === 'Class 7' && academic.some(entry => entry.group === item.group && entry.name === item.name))) await finish(item)
// Moved up a year by the administrator, since students cannot change their own class.
await admin.put(`admin/users/${student.id}/class`, { classGroup: 'Class 8' })
await student.post(`student/programs/${programs['Class 8']}/enrollment`)
await finish(find('Class 8', 'Mathematics'))
await finish(find('Class 8', 'Science'))
for (const name of ['Art and Craft', 'Music']) await student.post('student/enrollments', { courseId: find('Class 8', name).id })
await finish(find('Class 8', 'Art and Craft'))
await finish(find('Class 8', 'Music'), find('Class 8', 'Music').lessons.slice(0, 1))
// Quizzes and an assignment for the sample student's main subjects, so the scorecards have real marks.
const work = {}
for (const [name, [first, right, wrong, second, right2, wrong2]] of Object.entries(quizzes)) {
  const courseId = find('Class 8', name).id
  const ask = (prompt, correct, other) => ({ prompt, explanation: '', marks: 5, options: [{ label: correct, isCorrect: true }, { label: other, isCorrect: false }] })
  const { quiz } = await teacher.post('teacher/quizzes', quizBody(courseId, { title: `${name} unit quiz`, questions: [ask(first, right, wrong), ask(second, right2, wrong2)] }))
  const { assignment } = await teacher.post('teacher/assignments', assignmentBody(courseId, { title: `${name} worksheet`, instructions: 'Answer in your own words.' }))
  work[name] = { quiz, assignment }
}
const marks = { Mathematics: [2, 18], Science: [2, 16], English: [1, 12] }
for (const [name, [right, score]] of Object.entries(marks)) {
  const { quiz, assignment } = work[name]
  const { attemptId } = await student.post(`student/quizzes/${quiz.id}/attempts`)
  const { questions } = await student.get(`student/attempts/${attemptId}`)
  // The correct option is looked up, because questions can be shown in any order.
  const answers = []
  for (const [index, item] of questions.entries()) {
    const [{ id }] = await sql('SELECT id FROM quiz_options WHERE question_id = $1 AND is_correct = $2', [item.id, index < right])
    answers.push({ questionId: item.id, optionIds: [id] })
  }
  await student.post(`student/attempts/${attemptId}/submit`, { answers })
  await student.post(`student/assignments/${assignment.id}/submission`, { body: 'My answers to the worksheet.', fileId: null })
  // Work waiting to be graded is listed first.
  const [submission] = (await teacher.get('teacher/submissions')).items
  await teacher.put(`teacher/submissions/${submission.id}/grade`, { action: 'grade', marks: score, feedback: 'Well attempted.', attempt: 1 })
}
const report = (child, courseId, extra) => teacher.put(`teacher/students/${child}/report-cards`, { courseId, term: 'Term 1', publish: true, ...extra })
await report(student.id, find('Class 8', 'Mathematics').id, { examPercent: 86, ratings: { understanding: 'Excellent', participation: 'Good', homework: 'Excellent', discipline: 'Good' }, strengths: 'Solves equations accurately and shows each step.', improvements: 'Practise word problems on ratio and proportion.', remarks: 'A very good term. Keep practising regularly.' })
await report(student.id, find('Class 8', 'English').id, { examPercent: 58, ratings: { understanding: 'Satisfactory', participation: 'Needs improvement', homework: 'Satisfactory', discipline: 'Good' }, strengths: 'Reads with good understanding.', improvements: 'Needs to improve grammar and speak up more in class.', remarks: 'Can do much better with twenty minutes of reading every day.' })

// Certificates earned so far are approved. The Ethical Hacking one finished next is left for the administrator to try.
for (const { id } of await sql("SELECT id FROM certificates WHERE student_id = $1", [student.id])) await admin.post(`admin/certificates/${id}/review`, { decision: 'approve', note: '' })
for (const level of ['Beginner', 'Intermediate']) await student.post('student/enrollments', { courseId: find('Class 8', `Ethical Hacking: ${level}`).id })
await finish(find('Class 8', 'Ethical Hacking: Beginner'))
for (const [name, title, hours] of [['Mathematics', 'Doubt clearing class', 2], ['Ethical Hacking: Intermediate', 'Practice lab walkthrough', 26]]) {
  await teacher.post('teacher/live-sessions', { courseId: find('Class 8', name).id, title, startsAt: new Date(Date.now() + hours * 3_600_000).toISOString(), durationMinutes: 45, link: `https://meet.jit.si/TutorPulse-Demo-${find('Class 8', name).id.slice(0, 8)}` })
}

// One of the parent's children, so the parent has a report card to open.
const [{ id: aarav }] = await sql("SELECT id FROM users WHERE name = 'Aarav'")
await parent.post(`parent/children/${aarav}/enrollments`, { courseId: find('Class 3', 'Mathematics').id })
await report(aarav, find('Class 3', 'Mathematics').id, { examPercent: 74, ratings: { understanding: 'Good', participation: 'Excellent', homework: 'Satisfactory', discipline: 'Good' }, strengths: 'Enjoys sums and answers eagerly.', improvements: 'Revise multiplication tables.', remarks: 'A cheerful and curious learner.' })
await closeDatabase()

console.log(`
TutorPulse demo is ready:  ${base}/login

  Student  student@demo.test   (Class 8, with progress)
  Student  nursery@demo.test   (Nursery, new)
  Student  class5@demo.test    (Class 5, new)
  Student  class12@demo.test   (Class 12, new)
  Student  newstudent@demo.test (asked for a class on first sign-in)
  Parent   parent@demo.test    (children in Nursery and Class 3)
  Teacher  teacher@demo.test   (academic courses, report cards)
  Teacher  arts@demo.test      (music, dance, art, sports)
  Admin    admin@demo.test
  Password for all of them: ${password}

Press Ctrl+C to stop. Everything here is sample data.
`)
