# TutorPulse audit

Audited 2026-12-26 against the working tree in `web-app/` (including uncommitted work) and the public endpoints of the live site.

## Architecture found

| Area | Finding |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, plain CSS, `lucide-react` icons. One client component (`src/App.tsx`) rendered the whole product and switched screens by label. |
| Live API | `app/api/backend/[...path]/route.ts`: health, courses, login, register, enrollments, student dashboard. |
| Live database | Cloudflare **D1 (SQLite)** through the `TUTORPULSE_DB` binding, not PostgreSQL. |
| PostgreSQL | Used only by the separate Express server in `backend/`, which the live site does not call. The local database is named `TutorPulse` (case-sensitive). |
| Auth | 7-day JWT kept in `localStorage`, bcrypt password hashes. |
| Deployment | OpenNext on Cloudflare Workers. Pushing `main` deploys automatically. |
| Tests | None. `npm run check` ran lint, backend compile and build. Lint was failing. |

## Security problems

| Severity | Finding | Resolution |
| --- | --- | --- |
| Critical | Demo passwords, **including the Admin one**, are published in `backend/README.md`, and the matching hashes are seeded by `db/d1-schema.sql`. | The demo accounts are deactivated in the live database. The new app contains no demo credentials. |
| Critical | JWTs fell back to a hardcoded signing secret if `AUTH_SECRET` was missing, so anyone could forge an Admin token. | Replaced by random, revocable sessions stored hashed in PostgreSQL. |
| High | The session token was in `localStorage`, readable by any script. | `HttpOnly`, `SameSite=Lax` cookie. |
| High | Any role could enroll as a student; D1 has no unique constraint, so duplicates were possible. | Student-only, unique constraint, locked transaction. |
| High | Raw database errors were returned to the browser. | Generic message to the client; code logged on the server. |
| Medium | No rate limiting on login or registration. | Database-backed limits. |
| Medium | The login form pre-filled demo account emails. | Removed. |

## Mock or non-functional features

- Admin: statistics (1,284 learners, ₹4.82L revenue, 4.8/5 rating), the approval queue (kept in `localStorage`), users, reports and settings.
- Teacher: students, submissions, analytics, schedule and dashboard. Created courses were not saved as drafts.
- Parent: children "Maya" and "Leo", 96% attendance, messages and calendar. No parent-child relationship existed.
- Student: assignments, progress, streaks and settings. Quizzes, certificates, achievements and bookmarks had no implementation.
- Landing page: invented testimonials, instructors, course durations and a contact address.
- Most workspace buttons only opened a `window.alert`.
- Dates were hardcoded to October 14, 2026.

## Missing

Course detail pages, curriculum, lessons, assignments, quizzes, grading, file upload, password recovery, onboarding, parent linking, messaging, announcements, certificates, contact form, categories, audit log, settings and their APIs and tables.

## UI problems

Thirteen overlapping global stylesheets overriding one another, three brand names (OneonDigital, Oneon, Tutor Pulse), modal-only login, no shareable URLs for courses, and no 404 page.

## Attendance

There are no attendance records in the application, so the fabricated attendance page was removed and not replaced.
