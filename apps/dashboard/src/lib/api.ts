import { getToken } from './auth'

const BASE = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000'

// ── Authenticated HTTP helper ─────────────────────────────────────────────────

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = typeof window !== 'undefined' ? getToken() : null
  const method = (init?.method ?? 'GET').toUpperCase()
  const needsBody = ['POST', 'PUT', 'PATCH'].includes(method)
  const body = init?.body ?? (needsBody ? '{}' : undefined)
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    body,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText })) as { error?: string }
    throw new Error(err.error ?? res.statusText)
  }
  return res.json() as Promise<T>
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Insight {
  id: string
  websiteId: string
  agent: string
  category: string
  title: string
  description: string | null
  impactScore: number
  confidence: number
  status: 'active' | 'approved' | 'dismissed' | 'deployed'
  canAutoFix: boolean
  createdAt: string
  updatedAt: string
}

export interface Recommendation {
  id: string
  insightId: string
  type: string
  codePatch: string | null
  previewUrl: string | null
  prUrl?: string | null
  approvedAt: string | null
  deployedAt: string | null
  createdAt?: string
}

export interface Website {
  id: string
  orgId: string
  name: string
  domain: string
  sdkKey: string
  mode: 'observer' | 'assisted' | 'autonomous'
  faviconUrl?: string | null
  createdAt: string
}

export interface Experiment {
  id: string
  websiteId: string
  name: string
  hypothesis: string | null
  status: 'draft' | 'running' | 'paused' | 'concluded'
  variants: ExperimentVariant[]
  trafficSplit: number
  goalMetric: string
  winner: string | null
  concludedAt: string | null
  createdAt: string
}

export interface ExperimentVariant {
  id: string
  name: string
  weight: number
  impressions: number
  conversions: number
}

export interface Evolution {
  id: string
  websiteId: string
  changeType: string
  title: string
  description: string | null
  impact: Record<string, string> | null
  status: string
  autoApplied: boolean
  canaryPct: number
  createdAt: string
}

export interface AnalyticsOverview {
  range: string
  totalSessions: number
  totalPageviews: number
  avgSessionMs: number
  conversionRate: number
  conversions: number
}

export interface TrafficPoint {
  date: string
  sessions: number
  pageviews: number
  conversions: number
}

// ── Insights API ──────────────────────────────────────────────────────────────

export const insightsApi = {
  list: (websiteId: string, status?: string) => {
    const params = new URLSearchParams({ websiteId })
    if (status) params.set('status', status)
    return request<{ insights: Insight[] }>(`/api/v1/insights?${params}`)
  },
  get: (id: string) =>
    request<{ insight: Insight; recommendations: Recommendation[] }>(`/api/v1/insights/${id}`),
  approve: (id: string) => request<{ ok: boolean }>(`/api/v1/insights/${id}/approve`, { method: 'POST' }),
  dismiss: (id: string) => request<{ ok: boolean }>(`/api/v1/insights/${id}/dismiss`, { method: 'POST' }),
  apply: (id: string) => request<{ ok: boolean; evolution: Evolution }>(`/api/v1/insights/${id}/apply`, { method: 'POST' }),
  feedback: (id: string, feedback: 'positive' | 'negative', reason?: string) =>
    request<{ ok: boolean }>(`/api/v1/insights/${id}/feedback`, {
      method: 'POST', body: JSON.stringify({ feedback, reason }),
    }),
}

// ── Websites API ──────────────────────────────────────────────────────────────

export const websitesApi = {
  list: (orgId: string) => request<{ websites: Website[] }>(`/api/v1/websites?orgId=${orgId}`),
  health: (id: string) =>
    request<{ websiteId: string; overallScore: number; categories: Record<string, number> }>(
      `/api/v1/websites/${id}/health`
    ),
  evolution: (id: string) =>
    request<{ evolutions: Evolution[] }>(`/api/v1/websites/${id}/evolution`),
  updateMode: (id: string, mode: Website['mode']) =>
    request<{ website: Website }>(`/api/v1/websites/${id}/mode`, {
      method: 'PATCH', body: JSON.stringify({ mode }),
    }),
  update: (id: string, payload: { name?: string; domain?: string }) =>
    request<{ website: Website }>(`/api/v1/websites/${id}`, {
      method: 'PATCH', body: JSON.stringify(payload),
    }),
  analyze: (id: string) =>
    request<{ ok: boolean; url: string; ttfbMs: number; htmlKb: number; insightsGenerated: number; signals: Record<string, unknown> }>(
      `/api/v1/websites/${id}/analyze`, { method: 'POST' }
    ),
}

