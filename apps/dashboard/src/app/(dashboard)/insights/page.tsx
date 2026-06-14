'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle, Lightbulb, TrendingDown, Zap, Filter,
  RefreshCw, CheckCircle2, Layers, ArrowUpRight, Radar,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { insightsApi, websitesApi, type Insight } from '@/lib/api'
import { InsightDetailPanel } from '@/components/insights/insight-detail-panel'
import { ModeToggle } from '@/components/insights/mode-toggle'
import { getAuthSession } from '@/lib/auth'

type FilterTab = 'all' | 'active' | 'approved' | 'dismissed'
type CategoryFilter = 'all' | 'ux' | 'performance' | 'seo' | 'conversion' | 'security'

const categoryColors: Record<string, string> = {
  ux: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
  performance: 'bg-orange-500/15 text-orange-400 border-orange-500/20',
  seo: 'bg-green-500/15 text-green-400 border-green-500/20',
  conversion: 'bg-nexamind-500/15 text-nexamind-400 border-nexamind-500/20',
  security: 'bg-red-500/15 text-red-400 border-red-500/20',
  accessibility: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
}

function getSeverityIcon(score: number) {
  if (score >= 0.8) return <AlertTriangle className="h-4 w-4 text-red-400 flex-shrink-0" />
  if (score >= 0.5) return <TrendingDown className="h-4 w-4 text-amber-400 flex-shrink-0" />
  return <Lightbulb className="h-4 w-4 text-blue-400 flex-shrink-0" />
}

