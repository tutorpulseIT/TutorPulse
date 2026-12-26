# Deployment

Live since 2026-12-26: https://tutorpulse.tutorpulse-it.workers.dev

```text
Visitor -> Cloudflare Worker "tutorpulse" -> Hyperdrive -> VPC service -> encrypted tunnel -> PostgreSQL on the owner's computer
```

The website runs on Cloudflare. The data stays in the local `TutorPulse` database, so **the site works only while that computer is on, awake, online and signed in to Windows**. Otherwise pages open but show a message that the service is unavailable.

## What was set up

| Where | Name | Purpose |
| --- | --- | --- |
| Cloudflare | Worker `tutorpulse` | The website |
| Cloudflare | Hyperdrive `tutorpulse-postgres` | Database connections. Caching is off on purpose: with it on, a deactivated user could keep access for a minute |
| Cloudflare | VPC service `tutorpulse-postgres`, tunnel `tutorpulse-db`, certificate `tutorpulse-db-ca` | The route to the database, with its certificate checked |
| Computer | Scheduled task `TutorPulse database tunnel` | Starts the tunnel at Windows sign-in. Program, key and log are in `%LOCALAPPDATA%\TutorPulse` |
| PostgreSQL | TLS turned on, certificate in `C:\ProgramData\TutorPulse\postgres-tls` | Encrypts connections. Do not delete this folder: PostgreSQL needs it to start |
| PostgreSQL | Role `tutorpulse_web` | The website's login. It can read and change rows, but not alter tables |

No port is open to the internet. The tunnel only connects outwards.

## Publish a change

1. `npm run check`, `npm test` and `npm run test:e2e`.
2. If there are new files in `db/migrations`, run `npm run db:migrate`.
3. Build from a copy of `web-app` that has no `.env.local`. OpenNext copies that file, including the database password, into the build. On Windows the build needs Developer Mode or WSL.
4. In the copy:

```powershell
npx opennextjs-cloudflare build
npx wrangler versions upload          # prints a preview address to test
npx wrangler versions deploy <ID>@100%
```

The code on GitHub `main` matches the live site. If Cloudflare is connected to that repository, a push to `main` can publish a new version, so run the checks before pushing.

## Turn on password reset email

Resend refuses to send until the domain in `EMAIL_FROM` is verified at https://resend.com/domains. After that:

```powershell
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put EMAIL_FROM
```

Until then, open Admin > People > a person > **Create password reset link** and send them the link.

## If the site cannot load data

1. Is the computer awake, online and signed in?
2. Is the `postgresql-x64-19` service running?
3. Is the scheduled task running? Start it in Task Scheduler, then read `%LOCALAPPDATA%\TutorPulse\tunnel.log`.
4. https://tutorpulse.tutorpulse-it.workers.dev/api/backend/health should show `"database":"postgresql"`.

## Back up

The computer holds the only copy of the data. Back it up often and keep a copy elsewhere:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\pg_dump.exe" -U postgres -h localhost -Fc -f "$HOME\Documents\TutorPulse-backup.dump" TutorPulse
```

## Roll back

Choose an earlier version in the Cloudflare dashboard under Workers > tutorpulse > Deployments. The version from 2026-12-25 uses the old D1 database, which was not changed. A copy of it is in `.local-data/d1-backup-2026-12-26.sql`.

## Move to a hosted database

Restore a backup to any PostgreSQL 17+ server, then point Hyperdrive at it with `npx wrangler hyperdrive update`. The code does not change, and the site no longer depends on the computer.
