import { SkeletonCard } from '@/components/ui/skeleton-card'

export default function OverviewLoading() {
  return (
    <div className="space-y-6">
      <div>
        <div className="h-7 w-24 rounded-lg bg-muted animate-pulse" />
        <div className="h-4 w-48 rounded-lg bg-muted animate-pulse mt-1" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} className="h-28" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <SkeletonCard className="h-64" />
          <SkeletonCard className="h-80" />
        </div>
        <div className="space-y-6">
          <SkeletonCard className="h-48" />
          <SkeletonCard className="h-96" />
        </div>
      </div>
    </div>
  )
}
