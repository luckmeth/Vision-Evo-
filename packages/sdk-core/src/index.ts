export { NexaMind } from './nexamind'
export type {
  BaseEvent,
  ClickEvent,
  DeviceInfo,
  ExitIntentEvent,
  FormEvent,
  MouseMoveEvent,
  NexaMindConfig,
  NexaMindEvent,
  OperationMode,
  ScrollEvent,
  SessionInfo,
} from './types'

// Browser auto-init via script tag
declare global {
  interface Window {
    NexaMind: typeof import('./nexamind').NexaMind
    __nm?: import('./nexamind').NexaMind
  }
}

if (typeof window !== 'undefined') {
  const script = document.currentScript as HTMLScriptElement | null
  const sdkKey = script?.getAttribute('data-key')

  if (sdkKey) {
    // Async IIFE — avoids top-level await so CJS output stays compatible
    ;(async () => {
      const { NexaMind } = await import('./nexamind')
      window.__nm = new NexaMind({ sdkKey })
      window.__nm.init()
    })()
  }
}
