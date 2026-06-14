import type { ClickEvent, NexaMindConfig } from '../types'

const RAGE_CLICK_THRESHOLD = 3
const RAGE_CLICK_WINDOW = 500
const DEAD_CLICK_TIMEOUT = 750

function getTargetSelector(el: Element): string {
  const parts: string[] = []
  let current: Element | null = el

  while (current && current !== document.body && parts.length < 4) {
    let selector = current.tagName.toLowerCase()
    if (current.id) {
      selector += `#${current.id}`
      parts.unshift(selector)
      break
    }
    if (current.className) {
      const classes = Array.from(current.classList)
        .filter((c) => !c.startsWith('_') && c.length < 30)
        .slice(0, 2)
        .join('.')
      if (classes) selector += `.${classes}`
    }
    parts.unshift(selector)
    current = current.parentElement
  }

  return parts.join(' > ').slice(0, 200)
}

function getElementText(el: Element): string {
  const text =
    (el as HTMLElement).innerText ||
    (el as HTMLInputElement).value ||
    el.getAttribute('aria-label') ||
    el.getAttribute('title') ||
    ''
  return text.trim().slice(0, 100)
}

export function createClickTracker(
  config: NexaMindConfig,
  sessionId: string,
  websiteId: string,
  onEvent: (event: ClickEvent) => void
): () => void {
  const clickTimes: number[] = []
  let pendingDeadClick: ReturnType<typeof setTimeout> | null = null
  let lastClickEvent: ClickEvent | null = null

  const handler = (e: MouseEvent): void => {
    const target = e.target as Element
    if (!target) return

    if (config.ignoredSelectors?.some((sel) => target.closest(sel))) return

    const now = Date.now()
    clickTimes.push(now)

    const recent = clickTimes.filter((t) => now - t < RAGE_CLICK_WINDOW)
    const isRageClick = recent.length >= RAGE_CLICK_THRESHOLD

    const event: ClickEvent = {
      type: isRageClick ? 'rage_click' : 'click',
      sessionId,
      websiteId,
      timestamp: now,
      url: window.location.href,
      referrer: document.referrer,
      properties: {
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        target: getTargetSelector(target),
        text: getElementText(target),
        isRageClick,
        isDeadClick: false,
      },
    }

    if (pendingDeadClick) clearTimeout(pendingDeadClick)
    lastClickEvent = event

    pendingDeadClick = setTimeout(() => {
      if (lastClickEvent && !lastClickEvent.properties.isRageClick) {
        onEvent({
          ...lastClickEvent,
          type: 'dead_click',
          properties: { ...lastClickEvent.properties, isDeadClick: true },
        })
      }
    }, DEAD_CLICK_TIMEOUT)

    onEvent(event)
  }

  document.addEventListener('click', handler, { passive: true })

  return () => {
    document.removeEventListener('click', handler)
    if (pendingDeadClick) clearTimeout(pendingDeadClick)
  }
}
