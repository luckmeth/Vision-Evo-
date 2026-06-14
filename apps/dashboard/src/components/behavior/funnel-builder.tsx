'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, Trash2, TrendingDown, Users, ArrowDown, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { sessionsApi } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

interface FunnelStep {
  id: string
  url: string
  label: string
  sessions: number
}

function getDropoff(current: number, previous: number): number {
  if (previous === 0) return 0
  return Math.round((1 - current / previous) * 100)
}

function getBarWidth(sessions: number, max: number): number {
  if (max === 0) return 8
  return Math.max(8, (sessions / max) * 100)
}

const DROPOFF_COLORS = ['bg-emerald-500', 'bg-yellow-500', 'bg-orange-500', 'bg-red-500']

export function FunnelBuilder() {
  const [steps, setSteps] = useState<FunnelStep[]>([
    { id: '1', url: '/', label: 'Landing page', sessions: 0 },
    { id: '2', url: '/pricing', label: 'Pricing page', sessions: 0 },
    { id: '3', url: '/checkout', label: 'Checkout', sessions: 0 },
  ])
  const [newUrl, setNewUrl] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [loading, setLoading] = useState(false)

  const analyze = async () => {
    const session = getAuthSession()
    if (!session?.website?.id || steps.length < 2) return

    setLoading(true)
    try {
      const urls = steps.map(s => s.url)
      const { funnel } = await sessionsApi.funnel(session.website.id, urls, 30)
      setSteps(prev => prev.map((s, i) => ({
        ...s,
        sessions: funnel[i]?.sessions ?? 0,
      })))
    } catch {}
    setLoading(false)
  }

  useEffect(() => { void analyze() }, [])

  const maxSessions = steps[0]?.sessions ?? 1

  const addStep = () => {
    if (!newUrl) return
    setSteps(prev => [...prev, { id: String(Date.now()), url: newUrl, label: newLabel || newUrl, sessions: 0 }])
    setNewUrl('')
    setNewLabel('')
  }

  const removeStep = (id: string) => setSteps(prev => prev.filter(s => s.id !== id))

  const overallConversion = steps.length >= 2 && maxSessions > 0
    ? Math.round(((steps[steps.length - 1]?.sessions ?? 0) / maxSessions) * 100)
    : 0

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium">Funnel Analysis</CardTitle>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Overall conversion:</span>
              <span className="font-semibold text-nexamind-400">{overallConversion}%</span>
            </div>
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={analyze} disabled={loading}>
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> Analyze
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-1">
            {steps.map((step, i) => {
              const prev = steps[i - 1]
              const dropoff = prev ? getDropoff(step.sessions, prev.sessions) : 0
              const barW = getBarWidth(step.sessions, maxSessions)
              const colorClass = DROPOFF_COLORS[Math.min(Math.floor(dropoff / 25), 3)] ?? DROPOFF_COLORS[0]

              return (
                <div key={step.id}>
                  {i > 0 && (
                    <div className="flex items-center gap-2 py-1.5 px-3">
                      <ArrowDown className="h-3.5 w-3.5 text-muted-foreground" />
                      <div className="flex-1 h-px bg-border" />
                      <span className={`text-xs font-medium ${dropoff > 50 ? 'text-red-400' : dropoff > 25 ? 'text-orange-400' : 'text-muted-foreground'}`}>
                        {dropoff}% dropped off
                      </span>
                      <TrendingDown className={`h-3 w-3 ${dropoff > 50 ? 'text-red-400' : 'text-muted-foreground'}`} />
                    </div>
                  )}
                  <motion.div layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="relative group">
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-[10px] font-bold text-muted-foreground flex-shrink-0">{i + 1}</div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-medium">{step.label}</span>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><Users className="h-3 w-3" />{step.sessions.toLocaleString()}</span>
                            <button onClick={() => removeStep(step.id)} className="opacity-0 group-hover:opacity-100 transition-opacity text-red-400 hover:text-red-300"><Trash2 className="h-3 w-3" /></button>
                          </div>
                        </div>
                        <div className="h-8 bg-muted/40 rounded-lg overflow-hidden relative">
                          <motion.div className={`h-full rounded-lg ${colorClass} opacity-80`} initial={{ width: 0 }} animate={{ width: `${barW}%` }} transition={{ duration: 0.6, ease: 'easeOut', delay: i * 0.1 }} />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium">{maxSessions > 0 ? Math.round((step.sessions / maxSessions) * 100) : 0}%</span>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5">{step.url}</p>
                      </div>
                    </div>
                  </motion.div>
                </div>
              )
            })}
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Add funnel step</p>
              <Input placeholder="Page URL (e.g. /checkout)" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Label (optional)" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className="h-8 text-xs" onKeyDown={(e) => e.key === 'Enter' && addStep()} />
              <Button size="sm" className="w-full h-7 gap-1 text-xs" onClick={addStep}><Plus className="h-3 w-3" /> Add step</Button>
            </div>
            {maxSessions === 0 && (
              <div className="p-3 rounded-lg bg-muted/40 border text-xs text-muted-foreground text-center">
                No funnel data yet. Events will appear once the SDK is tracking pageviews on your site.
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
