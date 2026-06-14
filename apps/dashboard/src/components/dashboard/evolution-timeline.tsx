'use client'

import { useEffect, useState } from 'react'
import { TrendingUp, CheckCircle2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { websitesApi, type Evolution } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

function fmtDate(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function impactSummary(impact: Record<string, string> | null): string | null {
  if (!impact) return null
  const entries = Object.values(impact)
  return entries[0] ?? null
}

export function EvolutionTimeline() {
  const [evolutions, setEvolutions] = useState<Evolution[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }

    websitesApi.evolution(session.website.id)
      .then(({ evolutions: rows }) => {
        // Most recent first, show last 6
        const sorted = [...rows].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ).slice(0, 6)
        setEvolutions(sorted)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 space-y-4">
          {[0, 1, 2, 4].map((i) => <div key={i} className="h-10 animate-pulse bg-muted rounded" />)}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-medium">Evolution Timeline</CardTitle>
      </CardHeader>
      <CardContent>
        {evolutions.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">No evolutions deployed yet.</p>
        ) : (
          <div className="relative">
            <div className="absolute left-[15px] top-2 bottom-2 w-px bg-border" />
            <div className="space-y-4">
              {evolutions.map((ev) => {
                const impact = impactSummary(ev.impact)
                return (
                  <div key={ev.id} className="flex gap-3 relative">
                    <div className="w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center flex-shrink-0 z-10">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                      <p className="text-xs font-medium leading-snug">{ev.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-muted-foreground">{fmtDate(ev.createdAt)}</span>
                        {ev.autoApplied && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-nexamind-500/15 text-nexamind-400">
                            Auto
                          </span>
                        )}
                        {impact && (
                          <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-0.5 ml-auto">
                            <TrendingUp className="h-2.5 w-2.5" />
                            {impact}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
