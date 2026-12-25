declare global {
  interface CloudflareEnv {
    TUTORPULSE_DB?: D1Database
    AUTH_SECRET?: string
  }
}

export {}
