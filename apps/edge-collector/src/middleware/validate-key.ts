import type { Env } from '../worker'

const KEY_CACHE = new Map<string, { valid: boolean; cachedAt: number }>()
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

export async function validateSdkKey(sdkKey: string, env: Env): Promise<boolean> {
  const cached = KEY_CACHE.get(sdkKey)
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL) {
    return cached.valid
  }

  try {
    const res = await fetch(`${env.API_GATEWAY_URL}/internal/validate-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sdkKey }),
    })
    const valid = res.ok
    KEY_CACHE.set(sdkKey, { valid, cachedAt: Date.now() })
    return valid
  } catch {
    // Allow through on validation service failure to avoid blocking data collection
    return true
  }
}
