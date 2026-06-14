'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Brain, TrendingUp, CheckCircle2, XCircle, Lightbulb,
  BarChart3, Zap, Shield, Globe, Sparkles,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { insightsApi, analyticsApi, type Insight } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

interface AgentStats {
  name: string
  icon: typeof Lightbulb
  color: string
  bg: string
  insights: number
  accepted: number
  rejected: number
  avgConfidence: number
}

const AGENT_META: Record<string, { icon: typeof Lightbulb; color: string; bg: string }> = {
  'UX Intelligence Agent': { icon: Lightbulb, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
  'UX Agent': { icon: Lightbulb, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
  'Performance Intelligence Agent': { icon: Zap, color: 'text-orange-400', bg: 'bg-orange-500/10 border-orange-500/20' },
  'Performance Agent': { icon: Zap, color: 'text-orange-400', bg: 'bg-orange-500/10 border-orange-500/20' },
  'SEO Intelligence Agent': { icon: Globe, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
  'SEO Agent': { icon: Globe, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
  'Developer Agent': { icon: Shield, color: 'text-nexamind-400', bg: 'bg-nexamind-500/10 border-nexamind-500/20' },
}

function deriveAgentStats(insights: Insight[]): AgentStats[] {
  const map = new Map<string, { total: number; accepted: number; rejected: number; confSum: number }>()

  for (const i of insights) {
    const agent = i.agent
    const entry = map.get(agent) ?? { total: 0, accepted: 0, rejected: 0, confSum: 0 }
    entry.total++
    entry.confSum += i.confidence
    if (i.status === 'approved' || i.status === 'deployed') entry.accepted++
    if (i.status === 'dismissed') entry.rejected++
    map.set(agent, entry)
  }

  return Array.from(map.entries()).map(([name, s]) => {
    const meta = AGENT_META[name] ?? { icon: Brain, color: 'text-muted-foreground', bg: 'bg-muted/50' }
    return {
      name,
      icon: meta.icon,
      color: meta.color,
      bg: meta.bg,
      insights: s.total,
      accepted: s.accepted,
      rejected: s.rejected,
      avgConfidence: s.total > 0 ? Math.round((s.confSum / s.total) * 100) : 0,
    }
  }).sort((a, b) => b.insights - a.insights)
}

export default function LearningPage() {
  const [agentStats, setAgentStats] = useState<AgentStats[]>([])
  const [totalInsights, setTotalInsights] = useState(0)
  const [overview, setOverview] = useState<{ conversionRate: number; totalSessions: number } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }
    const id = session.website.id

    Promise.all([
      insightsApi.list(id),
      analyticsApi.overview(id, '30d'),
    ]).then(([{ insights }, ov]) => {
      const stats = deriveAgentStats(insights)
      setAgentStats(stats)
      setTotalInsights(insights.length)
      setOverview(ov)
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  const totalAccepted = agentStats.reduce((s, a) => s + a.accepted, 0)
  const acceptanceRate = totalInsights > 0 ? Math.round((totalAccepted / totalInsights) * 100) : 0

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold flex items-center gap-2"><Brain className="h-5 w-5 text-nexamind-400" /> AI Learning Center</h1>
        {[1, 2, 3].map(i => <div key={i} className="h-32 rounded-xl border bg-card/60 animate-pulse" />)}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Brain className="h-5 w-5 text-nexamind-400" /> AI Learning Center
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            What your AI agents have learned from {totalInsights} insights
          </p>
        </div>
        <Badge className="text-xs bg-nexamind-500/15 text-nexamind-400 border-nexamind-500/20 gap-1.5">
          <Sparkles className="h-3 w-3" /> Self-improving
        </Badge>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Total Insights', value: totalInsights, icon: Lightbulb, color: 'text-nexamind-400' },
          { label: 'Acceptance Rate', value: `${acceptanceRate}%`, icon: CheckCircle2, color: 'text-emerald-400' },
          { label: 'Active Agents', value: agentStats.length, icon: Brain, color: 'text-blue-400' },
          { label: 'Conversion Rate', value: overview ? `${overview.conversionRate}%` : '—', icon: BarChart3, color: 'text-purple-400' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-xl border bg-card/60 p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-muted-foreground">{label}</p>
              <Icon className={cn('h-3.5 w-3.5', color)} />
            </div>
            <p className={cn('text-2xl font-semibold', color)}>{value}</p>
          </div>
        ))}
      </div>

      {agentStats.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Brain className="h-10 w-10 mx-auto mb-3 opacity-20" />
          <p className="text-sm">No agent data yet. Insights will appear once agents analyze your website.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {agentStats.map((agent) => {
            const AgentIcon = agent.icon
            const acceptRate = agent.insights > 0 ? Math.round((agent.accepted / agent.insights) * 100) : 0
            return (
              <motion.div key={agent.name} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className={cn('rounded-xl border p-4', agent.bg)}>
                <div className="flex items-start gap-3 mb-3">
                  <div className="p-2 rounded-lg bg-background/60">
                    <AgentIcon className={cn('h-4 w-4', agent.color)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">{agent.name}</p>
                    <p className="text-xs text-muted-foreground">{agent.insights} insights generated</p>
                  </div>
                </div>
                <div className="mb-3">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-muted-foreground">Acceptance rate</span>
                    <span className="font-semibold text-emerald-400">{acceptRate}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-background/60 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${acceptRate}%` }} />
                  </div>
                  <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                    <span className="text-emerald-400">{agent.accepted} accepted</span>
                    <span className="text-red-400">{agent.rejected} rejected</span>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-muted-foreground">Avg confidence</span>
                    <span className="font-medium">{agent.avgConfidence}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-background/60 overflow-hidden">
                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${agent.avgConfidence}%` }} />
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}
