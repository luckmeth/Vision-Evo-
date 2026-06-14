/**
 * @nexamind/vue — Vue 3 Composable Adapter
 *
 * Usage:
 *   import { useNexaMind } from '@nexamind/vue'
 *
 *   const { track, identify, ready } = useNexaMind({
 *     sdkKey: 'nm_your_key_here'
 *   })
 */

import { ref, onMounted, onUnmounted, type Ref } from 'vue'

export interface NexaMindVueConfig {
  sdkKey: string
  endpoint?: string
  debug?: boolean
  sessionReplay?: boolean
  mode?: 'observer' | 'assisted' | 'autonomous'
  trackMouseMove?: boolean
  privacyMode?: boolean
}

export interface NexaMindVueInstance {
  ready: Ref<boolean>
  track: (event: string, properties?: Record<string, unknown>) => void
  identify: (userId: string, traits?: Record<string, unknown>) => void
  reset: () => void
}

let globalInstance: unknown = null

/**
 * useNexaMind — Vue 3 composable for NexaMind tracking.
 *
 * Call once at your app root (App.vue) and re-use anywhere via inject/provide
 * or by calling useNexaMind() without config in child components.
 */
export function useNexaMind(config?: NexaMindVueConfig): NexaMindVueInstance {
  const ready = ref(false)

  onMounted(async () => {
    if (!config && !globalInstance) {
      console.warn('[NexaMind] No config provided and no global instance found.')
      return
    }

    if (config) {
      try {
        // Dynamically import core SDK to keep initial bundle small
        const { NexaMind } = await import('@nexamind/sdk-core')
        globalInstance = new NexaMind(config)
        ready.value = true
        if (config.debug) {
          console.log('[NexaMind Vue] Initialized with key:', config.sdkKey.slice(0, 12) + '...')
        }
      } catch (err) {
        console.error('[NexaMind Vue] Failed to initialize:', err)
      }
    } else {
      ready.value = !!globalInstance
    }
  })

  onUnmounted(() => {
    // Only destroy on root unmount
    if (config && globalInstance) {
      globalInstance = null
    }
  })

  const track = (event: string, properties?: Record<string, unknown>) => {
    if (!globalInstance) return
    ;(globalInstance as { track: (e: { type: string; properties?: Record<string, unknown> }) => void }).track({
      type: event,
      properties,
    })
  }

  const identify = (userId: string, traits?: Record<string, unknown>) => {
    if (!globalInstance) return
    ;(globalInstance as { identify: (id: string, t?: Record<string, unknown>) => void }).identify(userId, traits)
  }

  const reset = () => {
    if (!globalInstance) return
    ;(globalInstance as { reset: () => void }).reset?.()
  }

  return { ready, track, identify, reset }
}

/**
 * NexaMind Vue Plugin — install globally for app-wide access.
 *
 * Usage:
 *   import { createApp } from 'vue'
 *   import { NexaMindPlugin } from '@nexamind/vue'
 *
 *   const app = createApp(App)
 *   app.use(NexaMindPlugin, { sdkKey: 'nm_your_key' })
 */
export const NexaMindPlugin = {
  install(app: { config: { globalProperties: Record<string, unknown> } }, config: NexaMindVueConfig) {
    const instance = useNexaMind(config)
    app.config.globalProperties.$nexamind = instance
    app.config.globalProperties.$track = instance.track
    app.config.globalProperties.$identify = instance.identify
  },
}

export default NexaMindPlugin
