import type { FastifyPluginAsync } from 'fastify'
import { db } from '../db/client'
import { sql } from 'drizzle-orm'

export const healthRoute: FastifyPluginAsync = async (app) => {
  app.get('/', async (_req, reply) => {
    try {
      // Use a simple select that works with both PGlite and PostgreSQL
      await (db as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(sql`SELECT 1 as ok`)
      return reply.send({ status: 'ok', db: 'connected', ts: Date.now() })
    } catch (e) {
      // Try query() as fallback (PGlite exposes different API)
      try {
        const { organizations } = await import('../db/schema')
        await db.select({ id: organizations.id }).from(organizations).limit(1)
        return reply.send({ status: 'ok', db: 'connected', ts: Date.now() })
      } catch {
        app.log.error(e, 'DB health check failed')
        return reply.status(503).send({ status: 'degraded', db: 'disconnected', error: String(e) })
      }
    }
  })
}