export default function InsightsPage() {
  const [insights, setInsights] = useState<Insight[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<FilterTab>('all')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeMsg, setAnalyzeMsg] = useState<string | null>(null)

  const fetchInsights = useCallback(async () => {
    setLoading(true)
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }
    try {
      const { insights: data } = await insightsApi.list(session.website.id)
      setInsights(data)
    } catch {}
    setLoading(false)
  }, [])

  useEffect(() => { void fetchInsights() }, [fetchInsights])

  const runAnalysis = async () => {
    const session = getAuthSession()
    if (!session?.website?.id) return
    setAnalyzing(true)
    setAnalyzeMsg(null)
    try {
      const res = await websitesApi.analyze(session.website.id)
      setAnalyzeMsg(`Analyzed ${res.url} — TTFB ${res.ttfbMs}ms, ${res.insightsGenerated} real insights found.`)
      await fetchInsights()
    } catch (e) {
      setAnalyzeMsg(`Analysis failed: ${e instanceof Error ? e.message : 'unknown error'}`)
    }
    setAnalyzing(false)
  }

  const filtered = insights.filter((i) => {
    if (tab !== 'all' && i.status !== tab) return false
    if (categoryFilter !== 'all' && i.category !== categoryFilter) return false
    return true
  })

  const counts = {
    active: insights.filter((i) => i.status === 'active').length,
    approved: insights.filter((i) => i.status === 'approved').length,
    dismissed: insights.filter((i) => i.status === 'dismissed').length,
  }

  const handleApprove = async (id: string) => {
    setInsights((prev) => prev.map((i) => i.id === id ? { ...i, status: 'approved' } : i))
    setSelectedId(null)
    await insightsApi.approve(id).catch(() => {})
  }

  const handleDismiss = async (id: string) => {
    setInsights((prev) => prev.map((i) => i.id === id ? { ...i, status: 'dismissed' } : i))
    setSelectedId(null)
    await insightsApi.dismiss(id).catch(() => {})
  }

  const session = getAuthSession()
  const websiteId = session?.website?.id ?? ''
  const categories: CategoryFilter[] = ['all', 'ux', 'performance', 'seo', 'conversion', 'security']

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">AI Insights</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{counts.active} active recommendations from your AI agents</p>
        </div>
        <div className="flex items-center gap-3">
          <ModeToggle websiteId={websiteId} currentMode="assisted" />
          <Button size="sm" className="gap-2 h-8 text-xs" onClick={() => void runAnalysis()} disabled={analyzing}>
            <Radar className={cn('h-3 w-3', analyzing && 'animate-spin')} /> {analyzing ? 'Analyzing live site…' : 'Analyze site'}
          </Button>
          <Button variant="outline" size="sm" className="gap-2 h-8 text-xs" onClick={() => void fetchInsights()} disabled={loading}>
            <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} /> Refresh
          </Button>
        </div>
      </div>

      {analyzeMsg && (
        <div className="rounded-lg border bg-nexamind-500/5 border-nexamind-500/20 px-4 py-2.5 text-xs text-nexamind-300">
          {analyzeMsg}
        </div>
      )}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Active', value: counts.active, color: 'text-nexamind-400', bg: 'bg-nexamind-500/10' },
          { label: 'Approved', value: counts.approved, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
          { label: 'Dismissed', value: counts.dismissed, color: 'text-muted-foreground', bg: 'bg-muted/40' },
          { label: 'Total', value: insights.length, color: 'text-foreground', bg: 'bg-card/60' },
        ].map((stat) => (
          <div key={stat.label} className={cn('rounded-xl border p-4', stat.bg)}>
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className={cn('text-2xl font-semibold mt-1', stat.color)}>{stat.value}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex rounded-lg border overflow-hidden">
          {(['all', 'active', 'approved', 'dismissed'] as FilterTab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={cn('px-3 py-1.5 text-xs font-medium capitalize transition-colors', tab === t ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
              {t}{t !== 'all' && <span className="ml-1.5 tabular-nums">{t === 'active' ? counts.active : t === 'approved' ? counts.approved : counts.dismissed}</span>}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {categories.map((cat) => (
            <button key={cat} onClick={() => setCategoryFilter(cat)}
              className={cn('px-2.5 py-1 text-xs rounded-full border capitalize transition-all',
                cat === 'all' && categoryFilter === 'all' ? 'bg-foreground text-background border-foreground'
                : cat !== 'all' && categoryFilter === cat ? cn(categoryColors[cat], 'border')
                : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground')}>
              {cat}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          <Filter className="h-3.5 w-3.5" /> {filtered.length} of {insights.length} shown
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">{[1, 2, 3].map(i => <div key={i} className="h-24 rounded-xl border bg-card/60 animate-pulse" />)}</div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false} mode="popLayout">
            {filtered.map((insight) => (
              <motion.div key={insight.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20, height: 0 }} transition={{ duration: 0.18 }}
                onClick={() => setSelectedId(insight.id)}
                className={cn('group rounded-xl border bg-card/60 p-4 cursor-pointer hover:border-nexamind-500/30 hover:bg-card/80 transition-colors', insight.status !== 'active' && 'opacity-60')}>
                <div className="flex items-start gap-3">
                  {getSeverityIcon(insight.impactScore)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded-full border', categoryColors[insight.category] ?? 'bg-muted')}>{insight.category.toUpperCase()}</span>
                      <span className="text-[10px] text-muted-foreground">{insight.agent}</span>
                      {insight.status !== 'active' && <Badge variant="secondary" className={cn('text-[10px] h-4', insight.status === 'approved' && 'bg-emerald-500/15 text-emerald-400', insight.status === 'dismissed' && 'bg-muted text-muted-foreground')}>{insight.status}</Badge>}
                      <span className="text-[10px] text-muted-foreground ml-auto">{Math.round(insight.confidence * 100)}% confidence</span>
                    </div>
                    <p className="text-sm font-medium leading-snug">{insight.title}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed line-clamp-2">{insight.description}</p>
                    <div className="flex items-center gap-3 mt-3">
                      <div className="flex items-center gap-1.5 flex-1 max-w-[140px]">
                        <div className="h-1 rounded-full bg-muted flex-1 overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-nexamind-500 to-nexamind-400" style={{ width: `${insight.impactScore * 100}%` }} />
                        </div>
                        <span className="text-[10px] text-muted-foreground tabular-nums">{Math.round(insight.impactScore * 100)}% impact</span>
                      </div>
                      {insight.canAutoFix && <div className="flex items-center gap-1 text-[10px] text-emerald-400"><Zap className="h-3 w-3" />Auto-fix</div>}
                      <div className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="flex items-center gap-1 text-xs text-nexamind-400">View details <ArrowUpRight className="h-3 w-3" /></div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {filtered.length === 0 && (
            <div className="text-center py-16 text-muted-foreground">
              <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No insights match your current filters.</p>
              <Button variant="ghost" size="sm" className="mt-2 text-xs" onClick={() => { setTab('all'); setCategoryFilter('all') }}>Clear filters</Button>
            </div>
          )}
        </div>
      )}

      <InsightDetailPanel insightId={selectedId} onClose={() => setSelectedId(null)} onApprove={handleApprove} onDismiss={handleDismiss} />
    </div>
  )
}
