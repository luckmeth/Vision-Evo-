'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  GitBranch, Zap, CheckCircle2, XCircle, RotateCcw, Code2,
  TrendingUp, TrendingDown, Shield, Eye, ArrowRight, Clock, ChevronRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { websitesApi, type Evolution } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

type ChangeType = 'performance' | 'ux_improvement' | 'ux' | 'seo' | 'security' | 'accessibility' | 'experiment' | string
type ChangeStatus = 'deployed' | 'rolled_back' | 'pending' | 'canary' | string

const typeConfig: Record<string, { label: string; color: string; Icon: typeof Zap }> = {
  performance: { label: 'Performance', color: 'bg-orange-500/15 text-orange-400 border-orange-500/20', Icon: Zap },
  ux_improvement: { label: 'UX', color: 'bg-blue-500/15 text-blue-400 border-blue-500/20', Icon: Eye },
  ux: { label: 'UX', color: 'bg-blue-500/15 text-blue-400 border-blue-500/20', Icon: Eye },
  seo: { label: 'SEO', color: 'bg-green-500/15 text-green-400 border-green-500/20', Icon: TrendingUp },
  security: { label: 'Security', color: 'bg-red-500/15 text-red-400 border-red-500/20', Icon: Shield },
  accessibility: { label: 'A11y', color: 'bg-purple-500/15 text-purple-400 border-purple-500/20', Icon: Eye },
  experiment: { label: 'Experiment', color: 'bg-nexamind-500/15 text-nexamind-400 border-nexamind-500/20', Icon: GitBranch },
}

const statusConfig: Record<string, { label: string; color: string; Icon: typeof CheckCircle2 }> = {
  deployed: { label: 'Deployed', color: 'text-emerald-400', Icon: CheckCircle2 },
  rolled_back: { label: 'Rolled back', color: 'text-red-400', Icon: RotateCcw },
  pending: { label: 'Pending', color: 'text-amber-400', Icon: Clock },
  canary: { label: 'Canary', color: 'text-blue-400', Icon: Code2 },
}

function groupByWeek(evolutions: Evolution[]): Array<{ label: string; items: Evolution[] }> {
  const groups: Record<string, Evolution[]> = {}
  const now = Date.now()
  for (const evo of evolutions) {
    const age = (now - new Date(evo.createdAt).getTime()) / (1000 * 60 * 60 * 24)
    const label = age < 7 ? 'This week' : age < 14 ? 'Last week' : 'Earlier'
    if (!groups[label]) groups[label] = []
    groups[label]!.push(evo)
  }
  return Object.entries(groups).map(([label, items]) => ({ label, items }))
}

function impactSummary(impact: Record<string, string> | null): string | null {
  if (!impact) return null
  return Object.entries(impact).map(([k, v]) => `${k}: ${v}`).join(', ')
}

