export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-SDK-Key',
  'Access-Control-Max-Age': '86400',
}

export function handleCors(): Response {
  return new Response(null, { status: 204, headers: corsHeaders })
}
