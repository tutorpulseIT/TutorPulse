import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The PostgreSQL driver loads this package only on Cloudflare, so file tracing on Node misses it.
  serverExternalPackages: ['pg', 'pg-cloudflare'],
  outputFileTracingIncludes: { '/api/backend/**': ['./node_modules/pg-cloudflare/**'] },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'SAMEORIGIN' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ] }]
  },
}
export default nextConfig
