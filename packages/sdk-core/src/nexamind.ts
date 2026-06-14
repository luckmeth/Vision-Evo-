import { getDeviceInfo, getOrCreateSessionId } from './fingerprint'
import { EventQueue } from './queue'
import { createClickTracker } from './trackers/click'
import { createExitIntentTracker } from './trackers/exit-intent'
import { createFormTracker } from './trackers/form'
import { createMouseMoveTracker } from './trackers/mousemove'
import { createScrollTracker } from './trackers/scroll'
import { NavigationTracker } from './trackers/navigation'
import { createSessionRecorder } from './trackers/session-recorder'
import type { BaseEvent, NexaMindConfig, NexaMindEvent, SessionInfo } from './types'

const DEFAULT_ENDPOINT = 'https://ingest.nexamind.io/v1'

export class NexaMind {
  private config: Required<NexaMindConfig>
  private queue: EventQueue
  private session: SessionInfo
  private cleanupFns: Array<() => void> = []
  private navTracker: NavigationTracker | null = null
  private initialized = false

  constructor(config: NexaMindConfig) {
    this.config = {
      endpoint: DEFAULT_ENDPOINT,
      mode: 'observer',
      debug: false,
      trackMouseMove: false,
      sampleRate: 1.0,
      privacyMode: false,
      ignoredSelectors: ['[data-nm-ignore]', 'input[type="password"]'],
      onEvent: () => undefined,
      sessionReplay: false,
      ...config,
    }

    this.session = {
      id: getOrCreateSessionId(),
      startedAt: Date.now(),
      lastActivityAt: Date.now(),
      pageviews: 0,
      events: 0,
      device: getDeviceInfo(),
    }

    this.queue = new EventQueue(this.config.endpoint, this.config.sdkKey, this.config.debug)
  }

  init(): void {
    if (this.initialized) return
    if (Math.random() > this.config.sampleRate) return

    this.initialized = true
    this.queue.start()

    this.track({
      type: 'session_start',
      sessionId: this.session.id,
      websiteId: this.config.sdkKey,
      timestamp: this.session.startedAt,
      url: window.location.href,
      referrer: document.referrer,
      properties: { device: this.session.device },
    })

    this.trackPageview()
    this.attachTrackers()

    if (this.config.debug) {
      console.debug('[NexaMind] Initialized', {
        sessionId: this.session.id,
        mode: this.config.mode,
        replay: this.config.sessionReplay,
      })
    }
  }

  track(event: { type: string; properties?: Record<string, unknown> } & Partial<BaseEvent>): void {
    const fullEvent: NexaMindEvent = {
      sessionId: this.session.id,
      websiteId: this.config.sdkKey,
      timestamp: Date.now(),
      url: window.location.href,
      referrer: document.referrer,
      ...event,
    } as unknown as NexaMindEvent

    this.session.events++
    this.session.lastActivityAt = Date.now()
    this.config.onEvent(fullEvent)
    this.queue.enqueue(fullEvent)
  }

  trackPageview(): void {
    this.session.pageviews++

    // Notify navigation tracker of SPA route change
    if (this.navTracker && this.session.pageviews > 1) {
      this.navTracker.navigated()
    }

    this.track({
      type: 'pageview',
      properties: {
        title: document.title,
        path: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash,
        pageviews: this.session.pageviews,
      },
    })
  }

  identify(_userId: string, _traits: Record<string, unknown> = {}): void {
    if (this.config.debug) console.debug('[NexaMind] identify() — routed to server')
  }

  destroy(): void {
    this.navTracker?.destroy()
    this.cleanupFns.forEach((fn) => fn())
    this.cleanupFns = []
    this.queue.stop()
    this.initialized = false
  }

  getSession(): SessionInfo {
    return { ...this.session }
  }

  getNavigationPath() {
    return this.navTracker?.getPath() ?? null
  }

  private attachTrackers(): void {
    const { id: sessionId } = this.session
    const websiteId = this.config.sdkKey

    // Navigation path tracker
    this.navTracker = new NavigationTracker(sessionId, websiteId, (path) => {
      this.track({
        type: 'custom',
        properties: { eventName: 'navigation_path', ...path },
      })
    })

    // Click tracker — also notifies navigation tracker
    this.cleanupFns.push(
      createClickTracker(this.config, sessionId, websiteId, (e) => {
        this.navTracker?.recordClick()
        this.track(e)
      })
    )

    // Scroll tracker — also notifies navigation tracker
    this.cleanupFns.push(
      createScrollTracker(sessionId, websiteId, (e) => {
        this.navTracker?.updateScroll(e.properties.depth)
        this.track(e)
      })
    )

    this.cleanupFns.push(
      createFormTracker(sessionId, websiteId, (e) => this.track(e))
    )
    this.cleanupFns.push(
      createExitIntentTracker(sessionId, websiteId, (e) => this.track(e))
    )

    if (this.config.trackMouseMove) {
      this.cleanupFns.push(
        createMouseMoveTracker(sessionId, websiteId, (e) => this.track(e))
      )
    }

    // Session replay (opt-in)
    if (this.config.sessionReplay) {
      void createSessionRecorder({
        endpoint: this.config.endpoint,
        sdkKey: this.config.sdkKey,
        sessionId,
        websiteId,
        maskAllInputs: this.config.privacyMode,
        samplingRate: this.config.sampleRate,
      }).then((stop) => {
        this.cleanupFns.push(stop)
      })
    }

    // SPA navigation interception
    const originalPush = history.pushState.bind(history)
    history.pushState = (...args) => {
      originalPush(...args)
      this.trackPageview()
    }
    window.addEventListener('popstate', () => this.trackPageview())
  }
}
