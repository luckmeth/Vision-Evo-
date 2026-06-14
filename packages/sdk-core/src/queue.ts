import type { NexaMindEvent, QueuedEvent } from './types'

const MAX_QUEUE_SIZE = 500
const MAX_RETRIES = 3
const FLUSH_INTERVAL = 3000
const FLUSH_BATCH_SIZE = 50

export class EventQueue {
  private queue: QueuedEvent[] = []
  private flushTimer: ReturnType<typeof setInterval> | null = null
  private isFlushing = false

  constructor(
    private readonly endpoint: string,
    private readonly sdkKey: string,
    private readonly debug: boolean
  ) {}

  enqueue(event: NexaMindEvent): void {
    if (this.queue.length >= MAX_QUEUE_SIZE) {
      this.queue.shift()
    }
    this.queue.push({ event, retries: 0, enqueuedAt: Date.now() })
  }

  start(): void {
    this.flushTimer = setInterval(() => {
      void this.flush()
    }, FLUSH_INTERVAL)

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void this.flushSync()
      }
    })
  }

  stop(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer)
      this.flushTimer = null
    }
    void this.flush()
  }

  async flush(): Promise<void> {
    if (this.isFlushing || this.queue.length === 0) return
    this.isFlushing = true

    const batch = this.queue.splice(0, FLUSH_BATCH_SIZE)

    try {
      await this.send(batch.map((q) => q.event))
      if (this.debug) console.debug('[NexaMind] Flushed', batch.length, 'events')
    } catch (err) {
      const retryable = batch.filter((q) => q.retries < MAX_RETRIES)
      retryable.forEach((q) => q.retries++)
      this.queue.unshift(...retryable)
      if (this.debug) console.warn('[NexaMind] Flush failed, will retry', retryable.length, 'events', err)
    } finally {
      this.isFlushing = false
    }
  }

  private flushSync(): Promise<void> {
    if (this.queue.length === 0) return Promise.resolve()
    const batch = this.queue.splice(0)
    const payload = JSON.stringify({ events: batch.map((q) => q.event) })

    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        `${this.endpoint}/events`,
        new Blob([payload], { type: 'application/json' })
      )
      return Promise.resolve()
    }

    return this.send(batch.map((q) => q.event))
  }

  private async send(events: NexaMindEvent[]): Promise<void> {
    const res = await fetch(`${this.endpoint}/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SDK-Key': this.sdkKey,
      },
      body: JSON.stringify({ events }),
      keepalive: true,
    })

    if (!res.ok) throw new Error(`HTTP ${res.status}`)
  }

  get size(): number {
    return this.queue.length
  }
}
