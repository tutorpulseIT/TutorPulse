import { AsyncLocalStorage } from 'node:async_hooks'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { Pool, type PoolClient, type PoolConfig, type QueryResultRow } from 'pg'

declare global { var tutorPulsePool: Pool | undefined }

type Executor = Pool | PoolClient
const scope = new AsyncLocalStorage<{ executor: Executor; pool: Pool; inTransaction: boolean }>()

function workerContext() {
  if (typeof navigator === 'undefined' || navigator.userAgent !== 'Cloudflare-Workers') return null
  return getCloudflareContext()
}

function poolConfig(hyperdrive?: string): PoolConfig {
  if (hyperdrive) return { connectionString: hyperdrive, max: 4 }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured.')
  const url = new URL(process.env.DATABASE_URL)
  if (process.env.DATABASE_NAME) url.pathname = `/${process.env.DATABASE_NAME}`
  return {
    connectionString: url.toString(),
    max: 10,
    connectionTimeoutMillis: 10_000,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: process.env.DATABASE_SSL_ALLOW_SELF_SIGNED !== 'true' } : undefined,
  }
}

function createPool(config: PoolConfig) {
  const pool = new Pool(config)
  pool.on('error', error => console.error('database pool error', (error as { code?: string }).code ?? error.name))
  return pool
}

// Workers cannot share sockets between requests, so each request gets its own pool there (Hyperdrive does the real pooling).
export async function withDatabase<T>(work: () => Promise<T>): Promise<T> {
  const worker = workerContext()
  if (worker) {
    const pool = createPool(poolConfig(worker.env.HYPERDRIVE?.connectionString))
    try { return await scope.run({ executor: pool, pool, inTransaction: false }, work) }
    finally { worker.ctx.waitUntil(pool.end()) }
  }
  const pool = globalThis.tutorPulsePool ??= createPool(poolConfig())
  return scope.run({ executor: pool, pool, inTransaction: false }, work)
}

function current() {
  const store = scope.getStore()
  if (!store) throw new Error('Database used outside withDatabase().')
  return store
}

export async function rows<T extends QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await current().executor.query<T>(sql, params)).rows
}
export async function one<T extends QueryResultRow>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await rows<T>(sql, params))[0] ?? null
}
export async function run(sql: string, params: unknown[] = []): Promise<number> {
  return (await current().executor.query(sql, params)).rowCount ?? 0
}

// Nested calls join the outer transaction.
export async function transaction<T>(work: () => Promise<T>): Promise<T> {
  const store = current()
  if (store.inTransaction) return work()
  const client = await store.pool.connect()
  let failure: Error | undefined
  try {
    await client.query('BEGIN')
    const result = await scope.run({ ...store, executor: client, inTransaction: true }, work)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(rollbackError => { failure = rollbackError as Error })
    throw error
  } finally { client.release(failure) }
}
