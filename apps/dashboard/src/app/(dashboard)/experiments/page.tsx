'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Plus, Play, Pause, Trophy, FlaskConical, Clock, TrendingUp,
  ArrowUpRight, CheckCircle2, AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { CreateExperimentDialog } from '@/components/experiments/create-experiment-dialog'
import { experimentsApi } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

interface VariantResult {
  variantId: string
  name: string
  impressions: number
  conversions: number
  conversionRate: number
  lift: number | null
  pValue: number | null
  significant: boolean
  isWinner: boolean
}

interface Experiment {
  id: string
  name: string
  description?: string
  status: 'draft' | 'running' | 'paused' | 'concluded'
  goalMetric: string
  trafficSplit: number
  startedAt: string | null
  concludedAt: string | null
  winnerId: string | null
  results: VariantResult[]
}

const statusConfig: Record<Experiment['status'], { label: string; color: string; Icon: typeof Play }> = {
  draft: { label: 'Draft', color: 'bg-muted text-muted-foreground', Icon: FlaskConical },
  running: { label: 'Running', color: 'bg-emerald-500/15 text-emerald-400', Icon: Play },
  paused: { label: 'Paused', color: 'bg-amber-500/15 text-amber-400', Icon: Pause },
  concluded: { label: 'Concluded', color: 'bg-blue-500/15 text-blue-400', Icon: Trophy },
}

function daysSince(dateStr: string | null): string {
  if (!dateStr) return ''
  const days = Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24))
  return `${days}d`
}

function totalImpressions(results: VariantResult[]): number {
  return results.reduce((s, r) => s + r.impressions, 0)
}

