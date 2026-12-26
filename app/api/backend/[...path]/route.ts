import { withDatabase } from '../../../../server/db'
import { ApiError, Context, Router } from '../../../../server/http'
import { sessionUser } from '../../../../server/auth'
import { accountRoutes } from '../../../../server/routes/account'
import { adminRoutes } from '../../../../server/routes/admin'
import { familyRoutes } from '../../../../server/routes/family'
import { fileRoutes } from '../../../../server/routes/files'
import { publicRoutes } from '../../../../server/routes/public'
import { studentRoutes } from '../../../../server/routes/student'
import { teacherRoutes } from '../../../../server/routes/teacher'

export const dynamic = 'force-dynamic'

const router = new Router()
for (const register of [publicRoutes, accountRoutes, fileRoutes, studentRoutes, teacherRoutes, familyRoutes, adminRoutes]) register(router)

const failure = (status: number, error: string, fields?: Record<string, string>) => Response.json({ error, fields }, { status, headers: { 'cache-control': 'no-store' } })

function checkOrigin(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (origin && new URL(origin).host !== host) throw new ApiError(403, 'This request came from another site.')
}

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  try {
    const { route, params: routeParams } = router.match(request.method, path)
    if (request.method !== 'GET') checkOrigin(request)
    return await withDatabase(async () => {
      const user = await sessionUser(request)
      if (route.access !== 'public' && !user) throw new ApiError(401, 'Please sign in to continue.')
      if (Array.isArray(route.access) && !route.access.includes(user!.role)) throw new ApiError(403, 'You do not have permission to do that.')
      const headers = new Headers({ 'cache-control': 'no-store' })
      const result = await route.handler(new Context(request, routeParams, new URL(request.url).searchParams, user, headers))
      return result instanceof Response ? result : Response.json(result, { headers })
    })
  } catch (error) {
    if (error instanceof ApiError) return failure(error.status, error.message, error.fields)
    const code = (error as { code?: string }).code
    if (code === '22P02') return failure(404, 'Not found.')
    if (code === '23503') return failure(409, 'Something this depends on was changed or removed. Reload the page and try again.')
    console.error('api error', request.method, path.join('/'), code ?? '', error instanceof Error ? error.message : 'unknown')
    if (code && /^(ECONN|ENOTFOUND|ETIMEDOUT|08|57P|28)/.test(code)) return failure(503, 'The service is temporarily unavailable. Please try again shortly.')
    return failure(500, 'Something went wrong. Please try again.')
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
