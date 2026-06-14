import type { FastifyPluginAsync } from 'fastify'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { events, websites } from '../db/schema'

export const eventsRoute: FastifyPluginAsync = async (app) => {
  // Direct SDK event ingestion (fallback if edge worker is not deployed)
  app.post<{ Body: { events: unknown[] } }>('/', {
    config: { rateLimit: { max: 500, timeWindow: '1 minute' } },
  }, async (req, reply) => {
    const sdkKey = req.headers['x-sdk-key'] as string
    if (!sdkKey) return reply.status(401).send({ error: 'Missing SDK key' })

    const website = await db.query.websites.findFirst({
      where: eq(websites.sdkKey, sdkKey),
      columns: { id: true },
    })
    if (!website) return reply.status(403).send({ error: 'Invalid SDK key' })

    const { events: incoming } = req.body
    if (!Array.isArray(incoming)) return reply.status(400).send({ error: 'events array required' })

    const rows = incoming.slice(0, 100).map((e) => {
      const ev = e as Record<string, unknown>
      return {
        websiteId: website.id,
        sessionId: (ev['sessionId'] as string | undefined) ?? 'unknown',
        type: (ev['type'] as string | undefined) ?? 'unknown',
        url: (ev['url'] as string | undefined) ?? '',
        properties: ev['properties'] as Record<string, unknown> | undefined,
      }
    })

    await db.insert(events).values(rows)
    return reply.send({ ok: true, received: rows.length })
  })
}
