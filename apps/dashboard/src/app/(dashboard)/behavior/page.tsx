import { Suspense } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { HeatmapViewer } from '@/components/behavior/heatmap-viewer'
import { SessionList } from '@/components/behavior/session-list'
import { FunnelBuilder } from '@/components/behavior/funnel-builder'
import { ScrollDepthChart } from '@/components/behavior/scroll-depth-chart'
import { SkeletonCard } from '@/components/ui/skeleton-card'

export default function BehaviorPage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Behavior</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Visualize how users interact with your website
        </p>
      </div>

      <Tabs defaultValue="heatmap" className="space-y-6">
        <TabsList className="bg-muted/50">
          <TabsTrigger value="heatmap">Heatmaps</TabsTrigger>
          <TabsTrigger value="sessions">Session Replays</TabsTrigger>
          <TabsTrigger value="funnels">Funnels</TabsTrigger>
          <TabsTrigger value="scroll">Scroll Depth</TabsTrigger>
        </TabsList>

        <TabsContent value="heatmap">
          <Suspense fallback={<SkeletonCard className="h-[600px]" />}>
            <HeatmapViewer />
          </Suspense>
        </TabsContent>

        <TabsContent value="sessions">
          <Suspense fallback={<SkeletonCard className="h-[500px]" />}>
            <SessionList />
          </Suspense>
        </TabsContent>

        <TabsContent value="funnels">
          <Suspense fallback={<SkeletonCard className="h-[500px]" />}>
            <FunnelBuilder />
          </Suspense>
        </TabsContent>

        <TabsContent value="scroll">
          <Suspense fallback={<SkeletonCard className="h-[400px]" />}>
            <ScrollDepthChart />
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  )
}
