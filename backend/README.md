# Tutor Pulse API

Express API for Tutor Pulse. It supports demo mode locally and switches to real providers when credentials are configured.

## Local workflow

```powershell
cd backend
Copy-Item .env.example .env
# Set DATABASE_URL, DATABASE_NAME, and JWT_SECRET in .env.
npm install
npm run dev
```

When `backend/.env` is absent during local development, the API falls back to
`web-app/.env.local`. This keeps the frontend and backend on the same database
while you are setting up the project. Use `backend/.env` for deployment.

The API is available at `http://localhost:4001`.

### Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Student | maya@tutorpulse.school | Student@123 |
| Parent | alex@tutorpulse.school | Parent@123 |
| Teacher | olivia@tutorpulse.school | Teacher@123 |
| Admin | admin@tutorpulse.school | Admin@123 |

## Production providers

- PostgreSQL: set `DATABASE_URL` and apply [`sql/schema.sql`](./sql/schema.sql).
- Stripe: set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and success/cancel URLs.
- Daily: set `DAILY_API_KEY` to create real rooms.
- S3-compatible storage: set endpoint, bucket, and access credentials for presigned uploads.
- Expo: set `EXPO_ACCESS_TOKEN` and send valid Expo push tokens to the notification endpoint.

Without a provider credential, the API returns an explicit demo response and does not pretend that a real payment, meeting room, upload, or notification was created.
