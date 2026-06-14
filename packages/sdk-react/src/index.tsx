'use client'

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from 'react'
import { NexaMind } from '@nexamind/sdk-core'
import type { NexaMindConfig, NexaMindEvent } from '@nexamind/sdk-core'

// ─── Context ─────────────────────────────────────────────────────────────────

const NexaMindContext = createContext<NexaMind | null>(null)

// ─── Provider ────────────────────────────────────────────────────────────────

export interface NexaMindProviderProps extends NexaMindConfig {
  children: ReactNode
  disabled?: boolean
}

export function NexaMindProvider({
  children,
  disabled = false,
  ...config
}: NexaMindProviderProps) {
  const instanceRef = useRef<NexaMind | null>(null)

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return

    const instance = new NexaMind(config)
    instance.init()
    instanceRef.current = instance

    return () => {
      instance.destroy()
      instanceRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.sdkKey])

  return (
    <NexaMindContext.Provider value={instanceRef.current}>
      {children}
    </NexaMindContext.Provider>
  )
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useNexaMind(): NexaMind | null {
  return useContext(NexaMindContext)
}

export function useTrack() {
  const nm = useNexaMind()
  return (event: Omit<NexaMindEvent, 'sessionId' | 'websiteId' | 'timestamp' | 'url' | 'referrer'>) => {
    nm?.track(event as Parameters<NexaMind['track']>[0])
  }
}

export function useIdentify() {
  const nm = useNexaMind()
  return (userId: string, traits?: Record<string, unknown>) => {
    nm?.identify(userId, traits)
  }
}

// ─── Re-exports ───────────────────────────────────────────────────────────────

export { NexaMind } from '@nexamind/sdk-core'
export type { NexaMindConfig, NexaMindEvent } from '@nexamind/sdk-core'
