import type { FastifyPluginAsync } from 'fastify'
import { eq, and, gte, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { events } from '../db/schema'

export interface HeatmapPoint {
  x: number
  y: number
  value: number
  type: 'click' | 'scroll' | 'move'
}

export interface ScrollBand {
  depthPct: number
  sessions: number
  pct: number
}

export const heatmapsRoute: FastifyPluginAsync = async (app) => {
  // GET /api/v1/heatmaps/clicks?websiteId=xxx&url=xxx&days=7
  app.get<{
    Querystring: { websiteId: string; url?: string; days?: string }
  }>('/clicks', async (req, reply) => {
    const { websiteId, url, days = '7' } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const since = new Date(Date.now() - parseInt(days, 10) * 86400_000)

    const conditions = [
      eq(events.websiteId, websiteId),
      eq(events.type, 'click'),
      gte(events.receivedAt, since),
    ]
    if (url) conditions.push(eq(events.url, url))

    const clickEvents = await db
      .select({
        properties: events.properties,
      })
      .from(events)
      .where(and(...conditions))
      .limit(5000)

    const points: HeatmapPoint[] = clickEvents
      .filter((e) => e.properties && typeof e.properties === 'object')
      .map((e) => {
        const props = e.properties as Record<string, unknown>
        return {
          x: Number(props['x'] ?? 0),
          y: Number(props['y'] ?? 0),
          value: 1,
          type: 'click' as const,
        }
      })
      .filter((p) => p.x > 0 && p.y > 0)

    // Aggregate nearby points (grid: 10px cells)
    const grid = new Map<string, HeatmapPoint>()
    for (const p of points) {
      const gx = Math.floor(p.x / 10) * 10
      const gy = Math.floor(p.y / 10) * 10
      const key = `${gx}:${gy}`
      const existing = grid.get(key)
      if (existing) {
        existing.value++
      } else {
        grid.set(key, { x: gx, y: gy, value: 1, type: 'click' })
      }
    }

    return reply.send({
      points: Array.from(grid.values()),
      totalClicks: points.length,
      url: url ?? 'all',
      days: parseInt(days, 10),
    })
  })

  // GET /api/v1/heatmaps/scroll?websiteId=xxx&url=xxx&days=7
  app.get<{
    Querystring: { websiteId: string; url?: string; days?: string }
  }>('/scroll', async (req, reply) => {
    const { websiteId, url, days = '7' } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const since = new Date(Date.now() - parseInt(days, 10) * 86400_000)

    const conditions = [
      eq(events.websiteId, websiteId),
      eq(events.type, 'scroll'),
      gte(events.receivedAt, since),
    ]
    if (url) conditions.push(eq(events.url, url))

    const scrollEvents = await db
      .select({ properties: events.properties })
      .from(events)
      .where(and(...conditions))
      .limit(10000)

    // Build scroll depth distribution
    const depthCounts = new Array<number>(101).fill(0)
    let total = 0

    for (const e of scrollEvents) {
      const props = e.properties as Record<string, unknown> | null
      const depth = Number(props?.['maxDepth'] ?? props?.['depth'] ?? 0)
      if (depth >= 0 && depth <= 100) {
        // All depths up to this point were "seen"
        for (let d = 0; d <= depth; d++) {
          depthCounts[d]++
        }
        total++
      }
    }

    const maxSessions = depthCounts[0] || 1
    const bands: ScrollBand[] = depthCounts.map((count, depth) => ({
      depthPct: depth,
      sessions: count,
      pct: Math.round((count / maxSessions) * 100),
    }))

    // Return every 5% for charting
    return reply.send({
      bands: bands.filter((_, i) => i % 5 === 0),
      totalSessions: total,
      avgScrollDepth: total > 0
        ? Math.round(
            scrollEvents.reduce((sum, e) => {
              const props = e.properties as Record<string, unknown> | null
              return sum + Number(props?.['maxDepth'] ?? 0)
            }, 0) / total
          )
        : 0,
    })
  })

  // GET /api/v1/heatmaps/pages?websiteId=xxx&days=7 — top pages by traffic
  app.get<{
    Querystring: { websiteId: string; days?: string }
  }>('/pages', async (req, reply) => {
    const { websiteId, days = '7' } = req.query
    if (!websiteId) return reply.status(400).send({ error: 'websiteId required' })

    const since = new Date(Date.now() - parseInt(days, 10) * 86400_000)

    const pages = await db
      .select({
        url: events.url,
        pageviews: sql<number>`count(*)::int`,
      })
      .from(events)
      .where(
        and(
          eq(events.websiteId, websiteId),
          eq(events.type, 'pageview'),
          gte(events.receivedAt, since)
        )
      )
      .groupBy(events.url)
      .orderBy(sql`count(*) desc`)
      .limit(20)

    return reply.send({ pages })
  })
}