export default function EvolutionPage() {
  const [evolutions, setEvolutions] = useState<Evolution[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }
    websitesApi.evolution(session.website.id)
      .then(({ evolutions: rows }) => {
        const sorted = [...rows].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        setEvolutions(sorted)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const filtered = evolutions.filter((e) => typeFilter === 'all' || e.changeType === typeFilter)
  const grouped = groupByWeek(filtered)

  const stats = {
    deployed: evolutions.filter((e) => e.status === 'deployed').length,
    autoApplied: evolutions.filter((e) => e.autoApplied).length,
    rolledBack: evolutions.filter((e) => e.status === 'rolled_back').length,
    impactedMetrics: evolutions.filter((e) => e.impact !== null).length,
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold">Evolution Timeline</h1>
        {[1, 2, 3].map(i => <div key={i} className="h-24 rounded-xl border bg-card/60 animate-pulse" />)}
      </div>
    )
  }

  return (
    <div className="flex gap-6">
      <div className="flex-1 space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Evolution Timeline</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Every change the AI has made to your website, with measured impact.</p>
        </div>
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: 'Changes deployed', value: stats.deployed, color: 'text-emerald-400' },
            { label: 'Auto-applied', value: stats.autoApplied, color: 'text-nexamind-400' },
            { label: 'Rolled back', value: stats.rolledBack, color: 'text-red-400' },
            { label: 'Metrics improved', value: stats.impactedMetrics, color: 'text-blue-400' },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border bg-card/60 p-3">
              <p className={cn('text-2xl font-semibold', s.color)}>{s.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {['all', 'performance', 'ux_improvement', 'seo', 'security', 'experiment'].map((t) => (
            <button key={t} onClick={() => setTypeFilter(t)}
              className={cn('px-2.5 py-1 text-xs rounded-full border capitalize transition-all',
                typeFilter === t ? 'bg-foreground text-background border-foreground' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground')}>
              {t === 'ux_improvement' ? 'UX' : t}
            </button>
          ))}
        </div>

        {evolutions.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-sm">No evolutions deployed yet.</p>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(({ label, items }) => (
              <div key={label}>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">{label}</p>
                <div className="relative pl-6">
                  <div className="absolute left-2 top-0 bottom-0 w-px bg-border" />
                  <div className="space-y-3">
                    {items.map((evo) => {
                      const typeCfg = typeConfig[evo.changeType] ?? typeConfig['performance']!
                      const sCfg = statusConfig[evo.status] ?? statusConfig['deployed']!
                      const StatusIcon = sCfg.Icon
                      const TypeIcon = typeCfg.Icon
                      const impact = impactSummary(evo.impact)
                      const isSelected = selected === evo.id

                      return (
                        <motion.div key={evo.id} layout onClick={() => setSelected(isSelected ? null : evo.id)}
                          className={cn('relative rounded-xl border bg-card/60 p-4 cursor-pointer transition-all hover:border-nexamind-500/30 hover:bg-card/80',
                            isSelected && 'border-nexamind-500/40 bg-card/80')}>
                          <div className={cn('absolute -left-[19px] top-5 h-3 w-3 rounded-full border-2 border-background',
                            evo.status === 'deployed' ? 'bg-emerald-400' : evo.status === 'canary' ? 'bg-blue-400' : evo.status === 'rolled_back' ? 'bg-red-400' : 'bg-muted')} />
                          <div className="flex items-start gap-3">
                            <TypeIcon className={cn('h-4 w-4 mt-0.5 flex-shrink-0', typeCfg.color.split(' ')[1])} />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <Badge variant="secondary" className={cn('text-[10px] h-4 border', typeCfg.color)}>{typeCfg.label}</Badge>
                                {evo.autoApplied && <Badge variant="secondary" className="text-[10px] h-4 bg-nexamind-500/15 text-nexamind-400 border-nexamind-500/20"><Zap className="h-2.5 w-2.5 mr-1" /> Auto</Badge>}
                                <div className="ml-auto flex items-center gap-1">
                                  <StatusIcon className={cn('h-3 w-3', sCfg.color)} />
                                  <span className={cn('text-[10px] font-medium', sCfg.color)}>{sCfg.label}{evo.canaryPct > 0 && evo.canaryPct < 100 ? ` (${evo.canaryPct}%)` : ''}</span>
                                </div>
                              </div>
                              <p className="text-sm font-medium leading-snug">{evo.title}</p>
                              {impact && (
                                <p className="text-xs text-emerald-400 font-medium mt-1 flex items-center gap-1">
                                  <TrendingUp className="h-3 w-3" /> {impact}
                                </p>
                              )}
                              <div className="flex items-center justify-between mt-2">
                                <span className="text-[10px] text-muted-foreground">{new Date(evo.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                                <ChevronRight className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', isSelected && 'rotate-90')} />
                              </div>
                              {isSelected && evo.description && (
                                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-3 pt-3 border-t">
                                  <p className="text-xs text-muted-foreground leading-relaxed">{evo.description}</p>
                                </motion.div>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="w-64 flex-shrink-0 space-y-4">
        <div className="rounded-xl border bg-card/60 p-4">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Deployment Safety</h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total changes</span>
              <span className="font-medium">{evolutions.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Success rate</span>
              <span className="text-emerald-400 font-semibold">{evolutions.length > 0 ? Math.round((stats.deployed / evolutions.length) * 100) : 0}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Auto-applied</span>
              <span className="font-medium">{stats.autoApplied}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Rolled back</span>
              <span className="text-red-400 font-medium">{stats.rolledBack}</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-2">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${evolutions.length > 0 ? (stats.deployed / evolutions.length) * 100 : 0}%` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