function ExperimentDetail({
  experiment: exp,
  onStart,
  onPause,
  onConclude,
}: {
  experiment: Experiment
  onStart: () => void
  onPause: () => void
  onConclude: () => void
}) {
  const cfg = statusConfig[exp.status]
  const StatusIcon = cfg.Icon
  const maxImpressions = Math.max(...exp.results.map((r) => r.impressions), 1)
  const maxRate = Math.max(...exp.results.map((r) => r.conversionRate), 1)

  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-card/60 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="secondary" className={cn('text-xs', cfg.color)}>
                <StatusIcon className="h-3 w-3 mr-1" />
                {cfg.label}
              </Badge>
              <span className="text-xs text-muted-foreground capitalize">{exp.goalMetric.replace('_', ' ')} goal</span>
            </div>
            <h2 className="text-base font-semibold">{exp.name}</h2>
            {exp.description && <p className="text-sm text-muted-foreground mt-1">{exp.description}</p>}
          </div>
          <div className="flex gap-2 flex-shrink-0">
            {exp.status === 'draft' && (
              <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={onStart}><Play className="h-3.5 w-3.5" /> Start</Button>
            )}
            {exp.status === 'running' && (
              <>
                <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={onPause}><Pause className="h-3.5 w-3.5" /> Pause</Button>
                <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={onConclude}><Trophy className="h-3.5 w-3.5" /> Conclude</Button>
              </>
            )}
            {exp.status === 'paused' && (
              <>
                <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={onStart}><Play className="h-3.5 w-3.5" /> Resume</Button>
                <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={onConclude}><Trophy className="h-3.5 w-3.5" /> Conclude</Button>
              </>
            )}
          </div>
        </div>
        <div className="flex gap-6 mt-4 pt-4 border-t text-xs text-muted-foreground">
          {exp.startedAt && <div><span className="text-foreground font-medium">Started</span><p>{new Date(exp.startedAt).toLocaleDateString()}</p></div>}
          {exp.concludedAt && <div><span className="text-foreground font-medium">Concluded</span><p>{new Date(exp.concludedAt).toLocaleDateString()}</p></div>}
          {exp.startedAt && !exp.concludedAt && <div><span className="text-foreground font-medium">Duration</span><p>{daysSince(exp.startedAt)} running</p></div>}
          <div><span className="text-foreground font-medium">Traffic split</span><p>{Math.round(exp.trafficSplit * 100)}% of visitors</p></div>
          <div><span className="text-foreground font-medium">Total impressions</span><p>{totalImpressions(exp.results).toLocaleString()}</p></div>
        </div>
      </div>

      {exp.results.length > 0 ? (
        <div className="rounded-xl border bg-card/60 overflow-hidden">
          <div className="px-5 py-3 border-b"><h3 className="text-sm font-medium">Variant Results</h3></div>
          <div className="divide-y">
            {exp.results.map((r) => (
              <div key={r.variantId} className={cn('px-5 py-4', r.isWinner && 'bg-emerald-500/5')}>
                <div className="flex items-center gap-3 mb-3">
                  {r.isWinner ? <Trophy className="h-4 w-4 text-emerald-400 flex-shrink-0" /> :
                   r.significant && (r.lift ?? 0) > 0 ? <TrendingUp className="h-4 w-4 text-amber-400 flex-shrink-0" /> :
                   <div className="h-4 w-4 flex-shrink-0" />}
                  <span className="text-sm font-medium">{r.name}</span>
                  {r.isWinner && <Badge className="text-[10px] h-4 bg-emerald-500/15 text-emerald-400 border-emerald-500/20">Winner</Badge>}
                  {r.significant && !r.isWinner && (r.lift ?? 0) > 0 && <Badge className="text-[10px] h-4 bg-amber-500/15 text-amber-400 border-amber-500/20">Significant</Badge>}
                </div>
                <div className="grid grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Impressions</p>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden mb-1">
                      <div className="h-full rounded-full bg-blue-500/60" style={{ width: `${(r.impressions / maxImpressions) * 100}%` }} />
                    </div>
                    <p className="text-sm font-medium tabular-nums">{r.impressions.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Conv. rate</p>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden mb-1">
                      <div className="h-full rounded-full bg-nexamind-500/60" style={{ width: `${(r.conversionRate / maxRate) * 100}%` }} />
                    </div>
                    <p className="text-sm font-medium tabular-nums">{r.conversionRate}%</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1.5">Lift vs control</p>
                    {r.lift !== null ? (
                      <p className={cn('text-sm font-semibold tabular-nums', r.lift > 0 ? 'text-emerald-400' : 'text-red-400')}>
                        {r.lift > 0 ? '+' : ''}{r.lift}%
                      </p>
                    ) : <p className="text-sm text-muted-foreground">—</p>}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1.5">Significance</p>
                    {r.pValue !== null ? (
                      <div className="flex items-center gap-1.5">
                        {r.significant ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <AlertCircle className="h-3.5 w-3.5 text-muted-foreground" />}
                        <span className={cn('text-sm font-medium', r.significant ? 'text-emerald-400' : 'text-muted-foreground')}>p={r.pValue}</span>
                      </div>
                    ) : <p className="text-sm text-muted-foreground">Control</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border bg-card/60 p-8 text-center text-muted-foreground">
          <FlaskConical className="h-8 w-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No data yet. Start the experiment to begin collecting results.</p>
        </div>
      )}
    </div>
  )
}

export default function ExperimentsPage() {
  const [experiments, setExperiments] = useState<Experiment[]>([])
  const [selected, setSelected] = useState<Experiment | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | Experiment['status']>('all')
  const [loading, setLoading] = useState(true)

  const fetchExperiments = async () => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }
    try {
      const { experiments: rows } = await experimentsApi.list(session.website.id)
      const mapped: Experiment[] = []
      for (const exp of rows) {
        let results: VariantResult[] = []
        try {
          const detail = await experimentsApi.get(exp.id)
          const rawResults = (detail as unknown as { results?: VariantResult[] }).results ?? []
          results = rawResults.map(r => ({
            ...r,
            name: exp.variants.find(v => v.id === r.variantId)?.name ?? r.variantId,
          }))
        } catch {}
        mapped.push({
          id: exp.id,
          name: exp.name,
          description: exp.hypothesis ?? undefined,
          status: exp.status,
          goalMetric: exp.goalMetric,
          trafficSplit: exp.trafficSplit,
          startedAt: exp.createdAt,
          concludedAt: exp.concludedAt,
          winnerId: exp.winner,
          results,
        })
      }
      setExperiments(mapped)
    } catch {}
    setLoading(false)
  }

  useEffect(() => { void fetchExperiments() }, [])

  const filtered = experiments.filter((e) => statusFilter === 'all' || e.status === statusFilter)
  const counts = {
    running: experiments.filter((e) => e.status === 'running').length,
    concluded: experiments.filter((e) => e.status === 'concluded').length,
    draft: experiments.filter((e) => e.status === 'draft').length,
  }

  const handleCreate = async (data: {
    name: string; description: string
    variants: Array<{ id: string; name: string; weight: number }>
    goalMetric: string
  }) => {
    const session = getAuthSession()
    if (!session?.website?.id) return
    try {
      await experimentsApi.create({
        websiteId: session.website.id,
        name: data.name,
        hypothesis: data.description,
        variants: data.variants,
        goalMetric: data.goalMetric,
      })
      void fetchExperiments()
    } catch {}
  }

  const changeStatus = async (id: string, status: Experiment['status']) => {
    try {
      if (status === 'paused') await experimentsApi.pause(id)
      else if (status === 'concluded') await experimentsApi.conclude(id)
    } catch {}
    setExperiments((prev) =>
      prev.map((e) => e.id === id ? { ...e, status, concludedAt: status === 'concluded' ? new Date().toISOString() : e.concludedAt } : e)
    )
    if (selected?.id === id) setSelected((prev) => prev ? { ...prev, status } : null)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold">Experiments</h1>
        {[1, 2, 3].map(i => <div key={i} className="h-24 rounded-xl border bg-card/60 animate-pulse" />)}
      </div>
    )
  }

  return (
    <div className="flex gap-6 h-[calc(100vh-8rem)]">
      <div className="w-[420px] flex-shrink-0 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Experiments</h1>
            <p className="text-sm text-muted-foreground mt-0.5">{counts.running} running · {counts.concluded} concluded</p>
          </div>
          <Button size="sm" className="gap-1.5 h-8 text-xs" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New test
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Running', value: counts.running, color: 'text-emerald-400' },
            { label: 'Concluded', value: counts.concluded, color: 'text-blue-400' },
            { label: 'Draft', value: counts.draft, color: 'text-muted-foreground' },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border bg-card/60 p-3 text-center">
              <p className={cn('text-xl font-semibold', s.color)}>{s.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="flex rounded-lg border overflow-hidden">
          {(['all', 'running', 'paused', 'concluded', 'draft'] as const).map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={cn('flex-1 px-2 py-1.5 text-xs font-medium capitalize transition-colors',
                statusFilter === s ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
              {s}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {filtered.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">No experiments found.</p>
          )}
          {filtered.map((exp) => {
            const cfg = statusConfig[exp.status]
            const StatusIcon = cfg.Icon
            const winner = exp.results.find((r) => r.isWinner)
            const topVariant = exp.results.filter((r) => r.lift !== null).sort((a, b) => (b.lift ?? 0) - (a.lift ?? 0))[0]
            return (
              <motion.button key={exp.id} layout onClick={() => setSelected(exp)}
                className={cn('w-full text-left rounded-xl border p-4 transition-all hover:border-nexamind-500/30 hover:bg-card/80',
                  selected?.id === exp.id ? 'border-nexamind-500/40 bg-card/80' : 'bg-card/60')}>
                <div className="flex items-start gap-3">
                  <StatusIcon className={cn('h-4 w-4 mt-0.5 flex-shrink-0', cfg.color.split(' ')[1])} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="secondary" className={cn('text-[10px] h-4', cfg.color)}>{cfg.label}</Badge>
                      {exp.startedAt && <span className="text-[10px] text-muted-foreground flex items-center gap-1"><Clock className="h-2.5 w-2.5" />{daysSince(exp.startedAt)}</span>}
                    </div>
                    <p className="text-sm font-medium leading-snug truncate">{exp.name}</p>
                    {exp.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{exp.description}</p>}
                    {totalImpressions(exp.results) > 0 && (
                      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                        <span>{totalImpressions(exp.results).toLocaleString()} impr.</span>
                        {winner ? <span className="text-emerald-400 flex items-center gap-1"><Trophy className="h-3 w-3" /> +{winner.lift?.toFixed(1)}%</span>
                        : topVariant?.significant ? <span className="text-amber-400 flex items-center gap-1"><TrendingUp className="h-3 w-3" /> +{topVariant.lift?.toFixed(1)}%</span>
                        : null}
                      </div>
                    )}
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
                </div>
              </motion.button>
            )
          })}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {!selected ? (
          <div className="h-full flex items-center justify-center text-muted-foreground">
            <div className="text-center"><FlaskConical className="h-12 w-12 mx-auto mb-3 opacity-20" /><p className="text-sm">Select an experiment to view results</p></div>
          </div>
        ) : (
          <ExperimentDetail experiment={selected}
            onStart={() => changeStatus(selected.id, 'running')}
            onPause={() => changeStatus(selected.id, 'paused')}
            onConclude={() => changeStatus(selected.id, 'concluded')} />
        )}
      </div>
      <CreateExperimentDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
    </div>
  )
}
