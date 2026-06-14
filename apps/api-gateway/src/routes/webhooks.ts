/**
 * Webhook Delivery Service
 *
 * Pushes NexaMind events to external integrations:
 *   - Slack (incoming webhooks)
 *   - Linear (issue creation)
 *   - Jira (task creation)
 *   - Zapier (custom webhook)
 *   - Generic HTTP
 *
 * Supports HMAC signature verification for security.
 */

import type { FastifyPluginAsync } from 'fastify'
import { eq, and } from 'drizzle-orm'
import { db } from '../db/client'
import { websites } from '../db/schema'
import crypto from 'node:crypto'

type WebhookProvider = 'slack' | 'linear' | 'jira' | 'zapier' | 'generic'
type WebhookEvent = 'insight.created' | 'insight.approved' | 'experiment.concluded' | 'evolution.deployed' | 'canary.rolled_back'

interface WebhookConfig {
  id: string
  websiteId: string
  name: string
  provider: WebhookProvider
  url: string
  secret?: string
  events: WebhookEvent[]
  enabled: boolean
  createdAt: string
}

// In-memory webhook registry (production: persisted to DB)
const webhookRegistry = new Map<string, WebhookConfig[]>()

function buildSlackPayload(event: WebhookEvent, data: Record<string, unknown>): object {
  const colors: Record<string, string> = {
    'insight.created': '#6366F1',
    'insight.approved': '#10B981',
    'experiment.concluded': '#3B82F6',
    'evolution.deployed': '#8B5CF6',
    'canary.rolled_back': '#EF4444',
  }

  const titles: Record<WebhookEvent, string> = {
    'insight.created': '🔍 New AI Insight',
    'insight.approved': '✅ Insight Approved',
    'experiment.concluded': '🏆 Experiment Concluded',
    'evolution.deployed': '🚀 Change Deployed',
    'canary.rolled_back': '⚠️ Canary Rolled Back',
  }

  return {
    attachments: [{
      color: colors[event] ?? '#6366F1',
      title: titles[event] ?? event,
      text: (data['title'] as string | undefined) ?? (data['name'] as string | undefined) ?? '',
      fields: [
        data['impactScore'] && { title: 'Impact', value: `${Math.round((data['impactScore'] as number) * 100)}%`, short: true },
        data['confidence'] && { title: 'Confidence', value: `${Math.round((data['confidence'] as number) * 100)}%`, short: true },
      ].filter(Boolean),
      footer: 'NexaMind Intelligence',
      ts: Math.floor(Date.now() / 1000),
    }],
  }
}

function buildLinearPayload(event: WebhookEvent, data: Record<string, unknown>): object {
  const priorityMap: Record<string, number> = {
    'insight.created': 2,
    'canary.rolled_back': 1,
    'experiment.concluded': 3,
  }

  return {
    query: `
      mutation CreateIssue($title: String!, $description: String!, $priority: Int) {
        issueCreate(input: { title: $title, description: $description, priority: $priority }) {
          issue { id identifier url }
        }
      }
    `,
    variables: {
      title: `[NexaMind] ${(data['title'] as string | undefined) ?? event}`,
      description: data['description'] as string | undefined ?? '',
      priority: priorityMap[event] ?? 2,
    },
  }
}

async function deliverWebhook(
  config: WebhookConfig,
  event: WebhookEvent,
  data: Record<string, unknown>,
): Promise<{ success: boolean; statusCode?: number; error?: string }> {
  let payload: object

  switch (config.provider) {
    case 'slack':
      payload = buildSlackPayload(event, data)
      break
    case 'linear':
      payload = buildLinearPayload(event, data)
      break
    default:
      payload = { event, data, timestamp: new Date().toISOString(), source: 'nexamind' }
  }

  const body = JSON.stringify(payload)

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'NexaMind-Webhooks/1.0',
    'X-NexaMind-Event': event,
  }

  // HMAC signature for verification
  if (config.secret) {
    const sig = crypto.createHmac('sha256', config.secret).update(body).digest('hex')
    headers['X-NexaMind-Signature'] = `sha256=${sig}`
  }

  try {
    const resp = await fetch(config.url, { method: 'POST', headers, body })
    return { success: resp.ok, statusCode: resp.status }
  } catch (err) {
    return { success: false, error: String(err) }
  }
}

export const webhooksRoute: FastifyPluginAsync = async (app) => {
  // GET /api/v1/webhooks?websiteId=xxx
  app.get<{ Querystring: { websiteId: string } }>('/', async (req, reply) => {
    const { websiteId } = req.query
    const configs = webhookRegistry.get(websiteId) ?? []
    return reply.send({ webhooks: configs })
  })

  // POST /api/v1/webhooks — register a webhook
  app.post<{
    Body: {
      websiteId: string
      name: string
      provider: WebhookProvider
      url: string
      secret?: string
      events: WebhookEvent[]
    }
  }>('/', async (req, reply) => {
    const { websiteId, name, provider, url, secret, events } = req.body

    const config: WebhookConfig = {
      id: `wh_${crypto.randomBytes(12).toString('hex')}`,
      websiteId,
      name,
      provider,
      url,
      secret,
      events,
      enabled: true,
      createdAt: new Date().toISOString(),
    }

    const existing = webhookRegistry.get(websiteId) ?? []
    webhookRegistry.set(websiteId, [...existing, config])

    return reply.status(201).send({ webhook: config })
  })

  // DELETE /api/v1/webhooks/:id
  app.delete<{ Params: { id: string }; Querystring: { websiteId: string } }>(
    '/:id',
    async (req, reply) => {
      const { websiteId } = req.query
      const existing = webhookRegistry.get(websiteId) ?? []
      webhookRegistry.set(
        websiteId,
        existing.filter((w) => w.id !== req.params.id),
      )
      return reply.send({ ok: true })
    },
  )

  // POST /api/v1/webhooks/test — send a test event
  app.post<{
    Body: { webhookId: string; websiteId: string }
  }>('/test', async (req, reply) => {
    const { webhookId, websiteId } = req.body
    const configs = webhookRegistry.get(websiteId) ?? []
    const config = configs.find((w) => w.id === webhookId)
    if (!config) return reply.status(404).send({ error: 'Webhook not found' })

    const result = await deliverWebhook(config, 'insight.created', {
      title: 'Test insight from NexaMind',
      description: 'This is a test webhook delivery.',
      impactScore: 0.8,
      confidence: 0.95,
    })

    return reply.send({ ok: result.success, delivery: result })
  })

  // POST /api/v1/webhooks/dispatch — internal: dispatch event to all matching webhooks
  app.post<{
    Body: {
      websiteId: string
      event: WebhookEvent
      data: Record<string, unknown>
    }
  }>('/dispatch', async (req, reply) => {
    const { websiteId, event, data } = req.body
    const configs = (webhookRegistry.get(websiteId) ?? []).filter(
      (w) => w.enabled && w.events.includes(event),
    )

    const results = await Promise.allSettled(
      configs.map((c) => deliverWebhook(c, event, data)),
    )

    return reply.send({
      ok: true,
      dispatched: configs.length,
      results: results.map((r, i) => ({
        webhookId: configs[i]?.id,
        ...(r.status === 'fulfilled' ? r.value : { success: false, error: String(r.reason) }),
      })),
    })
  })
}
