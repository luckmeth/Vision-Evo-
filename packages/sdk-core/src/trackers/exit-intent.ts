import type { ExitIntentEvent } from '../types'

export function createExitIntentTracker(
  sessionId: string,
  websiteId: string,
  onEvent: (event: ExitIntentEvent) => void
): () => void {
  const pageStartTime = Date.now()
  let maxScrollDepth = 0
  let lastInteractionTime = Date.now()
  let fired = false

  const trackInteraction = (): void => {
    lastInteractionTime = Date.now()
  }

  const trackScroll = (): void => {
    const docHeight = document.documentElement.scrollHeight - window.innerHeight
    if (docHeight > 0) {
      const depth = Math.round((window.scrollY / docHeight) * 100)
      if (depth > maxScrollDepth) maxScrollDepth = depth
    }
  }

  const onMouseLeave = (e: MouseEvent): void => {
    if (fired || e.clientY > 20) return
    fired = true

    onEvent({
      type: 'exit_intent',
      sessionId,
      websiteId,
      timestamp: Date.now(),
      url: window.location.href,
      referrer: document.referrer,
      properties: {
        timeOnPageMs: Date.now() - pageStartTime,
        scrollDepth: maxScrollDepth,
        lastInteractionMs: Date.now() - lastInteractionTime,
      },
    })

    setTimeout(() => {
      fired = false
    }, 10000)
  }

  document.addEventListener('mouseleave', onMouseLeave, { passive: true })
  document.addEventListener('click', trackInteraction, { passive: true })
  document.addEventListener('keydown', trackInteraction, { passive: true })
  window.addEventListener('scroll', trackScroll, { passive: true })

  return () => {
    document.removeEventListener('mouseleave', onMouseLeave)
    document.removeEventListener('click', trackInteraction)
    document.removeEventListener('keydown', trackInteraction)
    window.removeEventListener('scroll', trackScroll)
  }
}
