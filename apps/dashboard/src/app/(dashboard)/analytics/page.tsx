'use client'

import { useEffect, useState } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import { TrendingUp, TrendingDown, Users, MousePointerClick, Clock, Globe } from 'lucide-react'
import { cn } from '@/lib/utils'
import { analyticsApi, type AnalyticsOverview, type TrafficPoint } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

type Range = '7d' | '30d' | '90d'

const DEVICE_COLORS = ['#6366F1', '#8B5CF6', '#A78BFA', '#C4B5FD']

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  const m = Math.floor(s / 60)
  const sec = s % 60
  return m > 0 ? `${m}m ${sec}s` : `${sec}s`
}

function fmtNum(n: number): string {
  return n.toLocaleString()
}

const CustomTooltip = ({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ value: number; name: string; color: string }>
  label?: string
}) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border bg-background/95 backdrop-blur p-3 shadow-xl text-xs space-y-1">
      <p className="font-medium text-muted-foreground mb-1">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground capitalize">{p.name}:</span>
          <span className="font-medium">{p.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  )
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<Range>('30d')
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null)
  const [traffic, setTraffic] = useState<TrafficPoint[]>([])
  const [devices, setDevices] = useState<Array<{ name: string; value: number; color: string }>>([])
  const [pages, setPages] = useState<Array<{ url: string; pageviews: number }>>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }
    const id = session.website.id

    setLoading(true)
    Promise.all([
      analyticsApi.overview(id, range),
      analyticsApi.traffic(id, range),
      analyticsApi.devices(id),
      analyticsApi.pages(id, range),
    ]).then(([ov, tr, dv, pg]) => {
      setOverview(ov)
      setTraffic(tr.traffic.map(t => ({
        ...t,
        date: new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      })))
      setDevices(dv.devices.map((d, i) => ({
        name: d.type.charAt(0).toUpperCase() + d.type.slice(1),
        value: d.pct,
        color: DEVICE_COLORS[i % DEVICE_COLORS.length]!,
      })))
      setPages(pg.pages)
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [range])

  const metrics = overview ? [
    { label: 'Total Sessions', value: fmtNum(overview.totalSessions), change: null, icon: Users },
    { label: 'Pageviews', value: fmtNum(overview.totalPageviews), change: null, icon: Globe },
    { label: 'Avg. Session Time', value: fmtDuration(overview.avgSessionMs), change: null, icon: Clock },
    { label: 'Conversion Rate', value: `${overview.conversionRate}%`, change: null, icon: MousePointerClick },
  ] : []

  if (loading) {
    return (
      <div className="space-y-6">
        <div><h1 className="text-xl font-semibold">Analytics</h1></div>
        {[1, 2, 3].map(i => <div key={i} className="h-48 rounded-xl border bg-card/60 animate-pulse" />)}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Analytics</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Traffic, conversions, and engagement trends</p>
        </div>
        <div className="flex rounded-lg border overflow-hidden">
          {(['7d', '30d', '90d'] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium transition-colors',
                range === r ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-4 gap-3">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-xl border bg-card/60 p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <Icon className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <p className="text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      {/* Traffic chart */}
      {traffic.length > 0 && (
        <div className="rounded-xl border bg-card/60 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Traffic Overview</h2>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-nexamind-500 inline-block" /> Sessions</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" /> Conversions</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={traffic} margin={{ top: 4, right: 4, bottom: 0, left: -10 }}>
              <defs>
                <linearGradient id="sessGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="convGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="sessions" stroke="#6366F1" strokeWidth={2} fill="url(#sessGrad)" dot={false} />
              <Area type="monotone" dataKey="conversions" stroke="#10B981" strokeWidth={2} fill="url(#convGrad)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 2-column row */}
      <div className="grid grid-cols-2 gap-4">
        {/* Devices */}
        {devices.length > 0 && (
          <div className="rounded-xl border bg-card/60 p-5">
            <h2 className="text-sm font-semibold mb-4">Device Split</h2>
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie data={devices} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60} strokeWidth={0}>
                  {devices.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [`${value}%`, '']} />
                <Legend iconSize={8} formatter={(value) => <span className="text-xs text-muted-foreground">{value}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Top pages */}
        <div className="rounded-xl border bg-card/60 overflow-hidden">
          <div className="px-5 py-3 border-b">
            <h2 className="text-sm font-semibold">Top Pages</h2>
          </div>
          <div className="divide-y">
            {pages.length === 0 ? (
              <p className="px-5 py-6 text-xs text-muted-foreground text-center">No page data yet</p>
            ) : pages.slice(0, 8).map((page) => (
              <div key={page.url} className="flex items-center gap-4 px-5 py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{page.url}</p>
                </div>
                <div className="text-right min-w-[90px]">
                  <p className="text-sm font-medium tabular-nums">{page.pageviews.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">pageviews</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
