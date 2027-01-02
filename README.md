# TutorPulse

A learning management system with five connected areas: a public site, and portals for students, teachers, parents and administrators.

- Live site: https://tutorpulse.tutorpulse-it.workers.dev/ (uses the PostgreSQL database on the owner's computer: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))
- Audit of the original app: [docs/TUTORPULSE_AUDIT.md](docs/TUTORPULSE_AUDIT.md)
- Page checklist, decisions and known limitations: [docs/TUTORPULSE_IMPLEMENTATION_PLAN.md](docs/TUTORPULSE_IMPLEMENTATION_PLAN.md)
- Tests: [docs/TESTING.md](docs/TESTING.md)

## Stack

Next.js 16 (App Router), React 19, TypeScript, plain CSS, PostgreSQL (`pg`), Zod, bcrypt. Deployed to Cloudflare Workers with OpenNext.

## Run locally

You need Node.js 22.19 or newer and PostgreSQL 17 or newer.

```powershell
npm ci
Copy-Item .env.example .env.local     # skip if you already have .env.local
# Create an empty PostgreSQL database, then set DATABASE_URL in .env.local
npm run db:migrate
node scripts/create-admin.mjs "Your Name" you@example.com
npm run dev
```

Open http://localhost:3000. Students, teachers and parents register on the site. Admins cannot: use `admin:create`, which prints a password once.

To run the faster production build instead of the development server, use `npm run build` and then `npm start`.

## Environment variables

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes, unless Hyperdrive is bound | PostgreSQL connection |
| `DATABASE_NAME` | No | Replaces the database name in `DATABASE_URL` |
| `DATABASE_SSL` | Remote databases | `true` to use TLS |
| `DATABASE_SSL_ALLOW_SELF_SIGNED` | No | `true` accepts a self-signed certificate |
| `APP_URL` | For reset email | Public address, such as `https://example.com` |
| `RESEND_API_KEY`, `EMAIL_FROM` | For reset email | Resend credentials and sender |

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Develop, build, serve the build |
| `npm run lint` / `typecheck` / `check` | Checks. `check` runs lint, the legacy API build and the production build |
| `npm run db:status` / `db:migrate` | Show or apply migrations |
| `npm run admin:create` | Create an Admin, or replace an Admin's password with `--reset` |
| `npm run db:import-d1` | Copy data from the old D1 database |
| `npm test` / `test:e2e` / `test:worker` | API, browser and Worker-runtime tests |

## How roles work together

1. A **teacher** builds a course (details, curriculum, assignments, quizzes) and submits it for review.
2. An **admin** approves it, asks for changes or rejects it. Approved courses appear in the catalog.
3. A **student** enrolls. Free courses open at once; paid courses open when an admin confirms the payment.
4. The student takes lessons, submits assignments and takes quizzes. The teacher grades and gives feedback.
5. Finishing every requirement requests a certificate. Once an administrator approves it, anyone can verify it by its code. Teachers can also schedule live classes by sharing a meeting link.
6. A **parent** asks to link to a child. After the student approves, the parent sees that child's progress and can message their teachers.

## Structure

```text
app/              Pages: (public), student, teacher, parent, admin
app/api/backend/  The single API entry point
server/           API routes, authorization, database access
components/ lib/  Shared interface and client code
db/migrations/    PostgreSQL migrations, applied in name order
scripts/ tests/   Tooling and tests
legacy/ backend/  Earlier app and Express API, not used by this app
```
