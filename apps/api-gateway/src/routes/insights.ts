import type { FastifyPluginAsync } from 'fastify'
import { eq, and, desc } from 'drizzle-orm'
import { db } from '../db/client'
import { insights, modelFeedback, recommendations, evolutions } from '../db/schema'

export const insightsRoute: FastifyPluginAsync = async (app) => {
  // GET /api/v1/insights?websiteId=xxx
  app.get<{ Querystring: { websiteId: string; status?: string } }>('/', async (req, reply) => {
    const { websiteId, status } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const conditions = status
      ? and(eq(insights.websiteId, websiteId), eq(insights.status, status as 'active'))
      : eq(insights.websiteId, websiteId)

    const result = await db
      .select()
      .from(insights)
      .where(conditions)
      .orderBy(desc(insights.impactScore))
      .limit(50)

    return reply.send({ insights: result })
  })

  // GET /api/v1/insights/:id — single insight with recommendations
  app.get<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const { id } = req.params
    const insight = await db.query.insights.findFirst({
      where: eq(insights.id, id),
    })
    if (!insight) return reply.status(404).send({ error: 'Not found' })

    const recs = await db
      .select()
      .from(recommendations)
      .where(eq(recommendations.insightId, id))

    return reply.send({ insight, recommendations: recs })
  })

  // POST /api/v1/insights/:id/approve
  app.post<{ Params: { id: string } }>('/:id/approve', async (req, reply) => {
    const { id } = req.params
    await db
      .update(insights)
      .set({ status: 'approved', updatedAt: new Date() })
      .where(eq(insights.id, id))

    return reply.send({ ok: true })
  })

  // POST /api/v1/insights/:id/dismiss
  app.post<{ Params: { id: string } }>('/:id/dismiss', async (req, reply) => {
    const { id } = req.params
    await db
      .update(insights)
      .set({ status: 'dismissed', updatedAt: new Date() })
      .where(eq(insights.id, id))

    return reply.send({ ok: true })
  })

  // POST /api/v1/insights/:id/apply — mark deployed + record a real evolution
  app.post<{ Params: { id: string } }>('/:id/apply', async (req, reply) => {
    const { id } = req.params

    const insight = await db.query.insights.findFirst({ where: eq(insights.id, id) })
    if (!insight) return reply.status(404).send({ error: 'Not found' })

    const recs = await db
      .select()
      .from(recommendations)
      .where(eq(recommendations.insightId, id))
    const patch = recs.find((r) => r.codePatch)?.codePatch ?? null

    await db
      .update(insights)
      .set({ status: 'deployed', updatedAt: new Date() })
      .where(eq(insights.id, id))

    if (patch) {
      await db
        .update(recommendations)
        .set({ approvedAt: new Date(), deployedAt: new Date() })
        .where(eq(recommendations.insightId, id))
    }

    const [evolution] = await db
      .insert(evolutions)
      .values({
        websiteId: insight.websiteId,
        changeType: insight.category,
        title: insight.title,
        description: insight.description,
        afterSnapshot: patch ?? undefined,
        impact: { confidence: `${Math.round(insight.confidence * 100)}%`, impact: `${Math.round(insight.impactScore * 100)}%` },
        status: 'deployed',
        autoApplied: false,
        canaryPct: 100,
      })
      .returning()

    return reply.send({ ok: true, evolution })
  })

  // POST /api/v1/insights/:id/feedback
  app.post<{
    Params: { id: string }
    Body: { feedback: 'positive' | 'negative'; reason?: string }
  }>('/:id/feedback', async (req, reply) => {
    const { id } = req.params
    const { feedback, reason } = req.body

    await db.insert(modelFeedback).values({
      insightId: id,
      feedback,
      reason,
    })

    return reply.send({ ok: true })
  })
}
