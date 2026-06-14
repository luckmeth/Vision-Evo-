/**
 * Session recorder using rrweb for DOM snapshot capture.
 * Chunks recordings and sends to storage endpoint.
 * Sensitive inputs are masked by default.
 */

export interface RecorderConfig {
  endpoint: string
  sdkKey: string
  sessionId: string
  websiteId: string
  maskAllInputs?: boolean
  blockSelector?: string
  samplingRate?: number
}

export interface RecordingChunk {
  sessionId: string
  websiteId: string
  chunkIndex: number
  events: unknown[]
  startedAt: number
  endedAt: number
}

export async function createSessionRecorder(config: RecorderConfig): Promise<() => void> {
  // Dynamically import rrweb to keep initial bundle size small
  const rrweb = await import('rrweb').catch(() => null)
  if (!rrweb) {
    console.warn('[NexaMind] rrweb not available — session recording disabled')
    return () => undefined
  }

  const events: unknown[] = []
  const CHUNK_SIZE = 100
  const CHUNK_INTERVAL = 10_000
  let chunkIndex = 0
  let chunkStartTime = Date.now()
  let flushTimer: ReturnType<typeof setInterval> | null = null

  const flush = async (): Promise<void> => {
    if (events.length === 0) return

    const chunk: RecordingChunk = {
      sessionId: config.sessionId,
      websiteId: config.websiteId,
      chunkIndex: chunkIndex++,
      events: events.splice(0),
      startedAt: chunkStartTime,
      endedAt: Date.now(),
    }

    chunkStartTime = Date.now()

    // Use sendBeacon for reliability on page unload
    const payload = JSON.stringify(chunk)
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        `${config.endpoint}/replay`,
        new Blob([payload], { type: 'application/json' })
      )
    } else {
      void fetch(`${config.endpoint}/replay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SDK-Key': config.sdkKey,
        },
        body: payload,
        keepalive: true,
      }).catch(() => null)
    }
  }

  const stopRecording = rrweb.record({
    emit: (event: unknown) => {
      // Apply sampling rate
      if (config.samplingRate && Math.random() > config.samplingRate) return

      events.push(event)

      // Flush on chunk size threshold
      if (events.length >= CHUNK_SIZE) {
        void flush()
      }
    },
    maskAllInputs: config.maskAllInputs ?? true,
    maskInputOptions: {
      password: true,
      email: true,
      tel: true,
      number: false,
      text: false,
    },
    blockSelector: config.blockSelector ?? '[data-nm-block]',
    slimDOMOptions: {
      script: true,
      comment: true,
      headFavicon: true,
      headWhitespace: true,
      headMetaSocial: true,
      headMetaRobots: true,
      headMetaHttpEquiv: true,
      headMetaVerification: true,
    },
    recordCanvas: false,
    checkoutEveryNms: 30_000,
    checkoutEveryNth: 200,
  })

  flushTimer = setInterval(() => void flush(), CHUNK_INTERVAL)

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
  })

  return () => {
    stopRecording?.()
    if (flushTimer) clearInterval(flushTimer)
    void flush()
  }
}
