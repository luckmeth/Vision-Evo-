import { Suspense } from 'react'
import { HealthScoreCard } from '@/components/dashboard/health-score-card'
import { InsightsFeed } from '@/components/dashboard/insights-feed'
import { MetricsGrid } from '@/components/dashboard/metrics-grid'
import { ActiveExperimentsCard } from '@/components/dashboard/active-experiments-card'
import { EvolutionTimeline } from '@/components/dashboard/evolution-timeline'
import { SkeletonCard } from '@/components/ui/skeleton-card'

export default function OverviewPage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Your website intelligence summary
        </p>
      </div>

      {/* Metrics row */}
      <Suspense fallback={<SkeletonCard className="h-28" />}>
        <MetricsGrid />
      </Suspense>

      {/* Main 2-col layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Health score + insights — 2 cols */}
        <div className="lg:col-span-2 space-y-6">
          <Suspense fallback={<SkeletonCard className="h-64" />}>
            <HealthScoreCard />
          </Suspense>
          <Suspense fallback={<SkeletonCard className="h-80" />}>
            <InsightsFeed />
          </Suspense>
        </div>

        {/* Sidebar — 1 col */}
        <div className="space-y-6">
          <Suspense fallback={<SkeletonCard className="h-48" />}>
            <ActiveExperimentsCard />
          </Suspense>
          <Suspense fallback={<SkeletonCard className="h-96" />}>
            <EvolutionTimeline />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
