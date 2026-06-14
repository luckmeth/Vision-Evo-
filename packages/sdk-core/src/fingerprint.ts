import type { DeviceInfo } from './types'

function getBrowser(): string {
  const ua = navigator.userAgent
  if (ua.includes('Firefox/')) return 'Firefox'
  if (ua.includes('Edg/')) return 'Edge'
  if (ua.includes('Chrome/')) return 'Chrome'
  if (ua.includes('Safari/')) return 'Safari'
  if (ua.includes('OPR/') || ua.includes('Opera/')) return 'Opera'
  return 'Unknown'
}

function getOS(): string {
  const ua = navigator.userAgent
  if (ua.includes('Win')) return 'Windows'
  if (ua.includes('Mac')) return 'macOS'
  if (ua.includes('Linux')) return 'Linux'
  if (ua.includes('Android')) return 'Android'
  if (ua.includes('iPhone') || ua.includes('iPad')) return 'iOS'
  return 'Unknown'
}

function getDeviceType(): DeviceInfo['deviceType'] {
  const w = window.innerWidth
  if (w < 768) return 'mobile'
  if (w < 1024) return 'tablet'
  return 'desktop'
}

function getConnectionType(): string {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string }
  }
  return nav.connection?.effectiveType ?? 'unknown'
}

export function getDeviceInfo(): DeviceInfo {
  return {
    screenWidth: screen.width,
    screenHeight: screen.height,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    deviceType: getDeviceType(),
    os: getOS(),
    browser: getBrowser(),
    language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    connectionType: getConnectionType(),
  }
}

export function generateSessionId(): string {
  const array = new Uint8Array(16)
  crypto.getRandomValues(array)
  return Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function getOrCreateSessionId(): string {
  const KEY = '__nm_sid'
  const EXPIRY_KEY = '__nm_sid_exp'
  const SESSION_DURATION = 30 * 60 * 1000 // 30 min

  const stored = sessionStorage.getItem(KEY)
  const expiry = sessionStorage.getItem(EXPIRY_KEY)

  if (stored && expiry && Date.now() < parseInt(expiry, 10)) {
    sessionStorage.setItem(EXPIRY_KEY, String(Date.now() + SESSION_DURATION))
    return stored
  }

  const id = generateSessionId()
  sessionStorage.setItem(KEY, id)
  sessionStorage.setItem(EXPIRY_KEY, String(Date.now() + SESSION_DURATION))
  return id
}
