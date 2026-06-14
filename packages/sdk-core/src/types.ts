export type EventType =
  | 'pageview'
  | 'click'
  | 'scroll'
  | 'mousemove'
  | 'rage_click'
  | 'dead_click'
  | 'form_start'
  | 'form_field_blur'
  | 'form_abandon'
  | 'form_submit'
  | 'exit_intent'
  | 'session_start'
  | 'session_end'
  | 'custom'

export interface BaseEvent {
  type: EventType
  sessionId: string
  websiteId: string
  timestamp: number
  url: string
  referrer: string
  properties: Record<string, unknown>
}

export interface ClickEvent extends BaseEvent {
  type: 'click' | 'rage_click' | 'dead_click'
  properties: {
    x: number
    y: number
    target: string
    text: string
    isRageClick: boolean
    isDeadClick: boolean
  }
}

export interface ScrollEvent extends BaseEvent {
  type: 'scroll'
  properties: {
    depth: number
    maxDepth: number
    direction: 'up' | 'down'
  }
}

export interface MouseMoveEvent extends BaseEvent {
  type: 'mousemove'
  properties: {
    x: number
    y: number
    velocityX: number
    velocityY: number
  }
}

export interface FormEvent extends BaseEvent {
  type: 'form_start' | 'form_field_blur' | 'form_abandon' | 'form_submit'
  properties: {
    formId: string
    fieldName?: string
    fieldIndex?: number
    totalFields?: number
    completedFields?: number
    timeSpentMs?: number
  }
}

export interface ExitIntentEvent extends BaseEvent {
  type: 'exit_intent'
  properties: {
    timeOnPageMs: number
    scrollDepth: number
    lastInteractionMs: number
  }
}

export type NexaMindEvent =
  | ClickEvent
  | ScrollEvent
  | MouseMoveEvent
  | FormEvent
  | ExitIntentEvent
  | BaseEvent

export interface DeviceInfo {
  screenWidth: number
  screenHeight: number
  viewportWidth: number
  viewportHeight: number
  deviceType: 'mobile' | 'tablet' | 'desktop'
  os: string
  browser: string
  language: string
  timezone: string
  connectionType: string
}

export interface SessionInfo {
  id: string
  startedAt: number
  lastActivityAt: number
  pageviews: number
  events: number
  device: DeviceInfo
}

export type OperationMode = 'observer' | 'assisted' | 'autonomous'

export interface NexaMindConfig {
  sdkKey: string
  endpoint?: string
  mode?: OperationMode
  debug?: boolean
  trackMouseMove?: boolean
  sampleRate?: number
  privacyMode?: boolean
  ignoredSelectors?: string[]
  sessionReplay?: boolean
  onEvent?: (event: NexaMindEvent) => void
}

export interface QueuedEvent {
  event: NexaMindEvent
  retries: number
  enqueuedAt: number
}
