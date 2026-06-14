import { corsHeaders } from '../middleware/cors'

export function handleHealth(): Response {
  return new Response(
    JSON.stringify({ status: 'ok', service: 'nexamind-edge-collector', ts: Date.now() }),
    { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
  )
}
