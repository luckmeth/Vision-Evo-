'use client'

import { useEffect, useState } from 'react'
import { FlaskConical, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { experimentsApi, type Experiment } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

function daysLeft(createdAt: string): number {
  const created = new Date(createdAt).getTime()
  const elapsed = (Date.now() - created) / 86400_000
  return Math.max(0, Math.round(14 - elapsed))
}

export function ActiveExperimentsCard() {
  const [experiments, setExperiments] = useState<Experiment[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }

    experimentsApi.list(session.website.id)
      .then(({ experiments: rows }) => {
        // Show running first, then concluded, skip drafts
        const sorted = rows
          .filter((e) => e.status !== 'draft')
          .sort((a, b) => {
            if (a.status === 'running' && b.status !== 'running') return -1
            if (b.status === 'running' && a.status !== 'running') return 1
            return 0
          })
          .slice(0, 3)
        setExperiments(sorted)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 space-y-3">
          {[0, 1].map((i) => <div key={i} className="h-16 animate-pulse bg-muted rounded-lg" />)}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-medium flex items-center justify-between">
          Experiments
          <Button variant="ghost" size="sm" className="text-xs h-7 gap-1 text-muted-foreground" asChild>
            <a href="/experiments">View all <ArrowRight className="h-3 w-3" /></a>
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {experiments.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">No active experiments yet.</p>
        ) : (
          experiments.map((exp) => {
            const winnerId = exp.winner
            const winnerVariant = winnerId
              ? exp.variants.find((v) => v.id === winnerId)
              : null

            return (
              <div key={exp.id} className="p-3 rounded-lg border bg-card/60 space-y-2">
                <div className="flex items-start gap-2">
                  <FlaskConical className="h-4 w-4 text-nexamind-400 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium leading-snug">{exp.name}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] text-muted-foreground">
                        {exp.variants.length} variants · {Math.round(exp.trafficSplit * 100)}% traffic
                      </span>
                      {winnerVariant ? (
                        <span className="text-[10px] font-semibold text-emerald-400 ml-auto">
                          Winner: {winnerVariant.name}
                        </span>
                      ) : exp.status === 'running' ? (
                        <span className="text-[10px] text-amber-400 ml-auto">
                          {daysLeft(exp.createdAt)}d remaining
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground ml-auto capitalize">
                          {exp.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex h-1 rounded-full overflow-hidden gap-0.5">
                  {exp.variants.map((_, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-full"
                      style={{ backgroundColor: `hsl(${238 + i * 30} 100% ${60 + i * 10}%)` }}
                    />
                  ))}
                </div>
              </div>
            )
          })
        )}

        <Button variant="outline" size="sm" className="w-full h-8 text-xs border-dashed" asChild>
          <a href="/experiments">+ New experiment</a>
        </Button>
      </CardContent>
    </Card>
  )
}
