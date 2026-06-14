import { handleEvents } from './handlers/events'
import { handleHealth } from './handlers/health'
import { corsHeaders, handleCors } from './middleware/cors'
import { rateLimit } from './middleware/rate-limit'
import { validateSdkKey } from './middleware/validate-key'

export interface Env {
  API_GATEWAY_URL: string
  ENVIRONMENT: string
  RATE_LIMIT_KV: KVNamespace
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return handleCors()
    }

    // Health check
    if (url.pathname === '/v1/health') {
      return handleHealth()
    }

    // Rate limit check
    const rateLimitResult = await rateLimit(request, env)
    if (rateLimitResult) return rateLimitResult

    // SDK key validation
    const sdkKey = request.headers.get('X-SDK-Key')
    if (!sdkKey) {
      return new Response(JSON.stringify({ error: 'Missing SDK key' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const keyValid = await validateSdkKey(sdkKey, env)
    if (!keyValid) {
      return new Response(JSON.stringify({ error: 'Invalid SDK key' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Route events
    if (url.pathname === '/v1/events' && request.method === 'POST') {
      return handleEvents(request, env, sdkKey)
    }

    return new Response('Not found', { status: 404, headers: corsHeaders })
  },
}
