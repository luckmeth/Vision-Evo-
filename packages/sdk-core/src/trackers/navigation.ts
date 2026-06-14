/**
 * Navigation path tracker — reconstructs user journeys through the site.
 * Detects funnel stages, back-navigation, and dead-end pages.
 */

export interface NavigationStep {
  url: string
  title: string
  enteredAt: number
  exitedAt?: number
  durationMs?: number
  scrollDepthPct: number
  clickCount: number
  exitType?: 'navigate' | 'back' | 'close' | 'external'
}

export interface NavigationPath {
  sessionId: string
  websiteId: string
  steps: NavigationStep[]
  totalDurationMs: number
  funnelStage: string
}

export class NavigationTracker {
  private path: NavigationStep[] = []
  private currentStep: NavigationStep | null = null
  private scrollDepth = 0
  private clickCount = 0

  constructor(
    private readonly sessionId: string,
    private readonly websiteId: string,
    private readonly onPathUpdate: (path: NavigationPath) => void
  ) {
    this.startStep()
  }

  private startStep(): void {
    this.scrollDepth = 0
    this.clickCount = 0

    this.currentStep = {
      url: window.location.href,
      title: document.title,
      enteredAt: Date.now(),
      scrollDepthPct: 0,
      clickCount: 0,
    }
  }

  private endStep(exitType: NavigationStep['exitType'] = 'navigate'): void {
    if (!this.currentStep) return

    const now = Date.now()
    this.currentStep.exitedAt = now
    this.currentStep.durationMs = now - this.currentStep.enteredAt
    this.currentStep.scrollDepthPct = this.scrollDepth
    this.currentStep.clickCount = this.clickCount
    this.currentStep.exitType = exitType

    this.path.push({ ...this.currentStep })

    // Keep last 30 steps
    if (this.path.length > 30) this.path.shift()

    this.onPathUpdate(this.buildPath())
  }

  navigated(): void {
    this.endStep('navigate')
    this.startStep()
  }

  updateScroll(depth: number): void {
    if (depth > this.scrollDepth) this.scrollDepth = depth
  }

  recordClick(): void {
    this.clickCount++
  }

  destroy(): void {
    this.endStep('close')
  }

  private buildPath(): NavigationPath {
    return {
      sessionId: this.sessionId,
      websiteId: this.websiteId,
      steps: [...this.path],
      totalDurationMs: this.path.reduce((sum, s) => sum + (s.durationMs ?? 0), 0),
      funnelStage: this.detectFunnelStage(),
    }
  }

  private detectFunnelStage(): string {
    const urls = this.path.map((s) => s.url.toLowerCase())
    const last = urls[urls.length - 1] ?? ''

    if (last.includes('checkout') || last.includes('payment')) return 'checkout'
    if (last.includes('cart') || last.includes('basket')) return 'cart'
    if (last.includes('pricing') || last.includes('plans')) return 'pricing'
    if (last.includes('signup') || last.includes('register')) return 'signup'
    if (last.includes('login') || last.includes('signin')) return 'login'
    if (this.path.length === 1) return 'landing'
    return 'browsing'
  }

  getPath(): NavigationPath {
    return this.buildPath()
  }
}
