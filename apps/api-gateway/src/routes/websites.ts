import type { FastifyPluginAsync } from 'fastify'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { websites, evolutions, insights, recommendations, sessions, events, experiments, experimentResults } from '../db/schema'
import { analyzeWebsite } from '../analyzer'
import crypto from 'node:crypto'

export const websitesRoute: FastifyPluginAsync = async (app) => {
  // GET /api/v1/websites?orgId=xxx
  app.get<{ Querystring: { orgId: string } }>('/', async (req, reply) => {
    const { orgId } = req.query
    const result = await db.select().from(websites).where(eq(websites.orgId, orgId))
    return reply.send({ websites: result })
  })

  // POST /api/v1/websites
  app.post<{ Body: { orgId: string; name: string; domain: string } }>('/', async (req, reply) => {
    const { orgId, name, domain } = req.body
    const sdkKey = `nm_${crypto.randomBytes(24).toString('hex')}`

    const [website] = await db
      .insert(websites)
      .values({ orgId, name, domain, sdkKey })
      .returning()

    return reply.status(201).send({ website })
  })

  // GET /api/v1/websites/:id/health — computed health score
  app.get<{ Params: { id: string } }>('/:id/health', async (req, reply) => {
    const { id } = req.params
    const activeInsights = await db
      .select()
      .from(insights)
      .where(eq(insights.websiteId, id))

    // Simplified scoring — agents populate real scores
    const score = activeInsights.length > 0
      ? Math.max(20, 100 - activeInsights.length * 4)
      : 85

    return reply.send({
      websiteId: id,
      overallScore: score,
      categories: {
        ux: score,
        performance: score + 5,
        seo: score - 10,
        security: score + 10,
        accessibility: score - 15,
        conversion: score - 20,
      },
    })
  })

  // GET /api/v1/websites/:id/evolution
  app.get<{ Params: { id: string } }>('/:id/evolution', async (req, reply) => {
    const { id } = req.params
    const result = await db
      .select()
      .from(evolutions)
      .where(eq(evolutions.websiteId, id))
      .orderBy(evolutions.createdAt)
      .limit(50)

    return reply.send({ evolutions: result })
  })

  // PATCH /api/v1/websites/:id/mode
  app.patch<{
    Params: { id: string }
    Body: { mode: 'observer' | 'assisted' | 'autonomous' }
  }>('/:id/mode', async (req, reply) => {
    const [updated] = await db
      .update(websites)
      .set({ mode: req.body.mode })
      .where(eq(websites.id, req.params.id))
      .returning()

    return reply.send({ website: updated })
  })

  // PATCH /api/v1/websites/:id — update name/domain
  app.patch<{
    Params: { id: string }
    Body: { name?: string; domain?: string }
  }>('/:id', async (req, reply) => {
    const { name, domain } = req.body
    const updates: Record<string, string> = {}
    if (name) updates['name'] = name
    if (domain) updates['domain'] = domain
    if (Object.keys(updates).length === 0) {
      return reply.status(400).send({ error: 'name or domain required' })
    }
    const [updated] = await db
      .update(websites)
      .set(updates)
      .where(eq(websites.id, req.params.id))
      .returning()
    return reply.send({ website: updated })
  })

  // DELETE /api/v1/websites/:id/demo-data — remove seeded fake metrics
  app.delete<{ Params: { id: string } }>('/:id/demo-data', async (req, reply) => {
    const { id } = req.params
    await db.delete(events).where(eq(events.websiteId, id))
    await db.delete(sessions).where(eq(sessions.websiteId, id))
    await db.delete(evolutions).where(eq(evolutions.websiteId, id))
    const exps = await db.select({ id: experiments.id }).from(experiments).where(eq(experiments.websiteId, id))
    for (const e of exps) {
      await db.delete(experimentResults).where(eq(experimentResults.experimentId, e.id))
    }
    await db.delete(experiments).where(eq(experiments.websiteId, id))
    await db.delete(insights).where(eq(insights.websiteId, id))
    return reply.send({ ok: true })
  })

  // POST /api/v1/websites/:id/analyze — run a REAL analysis of the live site
  app.post<{ Params: { id: string } }>('/:id/analyze', async (req, reply) => {
    const { id } = req.params

    const website = await db.query.websites.findFirst({ where: eq(websites.id, id) })
    if (!website) return reply.status(404).send({ error: 'Website not found' })

    let result
    try {
      result = await analyzeWebsite(website.domain)
    } catch (e) {
      return reply.status(502).send({ error: `Could not fetch ${website.domain}: ${String(e)}` })
    }

    // Clear previous auto-generated insights so re-analysis is idempotent
    await db.delete(insights).where(eq(insights.websiteId, id))

    let stored = 0
    for (const ins of result.insights) {
      const [row] = await db.insert(insights).values({
        websiteId: id,
        agent: ins.agent,
        category: ins.category,
        title: ins.title,
        description: ins.description,
        impactScore: ins.impactScore,
        confidence: ins.confidence,
        canAutoFix: ins.canAutoFix,
      }).returning({ id: insights.id })

      if (ins.codePatch && row) {
        await db.insert(recommendations).values({
          insightId: row.id,
          type: 'code_patch',
          codePatch: ins.codePatch,
        })
      }
      stored++
    }

    return reply.send({
      ok: true,
      url: result.url,
      ttfbMs: result.ttfbMs,
      htmlKb: result.htmlKb,
      insightsGenerated: stored,
      signals: result.signals,
    })
  })
}
