import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { closeDatabase, makeAdmin, onboard, password, publishCourse, register, teacherProfile, uniqueEmail } from '../helpers.mjs'
import { launch, openAs, screenshot, widths } from '../browser.mjs'

let browser
before(async () => { browser = await launch() })
after(async () => { await browser?.close(); await closeDatabase() })

async function signUp(role, name) {
  const email = uniqueEmail(role.toLowerCase())
  const { page, problems } = await openAs(browser)
  await page.goto('/register')
  await page.getByRole('radio', { name: new RegExp(role, 'i') }).check({ force: true })
  await page.getByLabel('Full name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await page.getByRole('checkbox').first().check()
  await page.getByRole('button', { name: 'Create account' }).click()
  if (role === 'Student') {
    await page.waitForURL('**/student/grade')
    await page.getByRole('button', { name: 'Class 8', exact: true }).click()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
  }
  await page.waitForURL(`**/${role.toLowerCase()}/onboarding`)
  return { page, problems, email }
}
const click = (page, name, options = {}) => page.getByRole('button', { name, exact: true, ...options }).click()
const dialog = page => page.getByRole('dialog')

test('a course goes from draft to certificate across all four roles', async () => {
  const [teacher, student, parent] = await Promise.all([signUp('Teacher', 'Tina Teach'), signUp('Student', 'Sia Learner'), signUp('Parent', 'Paul Parent')])
  const admin = await openAs(browser, await makeAdmin())

  // Onboarding
  await Promise.all([
    (async ({ page }) => {
      await click(page, 'Next')
      await page.getByLabel('Professional biography').fill('I make science easy to follow.')
      await click(page, 'Science')
      await click(page, 'Next')
      await page.getByLabel('Years of experience').fill('6')
      await click(page, 'Finish')
      await page.waitForURL('**/teacher/dashboard')
    })(teacher),
    (async ({ page }) => {
      await click(page, 'Next')
      await click(page, 'Next')
      await page.getByText('Choose your education level.').waitFor()
      await page.getByLabel('Education level').selectOption('High school')
      await click(page, 'Next')
      await click(page, 'Finish')
      await page.waitForURL('**/student/dashboard')
    })(student),
    (async ({ page }) => {
      await click(page, 'Next')
      await page.getByRole('tab', { name: 'Has an email' }).click()
      await page.getByLabel('Your child’s email').fill(student.email)
      await click(page, 'Send request')
      await page.getByText('Waiting for approval').waitFor()
      await click(page, 'Finish')
      await page.waitForURL('**/parent/dashboard')
      await page.getByRole('heading', { name: 'Add your child' }).waitFor()
    })(parent),
  ])

  // Teacher builds and submits a course
  const title = `Light and shadow ${Date.now()}`
  await teacher.page.goto('/teacher/courses/new')
  await teacher.page.getByLabel('Course title').fill(title)
  await click(teacher.page, 'Create draft')
  await teacher.page.getByLabel('Description').fill('Learn how light travels and why shadows form, with simple experiments.')
  await teacher.page.getByLabel('Category').selectOption({ label: 'Science' })
  await teacher.page.getByLabel('Difficulty').selectOption('Beginner')
  await teacher.page.getByLabel('Estimated duration in hours').fill('1.5')
  await teacher.page.getByLabel('Learning objectives').fill('Explain how shadows form\nMeasure a shadow')
  await click(teacher.page, 'Save and continue')
  await teacher.page.getByRole('button', { name: 'Add module' }).first().click()
  await dialog(teacher.page).getByLabel('Module title').fill('Light')
  await click(teacher.page, 'Save module')
  for (const lesson of ['What is light?', 'How shadows form']) {
    await click(teacher.page, 'Add lesson')
    await dialog(teacher.page).getByLabel('Lesson title').fill(lesson)
    await dialog(teacher.page).getByLabel('Lesson text').fill(`${lesson} Light travels in straight lines.`)
    await click(teacher.page, 'Save lesson')
    await dialog(teacher.page).waitFor({ state: 'detached' })
    await teacher.page.getByRole('button', { name: `Edit ${lesson}` }).waitFor()
  }
  await teacher.page.getByRole('button', { name: 'Move How shadows form up' }).click()
  await teacher.page.waitForFunction(() => document.querySelector('.list .list-item')?.textContent.includes('How shadows form'))
  await teacher.page.getByRole('button', { name: 'Move What is light? up' }).click()
  await teacher.page.waitForFunction(() => document.querySelector('.list .list-item')?.textContent.includes('What is light?'))
  await teacher.page.getByRole('link', { name: /Pricing and access/ }).click()
  await teacher.page.getByLabel(/Assessments count towards completion/).check()
  await click(teacher.page, 'Save and continue')
  await click(teacher.page, 'Submit for review')
  await teacher.page.getByText('In review').first().waitFor()
  const courseUrl = teacher.page.url().split('?')[0]
  const courseId = courseUrl.split('/').pop()

  // Admin asks for changes, the teacher resubmits, the admin approves
  await admin.page.goto(`/admin/approvals/${courseId}`)
  await click(admin.page, 'Request changes')
  await admin.page.getByText('Explain the decision').waitFor()
  await admin.page.getByLabel('Note to the teacher').fill('Please add the equipment students need.')
  await click(admin.page, 'Request changes')
  await admin.page.getByText('Changes requested').first().waitFor()
  await teacher.page.goto(`${courseUrl}?step=details`)
  await teacher.page.getByText('Please add the equipment students need.').waitFor()
  await teacher.page.getByLabel('Prerequisites').fill('A torch and a sheet of paper.')
  await click(teacher.page, 'Save')
  await teacher.page.getByText('Course saved.').waitFor()
  await teacher.page.getByRole('link', { name: /5\. Review/ }).click()
  await click(teacher.page, 'Submit for review')
  await teacher.page.getByText('In review').first().waitFor()
  await admin.page.goto(`/admin/approvals/${courseId}`)
  await admin.page.goto('/admin/dashboard')
  await admin.page.getByRole('button', { name: `Approve ${title}` }).click()
  await dialog(admin.page).getByRole('button', { name: 'Approve' }).click()
  await admin.page.getByText('Course approved and published.').waitFor()

  // Teacher adds a quiz and an assignment
  await teacher.page.goto(`/teacher/quizzes/new?course=${courseId}`)
  await teacher.page.getByLabel('Title').fill('Light check')
  await teacher.page.getByLabel('Question text').fill('Light travels in…')
  await teacher.page.getByLabel('Option 1 of question 1', { exact: true }).fill('Straight lines')
  await teacher.page.getByLabel('Option 2 of question 1', { exact: true }).fill('Circles')
  await click(teacher.page, 'Publish quiz')
  await teacher.page.waitForURL('**/teacher/quizzes')
  await teacher.page.goto(`/teacher/assignments/new?course=${courseId}`)
  await teacher.page.getByLabel('Title').fill('Shadow diary')
  await teacher.page.getByLabel('Instructions').fill('Record a shadow three times in one day.')
  await teacher.page.getByLabel('Total marks').fill('10')
  await click(teacher.page, 'Publish assignment')
  await teacher.page.waitForURL('**/teacher/assignments')

  // Student approves the parent, finds the course and learns
  await student.page.goto('/student/dashboard')
  await student.page.getByRole('button', { name: 'Approve Paul Parent' }).click()
  await click(student.page, 'Give access')
  await student.page.getByText('Paul Parent is now connected.').waitFor()
  await student.page.goto('/student/explore')
  await student.page.getByRole('searchbox').fill(title)
  await student.page.getByRole('link', { name: title }).click()
  await student.page.getByRole('button', { name: /Enroll/ }).first().click()
  await student.page.waitForURL(/\/student\/(courses|lessons)\//)
  await student.page.goto(`/student/courses/${courseId}`)
  await student.page.getByRole('link', { name: 'Start learning' }).first().click()
  await student.page.getByLabel('Private notes for this lesson').fill('Straight lines!')
  await click(student.page, 'Save notes')
  await student.page.getByText('Saved', { exact: true }).waitFor()
  await click(student.page, 'Mark as complete and continue')
  await student.page.getByRole('heading', { level: 1, name: 'How shadows form' }).waitFor()
  await click(student.page, 'Mark as complete')
  await student.page.getByText('Completed. Undo').waitFor()

  // Quiz: fail, then pass on the second attempt
  await student.page.goto('/student/quizzes')
  await student.page.getByRole('link', { name: 'Open' }).click()
  for (const [answer, result] of [['Circles', 'Not passed'], ['Straight lines', 'Passed']]) {
    await student.page.getByRole('button', { name: /Start quiz|Try again/ }).click()
    await student.page.waitForURL('**/student/attempts/**')
    assert.equal(await student.page.getByText('Correct answer').count(), 0)
    await student.page.getByText(answer, { exact: true }).click()
    await click(student.page, 'Submit quiz')
    await dialog(student.page).getByRole('button', { name: 'Submit quiz' }).click()
    await student.page.getByText(result, { exact: true }).waitFor()
    if (result === 'Not passed') await student.page.getByRole('link', { name: 'All attempts' }).click()
  }

  // Assignment: returned for changes, resubmitted, graded
  const hand = async text => {
    await student.page.goto('/student/assignments')
    await student.page.getByRole('link', { name: 'Open' }).click()
    await student.page.getByLabel('Your answer').fill(text)
    await click(student.page, 'Submit assignment')
    await dialog(student.page).getByRole('button', { name: 'Submit', exact: true }).click()
    await student.page.getByText('Your submission').waitFor()
  }
  const review = async () => { await teacher.page.goto('/teacher/submissions?state=pending'); await teacher.page.getByRole('link', { name: 'Grade', exact: true }).click(); await teacher.page.getByLabel('Feedback').waitFor() }
  await hand('One shadow at noon.')
  await review()
  await teacher.page.getByLabel('Feedback').fill('Please add the morning and evening shadows.')
  await click(teacher.page, 'Return for changes')
  await teacher.page.getByText('Returned', { exact: true }).waitFor()
  await hand('Morning long, noon short, evening long.')
  await student.page.getByText('Version 2').waitFor()
  await review()
  await teacher.page.getByLabel(/Marks out of/).fill('11')
  await click(teacher.page, 'Publish grade')
  await teacher.page.getByText('Marks cannot be more than 10.').first().waitFor()
  await teacher.page.getByLabel(/Marks out of/).fill('9')
  await teacher.page.getByLabel('Feedback').fill('Excellent observations.')
  await click(teacher.page, 'Publish grade')
  await teacher.page.getByText('Graded', { exact: true }).waitFor()

  // Certificate, once the administrator has approved it
  await admin.page.goto('/admin/certificates?q=Sia%20Learner')
  await admin.page.getByRole('button', { name: /^Approve/ }).click()
  await admin.page.getByText('Nothing to approve').waitFor()
  await student.page.goto('/student/certificates')
  const download = student.page.waitForEvent('download')
  await click(student.page, 'Download')
  assert.match((await download).suggestedFilename(), /^certificate-TP-.+\.png$/)
  await screenshot(student.page, 'journey-certificate')
  await student.page.getByRole('link', { name: 'Verify' }).click()
  await student.page.getByText('Sia Learner').first().waitFor()

  // Parent sees the result and writes to the teacher
  await parent.page.goto('/parent/performance')
  await parent.page.getByText('Excellent observations.').first().waitFor()
  await parent.page.goto('/parent/messages')
  await click(parent.page, 'New message')
  await dialog(parent.page).getByLabel('Message').fill('Thank you for the feedback.')
  await click(parent.page, 'Send message')
  await parent.page.locator('.bubble-msg', { hasText: 'Thank you for the feedback.' }).waitFor()
  await teacher.page.goto('/teacher/messages')
  await teacher.page.getByRole('button', { name: /Paul Parent/ }).click()
  await teacher.page.getByLabel('Write a message').fill('You are welcome.')
  await click(teacher.page, 'Send')
  await teacher.page.locator('.bubble-msg.mine', { hasText: 'You are welcome.' }).waitFor()

  // Admin deactivates the student, whose session ends at once
  await admin.page.goto(`/admin/users?q=${encodeURIComponent(student.email)}`)
  await click(admin.page, 'Deactivate')
  await dialog(admin.page).getByRole('button', { name: 'Deactivate' }).click()
  await admin.page.locator('.badge', { hasText: 'Deactivated' }).waitFor()
  await student.page.goto('/student/dashboard')
  await student.page.waitForURL('**/login**')

  for (const [name, { problems }] of Object.entries({ teacher, student, parent, admin })) assert.deepEqual(problems.filter(item => !/status of 4\d\d/.test(item)), [], `${name} saw errors`)
})

test('a parent adds a young child, learns as the child and returns with their password', async () => {
  const [parent, school] = await Promise.all([signUp('Parent', 'Meera Parent'), Promise.all([makeAdmin(), register('Teacher')])])
  const course = await publishCourse(school[1], school[0], { title: `Counting ${Date.now()}`, settings: { studentGroup: 'Class 2' } })
  const { page } = parent
  await click(page, 'Next')
  await page.getByLabel('Child’s full name').fill('Tara Little')
  await page.getByLabel('Class', { exact: true }).selectOption('Class 2')
  await click(page, 'Add child')
  await page.getByText('Confirm that you are the parent or guardian.').waitFor()
  await page.getByLabel(/parent or guardian/).check()
  await click(page, 'Add child')
  await click(page, 'Start learning as Tara Little')
  await page.waitForURL('**/student/dashboard')
  await page.getByText('You are learning as').waitFor()
  await page.getByRole('button', { name: `Enroll in ${course.title}` }).click()
  await page.getByRole('link', { name: `Continue ${course.title}` }).waitFor()
  await click(page, 'Back to parent account')
  await dialog(page).getByLabel('Parent’s password', { exact: true }).fill(password)
  await dialog(page).getByRole('button', { name: 'Continue' }).click()
  await page.waitForURL('**/parent/children')
  await page.getByRole('heading', { name: 'Tara Little' }).waitFor()
  assert.deepEqual(parent.problems.filter(item => !/status of 4\d\d/.test(item)), [])
})

test('submitting an unfinished course explains what is missing', async () => {
  const teacher = await register('Teacher'); await onboard(teacher, teacherProfile)
  const { course } = await teacher.post('teacher/courses', { title: 'Unfinished course' })
  const { page } = await openAs(browser, teacher)
  await page.goto('/teacher/courses')
  await page.getByRole('link', { name: 'Submit for review' }).click()
  await click(page, 'Submit for review')
  await page.getByText(/Finish these first/).waitFor()
  await page.getByRole('link', { name: 'Add at least one lesson.' }).click()
  await page.waitForURL(`**/teacher/courses/${course.id}?step=curriculum`)
})

test('people are kept out of areas that are not theirs', async () => {
  const visitor = await openAs(browser)
  await visitor.page.goto('/teacher/courses')
  await visitor.page.waitForURL('**/login?next=%2Fteacher%2Fcourses')
  const { page } = await signUp('Student', 'Curious Student')
  await page.goto('/admin/users')
  await page.waitForURL('**/student/onboarding')
})

test('the mobile menu opens, traps nothing and closes with Escape', async () => {
  const { page } = await openAs(browser, await makeAdmin(), widths.mobile)
  await page.goto('/admin/dashboard')
  await click(page, 'Open menu')
  await page.getByRole('link', { name: 'Settings', exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.sidebar.open'))
  await click(page, 'Open menu')
  await page.getByRole('link', { name: 'Insights', exact: true }).click()
  await page.getByRole('link', { name: 'Reports', exact: true }).click()
  await page.getByRole('heading', { level: 1, name: 'Reports' }).waitFor()
})
