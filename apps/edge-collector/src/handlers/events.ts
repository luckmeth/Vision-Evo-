import type { Env } from '../worker'
import { corsHeaders } from '../middleware/cors'
import { stripPii } from '../utils/pii'

export async function handleEvents(
  request: Request,
  env: Env,
  sdkKey: string
): Promise<Response> {
  let body: unknown

  try {
    body = await request.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }

  const payload = body as { events?: unknown[] }
  if (!Array.isArray(payload?.events)) {
    return new Response(JSON.stringify({ error: 'events array required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }

  if (payload.events.length > 100) {
    return new Response(JSON.stringify({ error: 'Max 100 events per batch' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }

  const enrichedEvents = payload.events.map((event) => ({
    ...(stripPii(event) as object),
    websiteId: sdkKey,
    receivedAt: Date.now(),
    ip: null, // never store IP
    geo: {
      country: request.cf?.country ?? null,
      region: request.cf?.region ?? null,
      city: request.cf?.city ?? null,
      timezone: request.cf?.timezone ?? null,
    },
  }))

  // Forward to API gateway (non-blocking via waitUntil would be ideal in real deployment)
  const forwardResult = await fetch(`${env.API_GATEWAY_URL}/internal/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Key': env.API_GATEWAY_URL,
    },
    body: JSON.stringify({ events: enrichedEvents }),
  }).catch(() => null)

  if (!forwardResult?.ok) {
    // Still return 200 to SDK — data loss is handled server-side
    console.error('[edge-collector] Failed to forward events to gateway')
  }

  return new Response(JSON.stringify({ ok: true, received: enrichedEvents.length }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  })
}
