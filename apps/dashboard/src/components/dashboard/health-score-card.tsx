'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { TrendingUp } from 'lucide-react'
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, ResponsiveContainer } from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { websitesApi } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

function getScoreColor(score: number): string {
  if (score >= 80) return 'text-emerald-400'
  if (score >= 60) return 'text-amber-400'
  return 'text-red-400'
}

function getScoreLabel(score: number): string {
  if (score >= 80) return 'Good'
  if (score >= 60) return 'Needs attention'
  return 'Critical'
}

export function HealthScoreCard() {
  const [health, setHealth] = useState<{ overallScore: number; categories: Record<string, number> } | null>(null)
  const [insightCount, setInsightCount] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }
    const id = session.website.id

    websitesApi.health(id)
      .then((h) => {
        setHealth(h)
        // Derive insight count from score formula (100 - score) / 4
        const count = Math.round((100 - h.overallScore) / 4)
        setInsightCount(Math.max(0, count))
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="h-40 animate-pulse bg-muted rounded" />
        </CardContent>
      </Card>
    )
  }

  if (!health) return null

  const overallScore = health.overallScore
  const healthData = Object.entries(health.categories).map(([key, score]) => ({
    category: key.charAt(0).toUpperCase() + key.slice(1),
    score,
    fullMark: 100,
  }))

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-medium flex items-center justify-between">
          Website Health Score
          <div className="flex items-center gap-1.5 text-emerald-400 text-sm font-normal">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Live score</span>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-6">
          {/* Score ring */}
          <div className="relative flex-shrink-0">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="40" fill="none" stroke="hsl(var(--muted))" strokeWidth="8" />
              <motion.circle
                cx="50" cy="50" r="40" fill="none"
                stroke="hsl(238 100% 66%)" strokeWidth="8" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 40}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 40 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 40 * (1 - overallScore / 100) }}
                transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-2xl font-bold ${getScoreColor(overallScore)}`}>{overallScore}</span>
              <span className="text-[10px] text-muted-foreground">/100</span>
            </div>
          </div>

          {/* Radar chart */}
          <div className="flex-1 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={healthData}>
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarAngleAxis dataKey="category" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                <Radar name="Score" dataKey="score" stroke="hsl(238 100% 66%)" fill="hsl(238 100% 66%)" fillOpacity={0.15} strokeWidth={1.5} />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Score breakdown */}
          <div className="space-y-2 flex-shrink-0">
            {healthData.map(({ category, score }) => (
              <div key={category} className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground w-20">{category}</span>
                <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-nexamind-500"
                    initial={{ width: 0 }}
                    animate={{ width: `${score}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut', delay: 0.1 }}
                  />
                </div>
                <span className={`font-medium w-6 ${getScoreColor(score)}`}>{score}</span>
              </div>
            ))}
          </div>
        </div>

        <p className={`text-xs mt-3 ${getScoreColor(overallScore)}`}>
          {getScoreLabel(overallScore)} — AI has{' '}
          <span className="font-semibold">{insightCount} actionable recommendations</span> to improve your score
        </p>
      </CardContent>
    </Card>
  )
}
