import type { Env } from '../worker'
import { corsHeaders } from './cors'

const WINDOW_MS = 60_000
const MAX_REQUESTS = 300

export async function rateLimit(request: Request, env: Env): Promise<Response | null> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const key = `rl:${ip}`

  const current = await env.RATE_LIMIT_KV.get(key)
  const count = current ? parseInt(current, 10) : 0

  if (count >= MAX_REQUESTS) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '60',
        ...corsHeaders,
      },
    })
  }

  await env.RATE_LIMIT_KV.put(key, String(count + 1), {
    expirationTtl: Math.ceil(WINDOW_MS / 1000),
  })

  return null
}
