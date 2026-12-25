# Tutor Pulse

Tutor Pulse is a full-stack learning platform for students, parents, teachers, and administrators. It provides role-based learning workspaces, course discovery, enrollments, authentication, and a Cloudflare-ready API backed by D1.

## Live deployment

- Application: https://tutorpulse.tutorpulse-it.workers.dev/
- API health: https://tutorpulse.tutorpulse-it.workers.dev/api/backend/health
- Repository: https://github.com/tutorpulseIT/TutorPulse

## Technology

- Next.js App Router and React
- TypeScript
- Cloudflare Workers with OpenNext
- Cloudflare D1 SQLite database
- JWT authentication with bcrypt password hashing
- Responsive role-based workspaces

## Features

- Student, Parent, Teacher, and Admin roles
- Registration and sign-in through the D1 API
- Personalized dashboard identity based on the authenticated account
- Course catalog and student enrollment flow
- User-specific enrollment persistence
- Interactive search, notifications, account menu, workspace navigation, and sign-out
- Cloudflare health, course, authentication, and enrollment endpoints

## Project structure

```text
app/                    Next.js routes and server API handlers
app/api/backend/        D1-backed API routes
src/                    React application screens and styles
db/d1-schema.sql        D1 schema and initial course data
wrangler.jsonc          Cloudflare Worker and D1 configuration
DEPLOYMENT.md           Cloudflare deployment checklist
```

## Run locally

Requirements:

- Node.js 22.19.0 or newer
- npm

Install dependencies and start the development server:

```powershell
npm ci
npm run dev
```

Open `http://localhost:3000`.

For local environment configuration, copy `.env.example` to `.env.local` and set a strong `AUTH_SECRET`. The deployed application uses Cloudflare D1 through the `TUTORPULSE_DB` binding.

## Useful commands

```powershell
npm run dev          # Start local development
npm run typecheck    # Run TypeScript validation
npm run lint         # Run ESLint
npm run build        # Create a production Next.js build
npm run check        # Run the project validation gate
npm run cf:preview   # Build and preview the Cloudflare Worker
npm run cf:deploy    # Build and deploy to Cloudflare
```

## API endpoints

All endpoints are served under `/api/backend`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/backend/health` | Verify API and D1 availability |
| GET | `/api/backend/courses` | List approved courses |
| POST | `/api/backend/auth/register` | Create a Student, Parent, or Teacher account |
| POST | `/api/backend/auth/login` | Authenticate an account and return a token |
| GET | `/api/backend/enrollments` | List enrollments for the authenticated user |
| POST | `/api/backend/enrollments` | Create an enrollment for the authenticated user |

Authenticated requests use:

```http
Authorization: Bearer <token>
```

## Database

The Cloudflare D1 database is configured in [wrangler.jsonc](./wrangler.jsonc). Apply the schema in [db/d1-schema.sql](./db/d1-schema.sql) when provisioning a new environment.

The schema includes users, courses, and enrollments. Change seeded account passwords before production use and never commit production secrets.

## Cloudflare deployment

1. Install dependencies with `npm ci`.
2. Authenticate with `npx wrangler login`.
3. Provision or select the D1 database.
4. Apply [db/d1-schema.sql](./db/d1-schema.sql).
5. Set the production `AUTH_SECRET` in Cloudflare Worker secrets.
6. Run `npm run cf:deploy`, or push to the connected `main` branch for an automatic deployment.
7. Verify `/api/backend/health` and the application URL.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete checklist.

## Security notes

- Keep `.env.local`, database credentials, and `AUTH_SECRET` private.
- Use a unique, long production `AUTH_SECRET`.
- Replace all seeded credentials before launch.
- Review and configure payment, email, and other optional integrations separately before enabling them in production.
