/**
 * @nexamind/shopify — Shopify App Extension
 *
 * Injects the NexaMind SDK into Shopify storefronts via:
 *   1. Theme App Extension (script tag in layout)
 *   2. Web Pixel Extension (for Checkout/Post-purchase tracking)
 *
 * Usage in Shopify theme (theme.liquid):
 *   {% render 'nexamind', sdk_key: shop.metafields.nexamind.sdk_key %}
 *
 * Tracks: pageview, add_to_cart, checkout_started, purchase, search, product_view
 */

export interface ShopifyNexaMindConfig {
  sdkKey: string
  shopDomain: string
  currency: string
  locale: string
  debug?: boolean
}

export interface ShopifyProduct {
  id: string | number
  title: string
  price: number
  variant_id?: string | number
  quantity?: number
}

export interface ShopifyOrder {
  id: string | number
  total_price: number
  line_items: ShopifyProduct[]
}

declare global {
  interface Window {
    Shopify?: {
      shop: string
      currency: { active: string }
      locale: string
    }
    nexamind?: {
      track: (event: { type: string; properties?: Record<string, unknown> }) => void
      identify: (id: string, traits?: Record<string, unknown>) => void
    }
  }
}

export class ShopifyNexaMind {
  private config: ShopifyNexaMindConfig
  private initialized = false

  constructor(config: ShopifyNexaMindConfig) {
    this.config = {
      ...config,
      shopDomain: config.shopDomain || window.Shopify?.shop || '',
      currency: config.currency || window.Shopify?.currency?.active || 'USD',
      locale: config.locale || window.Shopify?.locale || 'en',
    }
  }

  async init(): Promise<void> {
    if (this.initialized) return

    // Inject core SDK script
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://cdn.nexamind.io/sdk/v1.js'
      script.setAttribute('data-key', this.config.sdkKey)
      script.setAttribute('data-platform', 'shopify')
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Failed to load NexaMind SDK'))
      document.head.appendChild(script)
    })

    this.initialized = true
    this._setupShopifyTracking()

    if (this.config.debug) {
      console.log('[NexaMind Shopify] Initialized on', this.config.shopDomain)
    }
  }

  private _setupShopifyTracking(): void {
    // Track product views
    document.addEventListener('DOMContentLoaded', () => {
      const productJson = document.querySelector('[data-product-json]')
      if (productJson) {
        try {
          const product = JSON.parse(productJson.textContent ?? '{}')
          this.trackProductView({
            id: product.id,
            title: product.title,
            price: product.price / 100,
          })
        } catch { /* ignore */ }
      }
    })

    // Track cart events via Shopify's cart change event
    document.addEventListener('cart:item-added', ((e: CustomEvent) => {
      const item = e.detail?.product as ShopifyProduct | undefined
      if (item) this.trackAddToCart(item)
    }) as EventListener)

    // Track search
    const searchInput = document.querySelector<HTMLInputElement>('input[name="q"][type="search"]')
    if (searchInput) {
      let searchTimeout: ReturnType<typeof setTimeout>
      searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout)
        searchTimeout = setTimeout(() => {
          const query = (e.target as HTMLInputElement).value
          if (query.length >= 2) this.trackSearch(query)
        }, 500)
      })
    }
  }

  trackProductView(product: ShopifyProduct): void {
    window.nexamind?.track({
      type: 'product_view',
      properties: {
        product_id: product.id,
        product_title: product.title,
        price: product.price,
        currency: this.config.currency,
        shop: this.config.shopDomain,
      },
    })
  }

  trackAddToCart(product: ShopifyProduct): void {
    window.nexamind?.track({
      type: 'add_to_cart',
      properties: {
        product_id: product.id,
        product_title: product.title,
        variant_id: product.variant_id,
        quantity: product.quantity ?? 1,
        price: product.price,
        currency: this.config.currency,
      },
    })
  }

  trackCheckoutStarted(cartTotal: number, itemCount: number): void {
    window.nexamind?.track({
      type: 'checkout_started',
      properties: {
        cart_total: cartTotal,
        item_count: itemCount,
        currency: this.config.currency,
      },
    })
  }

  trackPurchase(order: ShopifyOrder): void {
    window.nexamind?.track({
      type: 'purchase',
      properties: {
        order_id: order.id,
        revenue: order.total_price,
        item_count: order.line_items.length,
        currency: this.config.currency,
        items: order.line_items.map((i) => ({
          id: i.id,
          title: i.title,
          price: i.price,
          quantity: i.quantity ?? 1,
        })),
      },
    })
  }

  trackSearch(query: string): void {
    window.nexamind?.track({
      type: 'search',
      properties: { query, shop: this.config.shopDomain },
    })
  }

  identifyCustomer(customerId: string, traits?: Record<string, unknown>): void {
    window.nexamind?.identify(customerId, {
      platform: 'shopify',
      shop: this.config.shopDomain,
      ...traits,
    })
  }
}

// Auto-init via data attribute
if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const scriptTag = document.querySelector<HTMLScriptElement>('script[data-nexamind-shopify]')
    if (!scriptTag) return

    const sdkKey = scriptTag.getAttribute('data-key') ?? ''
    if (!sdkKey) return

    const sdk = new ShopifyNexaMind({
      sdkKey,
      shopDomain: window.Shopify?.shop ?? '',
      currency: window.Shopify?.currency?.active ?? 'USD',
      locale: window.Shopify?.locale ?? 'en',
    })

    await sdk.init()
    ;(window as Record<string, unknown>)['nexamindShopify'] = sdk
  })
}

export default ShopifyNexaMind
