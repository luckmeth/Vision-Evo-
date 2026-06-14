import type { FastifyPluginAsync } from 'fastify'
import { eq, and, gte, sql, desc } from 'drizzle-orm'
import { db } from '../db/client'
import { events, sessions } from '../db/schema'

export const analyticsRoute: FastifyPluginAsync = async (app) => {

  // GET /api/v1/analytics/overview?websiteId=x&range=7d|30d|90d
  app.get<{ Querystring: { websiteId: string; range?: string } }>('/overview', async (req, reply) => {
    const { websiteId, range = '30d' } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30
    const since = new Date(Date.now() - days * 86400_000)

    const [stats] = await db
      .select({
        totalSessions: sql<number>`count(*)::int`,
        totalPageviews: sql<number>`sum(${sessions.pageviews})::int`,
        avgDurationMs:  sql<number>`avg(${sessions.durationMs})::int`,
      })
      .from(sessions)
      .where(and(eq(sessions.websiteId, websiteId), gte(sessions.createdAt, since)))

    // Conversion events (purchase type)
    const [convStats] = await db
      .select({ conversions: sql<number>`count(*)::int` })
      .from(events)
      .where(and(
        eq(events.websiteId, websiteId),
        eq(events.type, 'purchase'),
        gte(events.receivedAt, since),
      ))

    const totalSessions = stats?.totalSessions ?? 0
    const conversions = convStats?.conversions ?? 0
    const conversionRate = totalSessions > 0 ? (conversions / totalSessions) * 100 : 0

    return reply.send({
      range,
      totalSessions,
      totalPageviews: stats?.totalPageviews ?? 0,
      avgSessionMs: stats?.avgDurationMs ?? 0,
      conversionRate: Math.round(conversionRate * 100) / 100,
      conversions,
    })
  })

  // GET /api/v1/analytics/traffic?websiteId=x&range=30d
  app.get<{ Querystring: { websiteId: string; range?: string } }>('/traffic', async (req, reply) => {
    const { websiteId, range = '30d' } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30
    const since = new Date(Date.now() - days * 86400_000)

    const rows = await db
      .select({
        date: sql<string>`date_trunc('day', ${sessions.createdAt})::date::text`,
        sessionCount: sql<number>`count(*)::int`,
        pageviews: sql<number>`sum(${sessions.pageviews})::int`,
      })
      .from(sessions)
      .where(and(eq(sessions.websiteId, websiteId), gte(sessions.createdAt, since)))
      .groupBy(sql`date_trunc('day', ${sessions.createdAt})`)
      .orderBy(sql`date_trunc('day', ${sessions.createdAt})`)

    const convRows = await db
      .select({
        date: sql<string>`date_trunc('day', ${events.receivedAt})::date::text`,
        conversions: sql<number>`count(*)::int`,
      })
      .from(events)
      .where(and(
        eq(events.websiteId, websiteId),
        eq(events.type, 'purchase'),
        gte(events.receivedAt, since),
      ))
      .groupBy(sql`date_trunc('day', ${events.receivedAt})`)

    const convMap = new Map(convRows.map(r => [r.date, r.conversions]))

    return reply.send({
      traffic: rows.map(r => ({
        date: r.date,
        sessions: r.sessionCount,
        pageviews: r.pageviews ?? 0,
        conversions: convMap.get(r.date) ?? 0,
      })),
    })
  })

  // GET /api/v1/analytics/pages?websiteId=x&range=30d
  app.get<{ Querystring: { websiteId: string; range?: string } }>('/pages', async (req, reply) => {
    const { websiteId, range = '30d' } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30
    const since = new Date(Date.now() - days * 86400_000)

    // Use the url column directly (not from properties jsonb)
    const rows = await db
      .select({
        url:       events.url,
        pageviews: sql<number>`count(*)::int`,
      })
      .from(events)
      .where(and(
        eq(events.websiteId, websiteId),
        eq(events.type, 'pageview'),
        gte(events.receivedAt, since),
      ))
      .groupBy(events.url)
      .orderBy(desc(sql`count(*)`))
      .limit(20)

    return reply.send({ pages: rows.filter(r => r.url) })
  })

  // GET /api/v1/analytics/devices?websiteId=x
  app.get<{ Querystring: { websiteId: string } }>('/devices', async (req, reply) => {
    const { websiteId } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const rows = await db
      .select({
        deviceType: sql<string>`${sessions.device}->>'type'`,
        count: sql<number>`count(*)::int`,
      })
      .from(sessions)
      .where(eq(sessions.websiteId, websiteId))
      .groupBy(sql`${sessions.device}->>'type'`)

    const total = rows.reduce((s, r) => s + r.count, 0)
    return reply.send({
      devices: rows.map(r => ({
        type: r.deviceType || 'unknown',
        count: r.count,
        pct: total > 0 ? Math.round((r.count / total) * 100) : 0,
      })),
    })
  })
}
