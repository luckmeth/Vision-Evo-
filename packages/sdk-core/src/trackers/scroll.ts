import type { ScrollEvent } from '../types'

export function createScrollTracker(
  sessionId: string,
  websiteId: string,
  onEvent: (event: ScrollEvent) => void
): () => void {
  let maxDepth = 0
  let lastY = window.scrollY
  let ticking = false

  const handler = (): void => {
    if (ticking) return
    ticking = true

    requestAnimationFrame(() => {
      const currentY = window.scrollY
      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      const depth = docHeight > 0 ? Math.round((currentY / docHeight) * 100) : 0
      const direction = currentY > lastY ? 'down' : 'up'

      if (depth > maxDepth) maxDepth = depth

      onEvent({
        type: 'scroll',
        sessionId,
        websiteId,
        timestamp: Date.now(),
        url: window.location.href,
        referrer: document.referrer,
        properties: { depth, maxDepth, direction },
      })

      lastY = currentY
      ticking = false
    })
  }

  window.addEventListener('scroll', handler, { passive: true })
  return () => window.removeEventListener('scroll', handler)
}
