import type { MouseMoveEvent } from '../types'

const SAMPLE_RATE_MS = 50

export function createMouseMoveTracker(
  sessionId: string,
  websiteId: string,
  onEvent: (event: MouseMoveEvent) => void
): () => void {
  let lastX = 0
  let lastY = 0
  let lastTime = 0

  const handler = (e: MouseEvent): void => {
    const now = Date.now()
    if (now - lastTime < SAMPLE_RATE_MS) return

    const dt = (now - lastTime) / 1000 || 1
    const velocityX = Math.round((e.clientX - lastX) / dt)
    const velocityY = Math.round((e.clientY - lastY) / dt)

    onEvent({
      type: 'mousemove',
      sessionId,
      websiteId,
      timestamp: now,
      url: window.location.href,
      referrer: document.referrer,
      properties: {
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        velocityX,
        velocityY,
      },
    })

    lastX = e.clientX
    lastY = e.clientY
    lastTime = now
  }

  document.addEventListener('mousemove', handler, { passive: true })
  return () => document.removeEventListener('mousemove', handler)
}
