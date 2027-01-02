import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { approveCertificates, closeDatabase, seedSchool } from '../helpers.mjs'
import { accessibility, launch, openAs, overflow, screenshot, visit, widths } from '../browser.mjs'

let browser
let school
let pages
before(async () => {
  school = await seedSchool()
  // A completed program, so the programs and certificates pages have one to show.
  const program = await school.admin.post('admin/programs', { title: 'Class 8 Program', description: '', level: 'school', published: true, courseIds: [school.finished.id] })
  await school.student.post(`student/programs/${program.id}/enrollment`)
  await approveCertificates(school.admin, school.student.id)
  browser = await launch()
  const { course, quiz, assignment, open, submission, attemptId, conversation, student, teacher, waiting, draft } = school
  pages = {
    public: ['/', '/courses', `/courses/${course.id}`, '/about', '/contact', '/login', '/register', '/forgot-password', '/reset-password?token=none', '/terms', '/privacy', '/verify/TP-NONE', '/no-such-page'],
    student: ['dashboard', 'explore', `explore/${course.id}`, 'grade', 'programs', 'live', 'activities', 'learning', `courses/${course.id}`, `lessons/${course.lessons[1]}`, 'assignments', `assignments/${assignment.id}`, `assignments/${open.id}`, 'quizzes', `quizzes/${quiz.id}`, `attempts/${attemptId}`, 'results', 'progress', 'achievements', 'certificates', 'report-cards', 'bookmarks', 'announcements', 'family', 'notifications', 'profile', 'settings'].map(name => `/student/${name}`),
    teacher: ['dashboard', 'courses', 'courses/new', 'drafts', `courses/${draft.id}`, ...['curriculum', 'assessments', 'settings', 'review'].map(step => `courses/${draft.id}?step=${step}`), 'students', `students/${student.id}`, 'live', 'report-cards', 'assignments', 'assignments/new', `assignments/${assignment.id}`, 'submissions', `submissions/${submission.id}`, 'quizzes', 'quizzes/new', `quizzes/${quiz.id}`, `quizzes/${quiz.id}?tab=results`, 'analytics', 'announcements', `messages?conversation=${conversation.id}`, 'notifications', 'profile', 'settings'].map(name => `/teacher/${name}`),
    parent: ['dashboard', 'children', 'explore', `explore/${course.id}`, 'overview', 'progress', 'assignments', 'performance', 'report-cards', `messages?conversation=${conversation.id}`, 'announcements', 'notifications', 'profile', 'settings'].map(name => `/parent/${name}`),
    admin: ['dashboard', 'users', `users/${student.id}`, `users/${teacher.id}`, 'students', 'teachers', 'parents', 'courses', `courses/${course.id}`, 'approvals', `approvals/${waiting.id}`, 'categories', 'programs', 'certificates', 'certificates?status=approved', 'enrollments', 'analytics', 'reports', 'reports?report=performance', 'announcements', 'support', 'audit-logs', 'notifications', 'settings', 'account'].map(name => `/admin/${name}`),
  }
})
after(async () => { await browser?.close(); await closeDatabase() })

const slug = url => url.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'
describe('pages', { concurrency: 2 }, () => { for (const area of ['public', 'student', 'teacher', 'parent', 'admin']) {
  test(`${area} pages load cleanly, fit every screen size and are accessible`, async () => {
    const failures = []
    await Promise.all(Object.entries(widths).map(async ([size, viewport]) => {
      const { context, page, problems } = await openAs(browser, school[area], viewport)
      for (const url of pages[area]) {
        problems.length = 0
        try {
          await visit(page, url)
          const wide = await overflow(page)
          const issues = [...(url === '/no-such-page' || url === '/verify/TP-NONE' ? [] : problems), ...(wide ? [wide] : []), ...(size === 'tablet' ? [] : await accessibility(page))]
          if (await page.getByText('We could not load this').count()) issues.push('shows a loading error')
          failures.push(...issues.map(issue => `${size} ${url}: ${issue}`))
        } catch (error) { failures.push(`${size} ${url}: ${error.message.split('\n')[0]}`) }
        await screenshot(page, `${area}-${slug(url)}-${size}`)
      }
      await context.close()
    }))
    assert.deepEqual(failures, [])
  })
} })
