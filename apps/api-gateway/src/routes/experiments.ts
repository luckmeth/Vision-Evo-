import type { FastifyPluginAsync } from 'fastify'
import { eq, desc } from 'drizzle-orm'
import { db } from '../db/client'
import { experiments, experimentAssignments, experimentResults } from '../db/schema'

// ── Statistical significance helpers ──────────────────────────────────────────

function zTestTwoProportions(p1: number, n1: number, p2: number, n2: number): number {
  if (n1 === 0 || n2 === 0) return 0
  const pPool = (p1 * n1 + p2 * n2) / (n1 + n2)
  const se = Math.sqrt(pPool * (1 - pPool) * (1 / n1 + 1 / n2))
  if (se === 0) return 0
  const z = Math.abs((p1 - p2) / se)
  return Math.min(1, 2 * (1 - normalCDF(z)))
}

function normalCDF(z: number): number {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911
  const t = 1 / (1 + p * Math.abs(z))
  const poly = ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t
  return 1 - poly * Math.exp(-z * z / 2)
}

function computeStats(results: Array<{ variantId: string; conversions: number; impressions: number }>) {
  const control = results[0]
  if (!control) return results.map((r) => ({ ...r, conversionRate: 0, lift: 0, pValue: null, significant: false }))

  const controlRate = control.impressions > 0 ? control.conversions / control.impressions : 0

  return results.map((r) => {
    const rate = r.impressions > 0 ? r.conversions / r.impressions : 0
    const lift = controlRate > 0 ? ((rate - controlRate) / controlRate) * 100 : 0
    const pValue = r.variantId !== control.variantId
      ? zTestTwoProportions(rate, r.impressions, controlRate, control.impressions)
      : null

    return {
      ...r,
      conversionRate: Math.round(rate * 10000) / 100,
      lift: Math.round(lift * 10) / 10,
      pValue: pValue !== null ? Math.round(pValue * 1000) / 1000 : null,
      significant: pValue !== null && pValue < 0.05,
    }
  })
}

// ── Route ─────────────────────────────────────────────────────────────────────

export const experimentsRoute: FastifyPluginAsync = async (app) => {
  // GET /api/v1/experiments?websiteId=xxx
  app.get<{ Querystring: { websiteId: string } }>('/', async (req, reply) => {
    const { websiteId } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const result = await db
      .select()
      .from(experiments)
      .where(eq(experiments.websiteId, websiteId))
      .orderBy(desc(experiments.createdAt))

    return reply.send({ experiments: result })
  })

  // GET /api/v1/experiments/:id — with results + stats
  app.get<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const exp = await db.query.experiments.findFirst({
      where: eq(experiments.id, req.params.id),
    })
    if (!exp) return reply.status(404).send({ error: 'Not found' })

    const rawResults = await db
      .select()
      .from(experimentResults)
      .where(eq(experimentResults.experimentId, req.params.id))

    const stats = computeStats(rawResults)
    return reply.send({ experiment: exp, results: stats })
  })

  // POST /api/v1/experiments — create
  app.post<{
    Body: {
      websiteId: string
      name: string
      description?: string
      variants: Array<{ id: string; name: string; weight: number }>
      trafficSplit?: number
      goalMetric?: string
    }
  }>('/', async (req, reply) => {
    const { websiteId, name, description, variants, trafficSplit = 1.0, goalMetric = 'conversion' } = req.body

    const [experiment] = await db
      .insert(experiments)
      .values({ websiteId, name, description, variants, trafficSplit, goalMetric })
      .returning()

    return reply.status(201).send({ experiment })
  })

  // POST /api/v1/experiments/:id/start
  app.post<{ Params: { id: string } }>('/:id/start', async (req, reply) => {
    const [exp] = await db
      .update(experiments)
      .set({ status: 'running', startedAt: new Date() })
      .where(eq(experiments.id, req.params.id))
      .returning()

    return reply.send({ experiment: exp })
  })

  // POST /api/v1/experiments/:id/pause
  app.post<{ Params: { id: string } }>('/:id/pause', async (req, reply) => {
    const [exp] = await db
      .update(experiments)
      .set({ status: 'paused' })
      .where(eq(experiments.id, req.params.id))
      .returning()

    return reply.send({ experiment: exp })
  })

  // POST /api/v1/experiments/:id/conclude
  app.post<{
    Params: { id: string }
    Body: { winnerId?: string }
  }>('/:id/conclude', async (req, reply) => {
    const { id } = req.params

    const rawResults = await db
      .select()
      .from(experimentResults)
      .where(eq(experimentResults.experimentId, id))

    const stats = computeStats(rawResults)
    const winner = req.body.winnerId
      ?? stats.filter((r) => r.significant && r.lift > 0)
           .sort((a, b) => b.lift - a.lift)[0]?.variantId

    const [exp] = await db
      .update(experiments)
      .set({ status: 'concluded', concludedAt: new Date(), winnerId: winner })
      .where(eq(experiments.id, id))
      .returning()

    if (winner) {
      await db
        .update(experimentResults)
        .set({ isWinner: true })
        .where(eq(experimentResults.variantId, winner))
    }

    return reply.send({ experiment: exp, winner })
  })

  // POST /api/v1/experiments/:id/assign — called by SDK to get variant
  app.post<{
    Params: { id: string }
    Body: { sessionId: string }
  }>('/:id/assign', async (req, reply) => {
    const { id } = req.params
    const { sessionId } = req.body

    const existing = await db.query.experimentAssignments.findFirst({
      where: eq(experimentAssignments.experimentId, id),
    })
    if (existing) return reply.send({ variantId: existing.variantId })

    const exp = await db.query.experiments.findFirst({
      where: eq(experiments.id, id),
    })
    if (!exp) return reply.status(404).send({ error: 'Experiment not found' })

    const rand = Math.random()
    let cumulative = 0
    let assignedVariant = exp.variants[0]?.id ?? 'control'

    for (const variant of exp.variants) {
      cumulative += variant.weight
      if (rand <= cumulative) {
        assignedVariant = variant.id
        break
      }
    }

    await db.insert(experimentAssignments).values({ experimentId: id, sessionId, variantId: assignedVariant })
    return reply.send({ variantId: assignedVariant })
  })

  // POST /api/v1/experiments/:id/convert — track conversion
  app.post<{
    Params: { id: string }
    Body: { variantId: string }
  }>('/:id/convert', async (req, reply) => {
    const { id } = req.params
    const { variantId } = req.body

    await db
      .insert(experimentResults)
      .values({ experimentId: id, variantId, conversions: 1, impressions: 1 })
      .onConflictDoUpdate({
        target: [experimentResults.experimentId, experimentResults.variantId],
        set: { conversions: experimentResults.conversions, updatedAt: new Date() },
      })

    return reply.send({ ok: true })
  })
}
