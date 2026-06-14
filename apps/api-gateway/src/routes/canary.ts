/**
 * Canary Deployment Engine
 *
 * Manages staged traffic ramp: 1% → 10% → 50% → 100%
 * Monitors KPIs at each stage and auto-rolls back if degradation detected.
 */

import type { FastifyPluginAsync } from 'fastify'
import { eq, desc } from 'drizzle-orm'
import { db } from '../db/client'
import { evolutions, websites } from '../db/schema'

const RAMP_STAGES = [1, 10, 50, 100] // % traffic at each stage
const STAGE_DURATION_MS = 30 * 60 * 1000 // 30 min per stage in production

interface CanaryDeployment {
  id: string
  websiteId: string
  evolutionId: string
  currentStage: number // index into RAMP_STAGES
  currentPercent: number
  status: 'ramping' | 'completed' | 'rolled_back'
  kpiBaseline: Record<string, number>
  kpiCurrent: Record<string, number>
  startedAt: string
  updatedAt: string
}

// In-memory store for dev; production uses Redis
const deployments = new Map<string, CanaryDeployment>()

function checkKpiDegradation(
  baseline: Record<string, number>,
  current: Record<string, number>,
  threshold = 0.05, // 5% degradation triggers rollback
): { degraded: boolean; metric?: string; change?: number } {
  for (const [metric, baseValue] of Object.entries(baseline)) {
    const curValue = current[metric]
    if (curValue === undefined) continue

    // For error rates, bounce rates — higher is worse
    const worseMetrics = ['error_rate', 'bounce_rate', 'lcp_ms', 'cls', 'fid_ms']
    const isWorseMetric = worseMetrics.includes(metric)

    const change = (curValue - baseValue) / baseValue
    const degraded = isWorseMetric ? change > threshold : change < -threshold

    if (degraded) {
      return { degraded: true, metric, change }
    }
  }
  return { degraded: false }
}

export const canaryRoute: FastifyPluginAsync = async (app) => {
  // POST /api/v1/canary — start a canary deployment
  app.post<{
    Body: {
      websiteId: string
      evolutionId: string
      kpiBaseline: Record<string, number>
    }
  }>('/', async (req, reply) => {
    const { websiteId, evolutionId, kpiBaseline } = req.body

    const id = `canary_${Date.now()}`
    const deployment: CanaryDeployment = {
      id,
      websiteId,
      evolutionId,
      currentStage: 0,
      currentPercent: RAMP_STAGES[0] ?? 1,
      status: 'ramping',
      kpiBaseline,
      kpiCurrent: {},
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    deployments.set(id, deployment)

    // Update evolution record with canary status
    await db
      .update(evolutions)
      .set({ autoApplied: false })
      .where(eq(evolutions.id, evolutionId))

    app.log.info(`Canary deployment ${id} started at ${RAMP_STAGES[0]}%`)
    return reply.status(201).send({ canary: deployment })
  })

  // GET /api/v1/canary/:id — status
  app.get<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const deployment = deployments.get(req.params.id)
    if (!deployment) return reply.status(404).send({ error: 'Not found' })
    return reply.send({ canary: deployment })
  })

  // GET /api/v1/canary?websiteId=xxx — list active deployments
  app.get<{ Querystring: { websiteId: string } }>('/', async (req, reply) => {
    const { websiteId } = req.query
    const active = Array.from(deployments.values()).filter(
      (d) => d.websiteId === websiteId && d.status === 'ramping',
    )
    return reply.send({ deployments: active })
  })

  // POST /api/v1/canary/:id/advance — move to next stage after KPI check
  app.post<{
    Params: { id: string }
    Body: { kpiCurrent: Record<string, number> }
  }>('/:id/advance', async (req, reply) => {
    const deployment = deployments.get(req.params.id)
    if (!deployment) return reply.status(404).send({ error: 'Not found' })
    if (deployment.status !== 'ramping') {
      return reply.status(400).send({ error: `Deployment is ${deployment.status}` })
    }

    deployment.kpiCurrent = req.body.kpiCurrent
    deployment.updatedAt = new Date().toISOString()

    // KPI degradation check
    const { degraded, metric, change } = checkKpiDegradation(
      deployment.kpiBaseline,
      deployment.kpiCurrent,
    )

    if (degraded) {
      deployment.status = 'rolled_back'
      deployments.set(req.params.id, deployment)
      app.log.warn(`Canary ${req.params.id} rolled back: ${metric} degraded by ${((change ?? 0) * 100).toFixed(1)}%`)
      return reply.send({
        canary: deployment,
        action: 'rolled_back',
        reason: `${metric} degraded by ${((change ?? 0) * 100).toFixed(1)}%`,
      })
    }

    // Advance to next stage
    const nextStageIndex = deployment.currentStage + 1
    if (nextStageIndex >= RAMP_STAGES.length) {
      deployment.status = 'completed'
      deployment.currentPercent = 100
    } else {
      deployment.currentStage = nextStageIndex
      deployment.currentPercent = RAMP_STAGES[nextStageIndex] ?? 100
    }

    deployments.set(req.params.id, deployment)
    app.log.info(`Canary ${req.params.id} advanced to ${deployment.currentPercent}%`)

    return reply.send({
      canary: deployment,
      action: deployment.status === 'completed' ? 'completed' : 'advanced',
    })
  })

  // POST /api/v1/canary/:id/rollback — manual rollback
  app.post<{ Params: { id: string }; Body: { reason?: string } }>(
    '/:id/rollback',
    async (req, reply) => {
      const deployment = deployments.get(req.params.id)
      if (!deployment) return reply.status(404).send({ error: 'Not found' })

      deployment.status = 'rolled_back'
      deployment.updatedAt = new Date().toISOString()
      deployments.set(req.params.id, deployment)

      app.log.info(`Canary ${req.params.id} manually rolled back: ${req.body.reason ?? 'no reason given'}`)
      return reply.send({ canary: deployment, action: 'rolled_back' })
    },
  )
}
