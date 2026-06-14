'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { heatmapsApi } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

interface ScrollBand {
  depth: number
  sessions: number
}

const FOLD_DEPTH = 25

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ value: number }>
  label?: string
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border bg-card/90 backdrop-blur-sm px-3 py-2 text-xs shadow-lg">
      <p className="font-medium">{label}% scroll depth</p>
      <p className="text-nexamind-400">{payload[0]?.value}% of sessions reached here</p>
    </div>
  )
}

export function ScrollDepthChart() {
  const [scrollData, setScrollData] = useState<ScrollBand[]>([])
  const [avgDepth, setAvgDepth] = useState(0)
  const [totalSessions, setTotalSessions] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }

    heatmapsApi.scroll(session.website.id, undefined, 30)
      .then(({ bands, totalSessions: ts, avgScrollDepth }) => {
        setScrollData(bands.map(b => ({ depth: b.depthPct, sessions: b.pct })))
        setAvgDepth(avgScrollDepth)
        setTotalSessions(ts)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const fullPageReaders = scrollData.length > 0 ? scrollData[scrollData.length - 1]?.sessions ?? 0 : 0

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="h-72 animate-pulse bg-muted rounded-lg" />
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <CardTitle className="text-base font-medium">Scroll Depth</CardTitle>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <div>
              Average scroll depth: <span className="ml-1 font-semibold text-foreground">{avgDepth}%</span>
            </div>
            <div>
              {totalSessions > 0 ? (
                <>Full-page readers: <span className="ml-1 font-semibold text-emerald-400">{fullPageReaders}%</span></>
              ) : (
                <span>{totalSessions} sessions</span>
              )}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {scrollData.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-sm">No scroll data yet. Install the SDK with scroll tracking enabled.</p>
          </div>
        ) : (
          <>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={scrollData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scrollGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(238 100% 66%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(238 100% 66%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="depth" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={(v) => `${v}%`} />
                  <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine x={FOLD_DEPTH} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4"
                    label={{ value: 'Fold', fontSize: 10, fill: 'hsl(var(--muted-foreground))', position: 'top' }} />
                  <Area type="monotone" dataKey="sessions" stroke="hsl(238 100% 66%)" strokeWidth={2} fill="url(#scrollGradient)" dot={false} activeDot={{ r: 4, fill: 'hsl(238 100% 66%)' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
