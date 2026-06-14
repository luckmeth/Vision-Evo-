import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

const connectionString = process.env['DATABASE_URL']

// Use PGlite (embedded) when no DATABASE_URL is set or pglite:// prefix used
const usePGlite = !connectionString || connectionString.startsWith('pglite://')

let _db: ReturnType<typeof drizzlePg<typeof schema>>

async function initPGlite() {
  const { createPGliteClient } = await import('./pglite-client')
  const pgliteDb = await createPGliteClient()
  return pgliteDb as unknown as ReturnType<typeof drizzlePg<typeof schema>>
}

// Synchronous init for real PostgreSQL
function initPostgres() {
  const url = connectionString!
  const sql = postgres(url, { max: 20, idle_timeout: 20, connect_timeout: 10 })
  return drizzlePg(sql, { schema })
}

// Lazy singleton
export async function getDb() {
  if (_db) return _db
  if (usePGlite) {
    console.log('📦 Using PGlite embedded database (no DATABASE_URL configured)')
    _db = await initPGlite()
  } else {
    _db = initPostgres()
  }
  return _db
}

// Synchronous proxy for backwards compat (routes import `db` directly)
// This works because Drizzle queries are async anyway — the proxy
// forwards method calls to the resolved db after first init.
export const db = new Proxy({} as ReturnType<typeof drizzlePg<typeof schema>>, {
  get(_target, prop) {
    if (!_db) {
      // Trigger async init on first use (routes call await db.select()...)
      throw new Error(
        'Database not initialized. Call initDb() in server bootstrap before using db.'
      )
    }
    const val = (_db as unknown as Record<string, unknown>)[prop as string]
    return typeof val === 'function' ? (val as Function).bind(_db) : val
  },
})

export async function initDb() {
  _db = await getDb()
  return _db
}

export type DB = ReturnType<typeof drizzlePg<typeof schema>>
