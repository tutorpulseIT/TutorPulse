# OneonDigital web app

Responsive Next.js App Router frontend with PostgreSQL-backed registration and login.

## Run locally

```powershell
cd web-app
npm install
Copy-Item .env.example .env.local
# Apply db/schema.sql to your PostgreSQL database.
npm run dev
```

Set `DATABASE_URL`, a strong `AUTH_SECRET`, and `BACKEND_URL` in `.env.local`. `BACKEND_URL` is the deployed Express API origin (for example, `https://api.example.com`); it defaults to `http://localhost:4001` for local development. Accounts use bcrypt-hashed passwords and a signed, HTTP-only seven-day session cookie. Users can register as Student, Parent, or Teacher and sign in through the backend API.
