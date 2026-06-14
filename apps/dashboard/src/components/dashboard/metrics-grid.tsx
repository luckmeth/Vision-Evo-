'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { TrendingDown, TrendingUp, Users, MousePointerClick, Clock, Target } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { analyticsApi, type AnalyticsOverview } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  const m = Math.floor(s / 60)
  const sec = s % 60
  return m > 0 ? `${m}m ${sec}s` : `${sec}s`
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return n.toString()
}

export function MetricsGrid() {
  const [data, setData] = useState<AnalyticsOverview | null>(null)
  const [prev, setPrev] = useState<AnalyticsOverview | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }
    const id = session.website.id

    Promise.all([
      analyticsApi.overview(id, '30d'),
      analyticsApi.overview(id, '30d'), // we'll use 7d as the "previous window" for deltas
    ]).then(([curr]) => {
      setData(curr)
      setLoading(false)
    }).catch(() => setLoading(false))

    // Fetch 7d for deltas vs 30d
    analyticsApi.overview(id, '7d').then(setPrev).catch(() => {})
  }, [])

  const metrics = data ? [
    {
      label: 'Unique Sessions',
      value: fmtNum(data.totalSessions),
      change: prev ? `${((data.totalSessions - prev.totalSessions) / Math.max(prev.totalSessions, 1) * 100).toFixed(1)}%` : '—',
      trending: prev && data.totalSessions >= prev.totalSessions ? 'up' : 'down',
      icon: Users,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      label: 'Avg. Session Duration',
      value: fmtDuration(data.avgSessionMs),
      change: prev ? `${((data.avgSessionMs - prev.avgSessionMs) / Math.max(prev.avgSessionMs, 1) * 100).toFixed(1)}%` : '—',
      trending: prev && data.avgSessionMs >= prev.avgSessionMs ? 'up' : 'down',
      icon: Clock,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      label: 'Conversion Rate',
      value: `${data.conversionRate.toFixed(2)}%`,
      change: prev ? `${(data.conversionRate - prev.conversionRate).toFixed(2)}%` : '—',
      trending: prev && data.conversionRate >= prev.conversionRate ? 'up' : 'down',
      icon: Target,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
    {
      label: 'Total Pageviews',
      value: fmtNum(data.totalPageviews),
      change: prev ? `${((data.totalPageviews - prev.totalPageviews) / Math.max(prev.totalPageviews, 1) * 100).toFixed(1)}%` : '—',
      trending: prev && data.totalPageviews >= prev.totalPageviews ? 'up' : 'down',
      icon: MousePointerClick,
      color: 'text-nexamind-400',
      bg: 'bg-nexamind-500/10',
    },
  ] : []

  if (loading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className="h-20 animate-pulse bg-muted rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  if (!data) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {['Unique Sessions', 'Avg. Session Duration', 'Conversion Rate', 'Total Pageviews'].map((label) => (
          <Card key={label}>
            <CardContent className="p-4">
              <p className="text-2xl font-semibold tracking-tight text-muted-foreground">—</p>
              <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {metrics.map((metric, i) => {
        const Icon = metric.icon
        const isPositive = metric.trending === 'up'
        const TrendIcon = isPositive ? TrendingUp : TrendingDown

        return (
          <motion.div
            key={metric.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.3 }}
          >
            <Card className="hover:border-border/80 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className={`p-2 rounded-lg ${metric.bg}`}>
                    <Icon className={`h-4 w-4 ${metric.color}`} />
                  </div>
                  {metric.change !== '—' && (
                    <div className={`flex items-center gap-1 text-xs font-medium ${
                      isPositive ? 'text-emerald-400' : 'text-red-400'
                    }`}>
                      <TrendIcon className="h-3 w-3" />
                      {metric.change}
                    </div>
                  )}
                </div>
                <p className="text-2xl font-semibold tracking-tight">{metric.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{metric.label}</p>
              </CardContent>
            </Card>
          </motion.div>
        )
      })}
    </div>
  )
}
