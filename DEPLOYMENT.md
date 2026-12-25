# Tutor Pulse deployment checklist

Tutor Pulse runs as two services:

1. **Web**: Next.js frontend deployed to Cloudflare Workers through the OpenNext adapter.
2. **API**: Express backend in `backend/`, built with `npm ci && npm run build`, started with `npm start`.

Cloudflare's current recommendation is Workers for full-stack Next.js applications. This project uses the OpenNext adapter because it preserves the existing Next.js application. Cloudflare Pages static hosting is not sufficient for the current route handlers and server runtime.

The Cloudflare toolchain requires Node.js `22.19.0` or newer. The required version is recorded in [.nvmrc](./.nvmrc) and `package.json`.

## 1. Provision PostgreSQL

Create a production PostgreSQL database, then run:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
# Fill in DATABASE_URL, DATABASE_NAME, DATABASE_SSL, FRONTEND_ORIGIN, and JWT_SECRET.
npm run db:setup
```

`db:setup` applies `backend/sql/schema.sql` and creates the initial demo users/courses. Change or remove those demo credentials before production launch.

## 2. Configure the API service

Required production variables:

- `NODE_ENV=production`
- `PORT` supplied by the hosting provider
- `FRONTEND_ORIGIN=https://your-web-domain.example`
- `DATABASE_URL`, `DATABASE_NAME`, and `DATABASE_SSL=true` when required by the provider
- `JWT_SECRET` with at least 32 random characters

Optional integrations are intentionally left disabled until implemented: Razorpay/Stripe, Daily, S3-compatible storage, Expo notifications, and Resend.

The API health check is `GET /api/health`. It returns HTTP 503 when PostgreSQL is unavailable.

## 3. Configure the Cloudflare web service

From `web-app/`:

```powershell
npm ci
npm run cf:preview
```

Run these commands under Node.js `22.19.0+`. On Windows, OpenNext may require WSL or Developer Mode because its packaging step creates symlinks; Cloudflare Workers Builds run on Linux and avoid that local Windows limitation.

Authenticate Wrangler once with `npx wrangler login`, then deploy with:

```powershell
npm run cf:deploy
```

Set the following in Cloudflare Workers Builds **before the build runs**:

- `BACKEND_URL=https://your-api-domain.example`
- `DATABASE_URL` and `DATABASE_NAME` if the Next route is used directly
- `AUTH_SECRET` with a strong random value

`BACKEND_URL` is needed at build time because the Next rewrite is compiled into the Worker. Store secrets with the Cloudflare dashboard or `npx wrangler secret put AUTH_SECRET`; do not commit them.

The generated Wrangler configuration is [wrangler.jsonc](./wrangler.jsonc), and the OpenNext configuration is [open-next.config.ts](./open-next.config.ts).

## 4. Configure the web environment

Copy `.env.example` to the web provider's environment settings and set:

- `DATABASE_URL` and `DATABASE_NAME` if the Next route is used directly
- `AUTH_SECRET` with a strong random value
- `BACKEND_URL=https://your-api-domain.example`

The Next rewrite sends `/api/backend/*` to `${BACKEND_URL}/api/*`. Do not leave the production value pointing at localhost when web and API are separate services.

## 5. Validate before launch

From `web-app/`:

```powershell
npm ci
npm run check
```

This runs the TypeScript gate, backend compilation, and the optimized Next.js production build. Start both services and verify:

```text
https://your-web-domain.example/
https://your-api-domain.example/api/health
```

## 6. CI

The repository includes a GitHub Actions workflow that runs the same `npm run check` gate on pushes and pull requests. Secrets are supplied by the deployment platform, never committed to the repository.

## API hosting note

The existing Express API is not uploaded by the frontend Worker. It still needs a Node-compatible service with PostgreSQL access, such as Cloudflare Workers after a separate Hyperdrive/Worker migration, or an external Node host. Once that API has a public HTTPS URL, set it as `BACKEND_URL` in Cloudflare Workers Builds.
