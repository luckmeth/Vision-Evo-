'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X, Zap, CheckCircle2, XCircle, ThumbsUp, ThumbsDown, Code2,
  ExternalLink, Clock, AlertTriangle, Lightbulb, TrendingDown,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { insightsApi, type Insight, type Recommendation } from '@/lib/api'

interface InsightDetailPanelProps {
  insightId: string | null
  onClose: () => void
  onApprove: (id: string) => void
  onDismiss: (id: string) => void
}

const categoryColors: Record<string, string> = {
  ux: 'bg-blue-500/15 text-blue-400',
  performance: 'bg-orange-500/15 text-orange-400',
  seo: 'bg-green-500/15 text-green-400',
  conversion: 'bg-nexamind-500/15 text-nexamind-400',
  security: 'bg-red-500/15 text-red-400',
}

const severityIcon = (score: number) => {
  if (score >= 0.8) return <AlertTriangle className="h-4 w-4 text-red-400" />
  if (score >= 0.5) return <TrendingDown className="h-4 w-4 text-amber-400" />
  return <Lightbulb className="h-4 w-4 text-blue-400" />
}

export function InsightDetailPanel({ insightId, onClose, onApprove, onDismiss }: InsightDetailPanelProps) {
  const [insight, setInsight] = useState<Insight | null>(null)
  const [recs, setRecs] = useState<Recommendation[]>([])
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'overview' | 'code'>('overview')
  const [actioning, setActioning] = useState<string | null>(null)
  const [applied, setApplied] = useState<string | null>(null)

  useEffect(() => {
    if (!insightId) return
    setLoading(true)
    setActiveTab('overview')
    insightsApi.get(insightId).then(({ insight: ins, recommendations }) => {
      setInsight(ins)
      setRecs(recommendations)
    }).finally(() => setLoading(false))
  }, [insightId])

  const handleApprove = async () => {
    if (!insight) return
    setActioning('approve')
    const res = await insightsApi.apply(insight.id).catch(() => null)
    if (res?.ok) {
      setApplied(
        codeRec
          ? 'Applied — change recorded in the Evolution timeline. Copy the patch below into your code and push to deploy.'
          : 'Applied — change recorded in the Evolution timeline.'
      )
      setTimeout(() => { onApprove(insight.id); setApplied(null) }, 2200)
    } else {
      onApprove(insight.id)
    }
    setActioning(null)
  }

  const handleDismiss = async () => {
    if (!insight) return
    setActioning('dismiss')
    await insightsApi.dismiss(insight.id).catch(() => null)
    onDismiss(insight.id)
    setActioning(null)
  }

  const handleFeedback = async (feedback: 'positive' | 'negative') => {
    if (!insight) return
    await insightsApi.feedback(insight.id, feedback).catch(() => null)
  }

  const codeRec = recs.find((r) => r.codePatch)

  return (
    <AnimatePresence>
      {insightId && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 h-full w-[520px] bg-background border-l z-50 flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">Insight Detail</span>
                {insight && (
                  <Badge variant="secondary" className={cn('text-xs', categoryColors[insight.category] ?? 'bg-muted')}>
                    {insight.category.toUpperCase()}
                  </Badge>
                )}
              </div>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {loading && (
              <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                Analyzing insight…
              </div>
            )}

            {!loading && insight && (
              <>
                {/* Content */}
                <div className="flex-1 overflow-y-auto">
                  {/* Title block */}
                  <div className="px-6 py-5 border-b">
                    <div className="flex items-start gap-3">
                      {severityIcon(insight.impactScore)}
                      <div>
                        <h2 className="text-sm font-semibold leading-snug mb-1">{insight.title}</h2>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span>{insight.agent}</span>
                          <span>·</span>
                          <span>{new Date(insight.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    {/* Score bars */}
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-muted-foreground">Impact</span>
                          <span className="font-medium">{Math.round(insight.impactScore * 100)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-nexamind-500 to-nexamind-400"
                            style={{ width: `${insight.impactScore * 100}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-muted-foreground">Confidence</span>
                          <span className="font-medium">{Math.round(insight.confidence * 100)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${insight.confidence * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Tabs */}
                  {codeRec && (
                    <div className="flex px-6 pt-4 gap-4 border-b">
                      {(['overview', 'code'] as const).map((tab) => (
                        <button
                          key={tab}
                          onClick={() => setActiveTab(tab)}
                          className={cn(
                            'pb-3 text-sm font-medium border-b-2 transition-colors capitalize',
                            activeTab === tab
                              ? 'border-nexamind-500 text-foreground'
                              : 'border-transparent text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {tab === 'code' ? 'Code Fix' : 'Overview'}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="px-6 py-4">
                    {activeTab === 'overview' && (
                      <div className="space-y-4">
                        <div>
                          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                            Root Cause Analysis
                          </h3>
                          <p className="text-sm text-foreground leading-relaxed">{insight.description}</p>
                        </div>

                        {codeRec && (
                          <div className="rounded-lg border bg-emerald-500/5 border-emerald-500/20 p-3">
                            <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium mb-1">
                              <Zap className="h-3.5 w-3.5" />
                              Auto-fix available
                            </div>
                            <p className="text-xs text-muted-foreground">
                              This issue can be resolved automatically. Review the code fix tab before approving.
                            </p>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="mt-2 h-6 text-xs text-emerald-400 px-0 gap-1 hover:text-emerald-300"
                              onClick={() => setActiveTab('code')}
                            >
                              <Code2 className="h-3 w-3" /> View code fix
                            </Button>
                          </div>
                        )}

                        {/* Feedback */}
                        <div className="pt-2 border-t">
                          <p className="text-xs text-muted-foreground mb-2">Was this insight useful?</p>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs gap-1.5"
                              onClick={() => handleFeedback('positive')}
                            >
                              <ThumbsUp className="h-3 w-3" /> Yes
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs gap-1.5"
                              onClick={() => handleFeedback('negative')}
                            >
                              <ThumbsDown className="h-3 w-3" /> No
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === 'code' && codeRec && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                            Proposed Code Patch
                          </h3>
                          {codeRec.prUrl && (
                            <a
                              href={codeRec.prUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-1 text-xs text-nexamind-400 hover:underline"
                            >
                              View PR <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <div className="rounded-lg bg-zinc-950 border border-zinc-800 p-4 overflow-x-auto">
                          <pre className="text-xs text-zinc-300 font-mono whitespace-pre-wrap leading-relaxed">
                            {codeRec.codePatch}
                          </pre>
                        </div>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Estimated implementation time: ~5 minutes
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {applied && (
                  <div className="px-6 py-3 border-t bg-emerald-500/5 flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-emerald-300 leading-relaxed">{applied}</p>
                  </div>
                )}

                {/* Actions footer */}
                {insight.status === 'active' && (
                  <div className="px-6 py-4 border-t flex items-center gap-3">
                    <Button
                      className="flex-1 gap-2"
                      onClick={handleApprove}
                      disabled={actioning !== null}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {actioning === 'approve' ? 'Approving…' : 'Approve & Apply'}
                    </Button>
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={handleDismiss}
                      disabled={actioning !== null}
                    >
                      <XCircle className="h-4 w-4" />
                      Dismiss
                    </Button>
                  </div>
                )}

                {insight.status !== 'active' && (
                  <div className="px-6 py-4 border-t">
                    <Badge
                      variant="secondary"
                      className={cn(
                        'text-xs',
                        insight.status === 'approved' && 'bg-emerald-500/15 text-emerald-400',
                        insight.status === 'dismissed' && 'bg-muted text-muted-foreground',
                        insight.status === 'deployed' && 'bg-blue-500/15 text-blue-400',
                      )}
                    >
                      {insight.status.charAt(0).toUpperCase() + insight.status.slice(1)}
                    </Badge>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
