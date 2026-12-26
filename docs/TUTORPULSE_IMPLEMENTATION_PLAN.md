# TutorPulse implementation plan

Status on 2026-12-26: the application work is complete and tested locally. Live on Cloudflare.

## Order of work

Each stage depends on the ones above it.

| Stage | Depends on | Status |
| --- | --- | --- |
| Audit | | Done: [TUTORPULSE_AUDIT.md](TUTORPULSE_AUDIT.md) |
| Database migrations, sessions, authorization | Audit | Done |
| Design system and shared components | Audit | Done |
| Public site and accounts | Sessions, design system | Done |
| Student, teacher, parent and admin portals | All of the above | Done |
| Cross-role workflows | Portals | Done |
| Accessibility, responsive and API tests | Portals | Done |
| Production database, import and deployment | Owner approval | Done, using the local database: [DEPLOYMENT.md](DEPLOYMENT.md) |

## Pages (87)

### Public (12)

- [x] `/`
- [x] `/about`
- [x] `/contact`
- [x] `/courses`
- [x] `/courses/[id]`
- [x] `/forgot-password`
- [x] `/login`
- [x] `/privacy`
- [x] `/register`
- [x] `/reset-password`
- [x] `/terms`
- [x] `/verify/[code]`

### Student (21)

- [x] `/student/achievements`
- [x] `/student/announcements`
- [x] `/student/assignments`
- [x] `/student/assignments/[id]`
- [x] `/student/attempts/[id]`
- [x] `/student/bookmarks`
- [x] `/student/certificates`
- [x] `/student/courses/[id]`
- [x] `/student/dashboard`
- [x] `/student/explore`
- [x] `/student/explore/[id]`
- [x] `/student/learning`
- [x] `/student/lessons/[id]`
- [x] `/student/notifications`
- [x] `/student/onboarding`
- [x] `/student/profile`
- [x] `/student/progress`
- [x] `/student/quizzes`
- [x] `/student/quizzes/[id]`
- [x] `/student/results`
- [x] `/student/settings`

### Teacher (22)

- [x] `/teacher/analytics`
- [x] `/teacher/announcements`
- [x] `/teacher/assignments`
- [x] `/teacher/assignments/[id]`
- [x] `/teacher/assignments/new`
- [x] `/teacher/courses`
- [x] `/teacher/courses/[id]`
- [x] `/teacher/courses/new`
- [x] `/teacher/dashboard`
- [x] `/teacher/drafts`
- [x] `/teacher/messages`
- [x] `/teacher/notifications`
- [x] `/teacher/onboarding`
- [x] `/teacher/profile`
- [x] `/teacher/quizzes`
- [x] `/teacher/quizzes/[id]`
- [x] `/teacher/quizzes/new`
- [x] `/teacher/settings`
- [x] `/teacher/students`
- [x] `/teacher/students/[id]`
- [x] `/teacher/submissions`
- [x] `/teacher/submissions/[id]`

### Parent (12)

- [x] `/parent/announcements`
- [x] `/parent/assignments`
- [x] `/parent/children`
- [x] `/parent/dashboard`
- [x] `/parent/messages`
- [x] `/parent/notifications`
- [x] `/parent/onboarding`
- [x] `/parent/overview`
- [x] `/parent/performance`
- [x] `/parent/profile`
- [x] `/parent/progress`
- [x] `/parent/settings`

### Admin (20)

- [x] `/admin/account`
- [x] `/admin/analytics`
- [x] `/admin/announcements`
- [x] `/admin/approvals`
- [x] `/admin/approvals/[id]`
- [x] `/admin/audit-logs`
- [x] `/admin/categories`
- [x] `/admin/courses`
- [x] `/admin/courses/[id]`
- [x] `/admin/dashboard`
- [x] `/admin/enrollments`
- [x] `/admin/notifications`
- [x] `/admin/parents`
- [x] `/admin/reports`
- [x] `/admin/settings`
- [x] `/admin/students`
- [x] `/admin/support`
- [x] `/admin/teachers`
- [x] `/admin/users`
- [x] `/admin/users/[id]`

Teacher course editing uses one page with steps: details, curriculum, assessments, settings and review.

## Decisions

| Decision | Reason |
| --- | --- |
| PostgreSQL replaces D1 | The brief asks for PostgreSQL, and one database serves every role |
| One API entry point with a router | Every route must declare who may call it |
| Random sessions in an `HttpOnly` cookie | Scripts cannot read them, and signing out or deactivating a user works at once |
| Students approve parent links | Knowing an email address must not give access to a child's records |
| Admins confirm payments | No payment provider is configured, so the app does not pretend to charge |
| Each portal has 5 to 8 menu items, with related pages as tabs | Follows Canvas, Coursera and edX. Page addresses did not change |
| Dashboards open with the next task, not statistics | Follows Canvas's to-do list and Khan Academy's streak |
| Files are stored in PostgreSQL | Access checks and backups work without another service. Uploads are limited to 10 MB |
| The old app moved to `legacy/` | Nothing was deleted. The folder can be removed when no longer wanted |

## Known limitations

- No online payment.
- Notifications appear in the app only. Email is used only for password resets.
- Due-date reminders are created when a person opens the app, because there is no scheduler.
- Videos are added by link, not uploaded.
- Edits to a published course go live without another review.
- No attendance, because the application holds no attendance records.
- The interface is in English and prices are in rupees.
- Large file collections would be better in object storage such as R2.
