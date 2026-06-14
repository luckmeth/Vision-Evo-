'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Monitor, Smartphone, Tablet, ZoomIn, ZoomOut, Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { heatmapsApi } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

interface HeatPoint {
  x: number
  y: number
  value: number
}

type Device = 'desktop' | 'mobile' | 'tablet'

function drawHeatmap(ctx: CanvasRenderingContext2D, points: HeatPoint[], width: number, height: number) {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#0a0a1a'
  ctx.fillRect(0, 0, width, height)

  const maxValue = Math.max(...points.map(p => p.value), 1)

  for (const pt of points) {
    const intensity = pt.value / maxValue
    const radius = 8 + intensity * 20
    const gradient = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, radius)
    gradient.addColorStop(0, `rgba(99, 102, 241, ${intensity * 0.8})`)
    gradient.addColorStop(0.5, `rgba(139, 92, 246, ${intensity * 0.3})`)
    gradient.addColorStop(1, 'rgba(139, 92, 246, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(pt.x - radius, pt.y - radius, radius * 2, radius * 2)
  }
}

export function HeatmapViewer() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [points, setPoints] = useState<HeatPoint[]>([])
  const [totalClicks, setTotalClicks] = useState(0)
  const [loading, setLoading] = useState(true)
  const [device, setDevice] = useState<Device>('desktop')
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }

    heatmapsApi.clicks(session.website.id, undefined, 30)
      .then(({ points: pts, totalClicks: tc }) => {
        setPoints(pts)
        setTotalClicks(tc)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const w = device === 'mobile' ? 375 : device === 'tablet' ? 768 : 640
    const h = device === 'mobile' ? 812 : 700
    canvas.width = w
    canvas.height = h

    drawHeatmap(ctx, points, w, h)
  }, [points, device])

  const dimensions = { desktop: { w: 640, h: 700 }, mobile: { w: 375, h: 812 }, tablet: { w: 768, h: 700 } }
  const dim = dimensions[device]

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium">Click Heatmap</CardTitle>
          <div className="flex items-center gap-2">
            {([
              { type: 'desktop' as Device, icon: Monitor },
              { type: 'tablet' as Device, icon: Tablet },
              { type: 'mobile' as Device, icon: Smartphone },
            ]).map(({ type, icon: Icon }) => (
              <Button key={type} variant={device === type ? 'secondary' : 'ghost'} size="sm" className="h-7 w-7 p-0"
                onClick={() => setDevice(type)}>
                <Icon className="h-3.5 w-3.5" />
              </Button>
            ))}
            <div className="h-4 w-px bg-border mx-1" />
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setZoom(z => Math.min(z + 0.2, 2))}>
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setZoom(z => Math.max(z - 0.2, 0.6))}>
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-[500px] animate-pulse bg-muted rounded-lg" />
        ) : (
          <>
            <div className="relative rounded-lg overflow-hidden border bg-[#0a0a1a] flex items-center justify-center" style={{ height: 500 }}>
              <canvas ref={canvasRef} className="max-w-full max-h-full" style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }} />
            </div>
            <div className="flex items-center justify-between mt-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5"><Eye className="h-3 w-3" /> {totalClicks.toLocaleString()} click events</span>
                <span>Last 30 days</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-20 rounded-full bg-gradient-to-r from-transparent via-nexamind-500/50 to-nexamind-500" />
                <span>Low → High density</span>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
