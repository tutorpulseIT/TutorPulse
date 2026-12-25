import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL || 'http://localhost:4001'
    return [{ source: '/api/backend/:path*', destination: `${backendUrl.replace(/\/$/, '')}/api/:path*` }]
  }
}
export default nextConfig
