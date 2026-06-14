'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, CheckCircle2, Lightbulb, AlertTriangle, TrendingDown, TrendingUp, Zap } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { insightsApi, type Insight } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

type InsightCategory = 'ux' | 'performance' | 'seo' | 'conversion' | 'security' | string

const categoryConfig: Record<string, { color: string; label: string }> = {
  ux:          { color: 'bg-blue-500/15 text-blue-400',        label: 'UX' },
  performance: { color: 'bg-orange-500/15 text-orange-400',    label: 'Performance' },
  seo:         { color: 'bg-green-500/15 text-green-400',      label: 'SEO' },
  conversion:  { color: 'bg-nexamind-500/15 text-nexamind-400', label: 'Conversion' },
  security:    { color: 'bg-red-500/15 text-red-400',          label: 'Security' },
  accessibility: { color: 'bg-purple-500/15 text-purple-400',  label: 'Accessibility' },
}

function severityFromScore(score: number): 'critical' | 'warning' | 'info' {
  if (score >= 0.8) return 'critical'
  if (score >= 0.5) return 'warning'
  return 'info'
}

const SeverityIcon = {
  critical: AlertTriangle,
  warning: TrendingDown,
  info: Lightbulb,
}

const severityColor = {
  critical: 'text-red-400',
  warning:  'text-amber-400',
  info:     'text-blue-400',
}

function impactLabel(score: number): string {
  const pct = Math.round(score * 25)
  return `+${pct}% improvement potential`
}

export function InsightsFeed() {
  const [insights, setInsights] = useState<Insight[]>([])
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }

    insightsApi.list(session.website.id, 'active')
      .then(({ insights: rows }) => {
        setInsights(rows)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const handleDismiss = async (id: string) => {
    setDismissed((prev) => new Set([...prev, id]))
    await insightsApi.dismiss(id).catch(() => {})
  }

  const visible = insights.filter((i) => !dismissed.has(i.id))

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse bg-muted rounded-xl" />
          ))}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            AI Insights
            <Badge variant="secondary" className="bg-nexamind-500/15 text-nexamind-400 text-xs">
              {visible.length} active
            </Badge>
          </div>
          <Button variant="ghost" size="sm" className="text-xs h-7 gap-1 text-muted-foreground" asChild>
            <Link href="/insights">View all <ArrowRight className="h-3 w-3" /></Link>
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <AnimatePresence initial={false}>
          {visible.map((insight) => {
            const severity = severityFromScore(insight.impactScore)
            const Icon = SeverityIcon[severity]
            const catCfg = categoryConfig[insight.category] ?? { color: 'bg-muted text-muted-foreground', label: insight.category }

            return (
              <motion.div
                key={insight.id}
                layout
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20, height: 0, marginBottom: 0 }}
                transition={{ duration: 0.2 }}
                className="group rounded-xl border bg-card/60 p-4 hover:border-nexamind-500/30 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <Icon className={cn('h-4 w-4 mt-0.5 flex-shrink-0', severityColor[severity])} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded-full', catCfg.color)}>
                        {catCfg.label}
                      </span>
                      <span className="text-[10px] text-muted-foreground">{insight.agent}</span>
                      <span className="text-[10px] text-muted-foreground ml-auto">
                        {Math.round(insight.confidence * 100)}% confidence
                      </span>
                    </div>
                    <p className="text-sm font-medium leading-snug">{insight.title}</p>
                    {insight.description && (
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{insight.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-3">
                      <span className="text-xs font-medium text-emerald-400 flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" />
                        {impactLabel(insight.impactScore)}
                      </span>
                      <div className="flex items-center gap-2 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                        {insight.canAutoFix && (
                          <Button size="sm" className="h-6 text-xs gap-1 px-2.5">
                            <Zap className="h-3 w-3" />
                            Auto-fix
                          </Button>
                        )}
                        <Button size="sm" variant="outline" className="h-6 text-xs px-2.5">
                          Review
                        </Button>
                        <Button
                          size="sm" variant="ghost"
                          className="h-6 w-6 p-0 text-muted-foreground"
                          onClick={() => handleDismiss(insight.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>

        {visible.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-emerald-400/50" />
            <p className="text-sm">All insights resolved. AI is learning from your decisions.</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