// ── Experiments API ───────────────────────────────────────────────────────────

export const experimentsApi = {
  list: (websiteId: string) =>
    request<{ experiments: Experiment[] }>(`/api/v1/experiments?websiteId=${websiteId}`),
  get: (id: string) =>
    request<{ experiment: Experiment; stats: unknown }>(`/api/v1/experiments/${id}`),
  create: (payload: {
    websiteId: string; name: string; hypothesis?: string
    variants: ExperimentVariant[]; goalMetric: string
  }) => request<{ experiment: Experiment }>('/api/v1/experiments', {
    method: 'POST', body: JSON.stringify(payload),
  }),
  pause: (id: string) => request<{ ok: boolean }>(`/api/v1/experiments/${id}/pause`, { method: 'POST' }),
  conclude: (id: string) =>
    request<{ experiment: Experiment }>(`/api/v1/experiments/${id}/conclude`, { method: 'POST' }),
}

// ── Analytics API ─────────────────────────────────────────────────────────────

// ── Sessions API ─────────────────────────────────────────────────────────────

export interface Session {
  id: string
  websiteId: string
  sessionId: string
  device: { type: string; os: string; browser: string } | null
  pathSequence: string[] | null
  durationMs: number
  pageviews: number
  createdAt: string
}

export const sessionsApi = {
  list: (websiteId: string, days = 7, limit = 20) =>
    request<{ sessions: Session[] }>(
      `/api/v1/sessions?websiteId=${websiteId}&days=${days}&limit=${limit}`
    ),
  detail: (websiteId: string, sessionId: string) =>
    request<{ session: Session | null; events: Array<{ type: string; url: string; properties: Record<string, unknown> | null; receivedAt: string }> }>(
      `/api/v1/sessions/${sessionId}?websiteId=${websiteId}`
    ),
  funnel: (websiteId: string, steps: string[], days = 30) =>
    request<{ funnel: Array<{ step: string; sessions: number; dropoffPct: number; conversionPct: number }>; totalSessions: number; overallConversionPct: number }>(
      `/api/v1/sessions/funnels/analyze?websiteId=${websiteId}&steps=${encodeURIComponent(steps.join(','))}&days=${days}`
    ),
}

// ── Heatmaps API ─────────────────────────────────────────────────────────────

export const heatmapsApi = {
  clicks: (websiteId: string, url?: string, days = 7) =>
    request<{ points: Array<{ x: number; y: number; value: number }>; totalClicks: number }>(
      `/api/v1/heatmaps/clicks?websiteId=${websiteId}${url ? `&url=${encodeURIComponent(url)}` : ''}&days=${days}`
    ),
  scroll: (websiteId: string, url?: string, days = 7) =>
    request<{ bands: Array<{ depthPct: number; sessions: number; pct: number }>; totalSessions: number; avgScrollDepth: number }>(
      `/api/v1/heatmaps/scroll?websiteId=${websiteId}${url ? `&url=${encodeURIComponent(url)}` : ''}&days=${days}`
    ),
  pages: (websiteId: string, days = 7) =>
    request<{ pages: Array<{ url: string; pageviews: number }> }>(
      `/api/v1/heatmaps/pages?websiteId=${websiteId}&days=${days}`
    ),
}

// ── Analytics API ─────────────────────────────────────────────────────────────

export const analyticsApi = {
  overview: (websiteId: string, range?: string) =>
    request<AnalyticsOverview>(
      `/api/v1/analytics/overview?websiteId=${websiteId}${range ? `&range=${range}` : ''}`
    ),
  traffic: (websiteId: string, range?: string) =>
    request<{ traffic: TrafficPoint[] }>(
      `/api/v1/analytics/traffic?websiteId=${websiteId}${range ? `&range=${range}` : ''}`
    ),
  pages: (websiteId: string, range?: string) =>
    request<{ pages: Array<{ url: string; pageviews: number }> }>(
      `/api/v1/analytics/pages?websiteId=${websiteId}${range ? `&range=${range}` : ''}`
    ),
  devices: (websiteId: string) =>
    request<{ devices: Array<{ type: string; count: number; pct: number }> }>(
      `/api/v1/analytics/devices?websiteId=${websiteId}`
    ),
}
