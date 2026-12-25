# Tutor Pulse deployment checklist

Tutor Pulse runs on Cloudflare Workers through the OpenNext adapter. The core API routes are implemented in `app/api/backend/[...path]/route.ts` and use Cloudflare D1.

Cloudflare's current recommendation is Workers for full-stack Next.js applications. This project uses the OpenNext adapter because it preserves the existing Next.js application. Cloudflare Pages static hosting is not sufficient for the current route handlers and server runtime.

The Cloudflare toolchain requires Node.js `22.19.0` or newer. The required version is recorded in [.nvmrc](./.nvmrc) and `package.json`.

## 1. Provision Cloudflare D1

Create the `tutorpulse-db` D1 database and apply [db/d1-schema.sql](./db/d1-schema.sql). Set its database ID in [wrangler.jsonc](./wrangler.jsonc).

The legacy Express implementation remains in `backend/` for reference and for integrations that may later need a Node-compatible host.

## 2. Configure the Cloudflare Worker

Set `AUTH_SECRET` as a production secret in the Worker settings. The D1 binding is declared in [wrangler.jsonc](./wrangler.jsonc).

Deploy with:

```powershell
npm ci
npm run cf:preview
```

Run these commands under Node.js `22.19.0+`. On Windows, OpenNext may require WSL or Developer Mode because its packaging step creates symlinks; Cloudflare Workers Builds run on Linux and avoid that local Windows limitation.

Authenticate Wrangler once with `npx wrangler login`, then deploy with:

```powershell
npm run cf:deploy
```

Store `AUTH_SECRET` with the Cloudflare dashboard or `npx wrangler secret put AUTH_SECRET`; do not commit it.

The generated Wrangler configuration is [wrangler.jsonc](./wrangler.jsonc), and the OpenNext configuration is [open-next.config.ts](./open-next.config.ts).

## 3. Validate before launch

From `web-app/`:

```powershell
npm ci
npm run check
```

This runs the TypeScript gate, backend compilation, and the optimized Next.js production build. Start both services and verify:

```text
https://your-web-domain.example/
https://your-web-domain.example/api/backend/health
```

## 4. CI

The repository includes a GitHub Actions workflow that runs the same `npm run check` gate on pushes and pull requests. Secrets are supplied by the deployment platform, never committed to the repository.

The existing Express API is not required for the core Cloudflare deployment. Razorpay/Stripe, Daily, S3-compatible storage, Expo notifications, and Resend remain optional integrations to configure later.
