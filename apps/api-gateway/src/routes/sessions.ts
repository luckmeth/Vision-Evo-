import type { FastifyPluginAsync } from 'fastify'
import { eq, and, gte, desc, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { sessions, events } from '../db/schema'

export const sessionsRoute: FastifyPluginAsync = async (app) => {
  // GET /api/v1/sessions?websiteId=xxx&days=7&limit=20
  app.get<{
    Querystring: {
      websiteId: string
      days?: string
      limit?: string
      deviceType?: string
    }
  }>('/', async (req, reply) => {
    const { websiteId, days = '7', limit = '20', deviceType } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const since = new Date(Date.now() - parseInt(days, 10) * 86400_000)

    const result = await db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.websiteId, websiteId),
          gte(sessions.createdAt, since)
        )
      )
      .orderBy(desc(sessions.createdAt))
      .limit(Math.min(parseInt(limit, 10), 100))

    return reply.send({ sessions: result })
  })

  // GET /api/v1/sessions/:sessionId — session detail + events
  app.get<{ Params: { sessionId: string }; Querystring: { websiteId: string } }>(
    '/:sessionId',
    async (req, reply) => {
      const { sessionId } = req.params
      const { websiteId } = req.query

      const sessionEvents = await db
        .select()
        .from(events)
        .where(
          and(
            eq(events.websiteId, websiteId),
            eq(events.sessionId, sessionId)
          )
        )
        .orderBy(events.receivedAt)
        .limit(1000)

      const session = await db.query.sessions.findFirst({
        where: and(
          eq(sessions.websiteId, websiteId),
          eq(sessions.sessionId, sessionId)
        ),
      })

      return reply.send({ session, events: sessionEvents })
    }
  )

  // POST /api/v1/sessions/replay — store session replay chunk
  app.post<{
    Body: {
      sessionId: string
      websiteId: string
      chunkIndex: number
      events: unknown[]
      startedAt: number
      endedAt: number
    }
  }>('/replay', {
    config: { rateLimit: { max: 200, timeWindow: '1 minute' } },
  }, async (req, reply) => {
    const { sessionId, websiteId, chunkIndex, events: replayEvents, startedAt, endedAt } = req.body

    // Store as a special event type for replay reconstruction
    await db.insert(events).values({
      websiteId,
      sessionId,
      type: 'replay_chunk',
      url: '',
      properties: {
        chunkIndex,
        events: replayEvents,
        startedAt,
        endedAt,
        eventCount: replayEvents.length,
      },
    })

    return reply.send({ ok: true, stored: replayEvents.length })
  })

  // GET /api/v1/sessions/:sessionId/replay — reconstruct full session replay
  app.get<{
    Params: { sessionId: string }
    Querystring: { websiteId: string }
  }>('/:sessionId/replay', async (req, reply) => {
    const { sessionId } = req.params
    const { websiteId } = req.query

    const chunks = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.websiteId, websiteId),
          eq(events.sessionId, sessionId),
          eq(events.type, 'replay_chunk')
        )
      )
      .orderBy(events.receivedAt)

    // Sort chunks and flatten events
    const sorted = chunks.sort((a, b) => {
      const ai = (a.properties as Record<string, unknown>)?.['chunkIndex'] as number ?? 0
      const bi = (b.properties as Record<string, unknown>)?.['chunkIndex'] as number ?? 0
      return ai - bi
    })

    const allEvents = sorted.flatMap((c) => {
      const props = c.properties as Record<string, unknown>
      return (props?.['events'] as unknown[]) ?? []
    })

    return reply.send({ events: allEvents, chunkCount: chunks.length })
  })

  // GET /api/v1/sessions/funnels — funnel analysis
  app.get<{
    Querystring: {
      websiteId: string
      steps: string  // comma-separated URL patterns
      days?: string
    }
  }>('/funnels/analyze', async (req, reply) => {
    const { websiteId, steps, days = '30' } = req.query
    if (!websiteId || !steps) return reply.status(400).send({ error: 'websiteId and steps required' })

    const stepPatterns = steps.split(',').map((s) => s.trim())
    const since = new Date(Date.now() - parseInt(days, 10) * 86400_000)

    // Get all pageview events for this website
    const pageviews = await db
      .select({
        sessionId: events.sessionId,
        url: events.url,
        receivedAt: events.receivedAt,
      })
      .from(events)
      .where(
        and(
          eq(events.websiteId, websiteId),
          eq(events.type, 'pageview'),
          gte(events.receivedAt, since)
        )
      )
      .orderBy(events.receivedAt)
      .limit(50000)

    // Group by session and find funnel progression
    const sessionViews = new Map<string, string[]>()
    for (const pv of pageviews) {
      const existing = sessionViews.get(pv.sessionId) ?? []
      existing.push(pv.url)
      sessionViews.set(pv.sessionId, existing)
    }

    // Count sessions reaching each step
    const stepCounts = stepPatterns.map((pattern) => ({
      step: pattern,
      sessions: 0,
    }))

    for (const urls of sessionViews.values()) {
      let lastMatchedStep = -1
      for (let i = 0; i < stepPatterns.length; i++) {
        const pattern = stepPatterns[i]
        const stepIdx = urls.findIndex(
          (url, idx) => idx > lastMatchedStep && url.includes(pattern ?? '')
        )
        if (stepIdx >= 0) {
          stepCounts[i]!.sessions++
          lastMatchedStep = stepIdx
        } else {
          break
        }
      }
    }

    const funnelSteps = stepCounts.map((s, i) => ({
      ...s,
      dropoffPct: i > 0 && stepCounts[i - 1]!.sessions > 0
        ? Math.round((1 - s.sessions / stepCounts[i - 1]!.sessions) * 100)
        : 0,
      conversionPct: stepCounts[0]!.sessions > 0
        ? Math.round((s.sessions / stepCounts[0]!.sessions) * 100)
        : 0,
    }))

    return reply.send({
      funnel: funnelSteps,
      totalSessions: sessionViews.size,
      overallConversionPct: funnelSteps[funnelSteps.length - 1]?.conversionPct ?? 0,
    })
  })
}
