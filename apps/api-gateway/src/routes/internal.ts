import type { FastifyPluginAsync } from 'fastify'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { websites, events, insights, recommendations } from '../db/schema'

export const internalRoute: FastifyPluginAsync = async (app) => {
  // SDK key validation — called by edge-collector
  app.post<{ Body: { sdkKey: string } }>('/validate-key', async (req, reply) => {
    const { sdkKey } = req.body
    if (!sdkKey) return reply.status(400).send({ valid: false })

    const website = await db.query.websites.findFirst({
      where: eq(websites.sdkKey, sdkKey),
      columns: { id: true },
    })

    return reply.send({ valid: !!website })
  })

  // Event ingestion from edge-collector
  app.post<{ Body: { events: unknown[] } }>('/events', async (req, reply) => {
    const { events: incomingEvents } = req.body
    if (!Array.isArray(incomingEvents) || incomingEvents.length === 0) {
      return reply.status(400).send({ error: 'events array required' })
    }

    const rows = incomingEvents.map((e) => {
      const ev = e as Record<string, unknown>
      return {
        websiteId: ev['websiteId'] as string,
        sessionId: ev['sessionId'] as string,
        type: ev['type'] as string,
        url: (ev['url'] as string | undefined) ?? '',
        properties: ev['properties'] as Record<string, unknown> | undefined,
      }
    })

    // Batch insert — ignore conflicts
    await db.insert(events).values(rows).onConflictDoNothing()

    return reply.send({ ok: true, inserted: rows.length })
  })

  // Bulk insight ingestion from agent orchestrator
  app.post<{
    Body: {
      insights: Array<{
        websiteId: string
        agent: string
        category: string
        title: string
        description: string
        impactScore: number
        confidence: number
        canAutoFix: boolean
        codePatch?: string
        metadata?: Record<string, unknown>
      }>
    }
  }>('/insights/bulk', async (req, reply) => {
    const { insights: incoming } = req.body
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return reply.status(400).send({ error: 'insights array required' })
    }

    const inserted: string[] = []

    for (const raw of incoming) {
      const [insight] = await db
        .insert(insights)
        .values({
          websiteId: raw.websiteId,
          agent: raw.agent,
          category: raw.category,
          title: raw.title,
          description: raw.description,
          impactScore: raw.impactScore,
          confidence: raw.confidence,
          canAutoFix: raw.canAutoFix,
        })
        .returning({ id: insights.id })

      if (raw.codePatch && insight) {
        await db.insert(recommendations).values({
          insightId: insight.id,
          type: 'code_patch',
          codePatch: raw.codePatch,
        })
      }

      if (insight) inserted.push(insight.id)
    }

    return reply.send({ ok: true, inserted: inserted.length })
  })
}
