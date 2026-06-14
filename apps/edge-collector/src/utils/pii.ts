const PII_KEYS = new Set([
  'email',
  'name',
  'firstName',
  'lastName',
  'phone',
  'address',
  'ssn',
  'creditCard',
  'password',
  'token',
  'userId',
])

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const PHONE_PATTERN = /(\+?1[-.\s]?)?\(?[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}/g

function redactString(value: string): string {
  return value
    .replace(EMAIL_PATTERN, '[email]')
    .replace(PHONE_PATTERN, '[phone]')
}

export function stripPii(obj: unknown): unknown {
  if (typeof obj === 'string') return redactString(obj)
  if (typeof obj !== 'object' || obj === null) return obj
  if (Array.isArray(obj)) return obj.map(stripPii)

  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (PII_KEYS.has(key)) {
      result[key] = '[redacted]'
    } else {
      result[key] = stripPii(value)
    }
  }
  return result
}
