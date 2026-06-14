'use client'

import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  X, Play, Pause, SkipBack, SkipForward, Volume2, Maximize2,
  Clock, MousePointerClick, ArrowLeft
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDuration } from '@/lib/utils'

interface SessionPlayerProps {
  session: {
    sessionId: string
    durationMs: number
    pageviews: number
    clicks: number
    device: string
    path: string[]
  }
  onClose: () => void
}

export function SessionPlayer({ session, onClose }: SessionPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [speed, setSpeed] = useState(1)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (isPlaying) {
      intervalRef.current = setInterval(() => {
        setProgress((p) => {
          if (p >= 100) {
            setIsPlaying(false)
            return 100
          }
          return p + (0.1 * speed)
        })
      }, 100)
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [isPlaying, speed])

  const currentTimeMs = (progress / 100) * session.durationMs

  // Simulated events timeline
  const events = [
    { time: 5, type: 'pageview', label: 'Landed on /' },
    { time: 12, type: 'click', label: 'Clicked nav logo' },
    { time: 28, type: 'scroll', label: 'Scrolled 80% of hero' },
    { time: 45, type: 'click', label: 'Clicked "View pricing"' },
    { time: 58, type: 'pageview', label: 'Visited /pricing' },
    { time: 72, type: 'rage_click', label: '😤 Rage clicked CTA (×4)' },
    { time: 89, type: 'click', label: 'Clicked "Sign up"' },
    { time: 98, type: 'pageview', label: 'Visited /signup' },
  ]

  const currentEventIdx = events.findIndex(
    (e) => (e.time / 100) * session.durationMs > currentTimeMs
  ) - 1

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <CardTitle className="text-base font-medium">
            Session Replay
          </CardTitle>
          <code className="text-xs text-muted-foreground font-mono">
            {session.sessionId.slice(0, 20)}
          </code>
          <div className="flex items-center gap-3 ml-auto text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {formatDuration(session.durationMs)}
            </span>
            <span className="flex items-center gap-1">
              <MousePointerClick className="h-3.5 w-3.5" />
              {session.clicks} clicks
            </span>
            <span>{session.pageviews} pages</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="flex" style={{ height: 540 }}>
          {/* Browser simulation */}
          <div className="flex-1 bg-slate-950 flex flex-col">
            {/* Browser chrome */}
            <div className="flex items-center gap-2 px-4 py-2 bg-slate-900 border-b border-slate-800">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-red-500/60" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/60" />
                <div className="w-3 h-3 rounded-full bg-green-500/60" />
              </div>
              <div className="flex-1 mx-4 h-6 rounded bg-slate-800 flex items-center px-3 text-xs text-slate-400">
                {session.path[Math.floor(progress / 100 * (session.path.length - 1))] ?? '/'}
              </div>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-slate-400">
                <Maximize2 className="h-3 w-3" />
              </Button>
            </div>

            {/* Page content area */}
            <div className="flex-1 relative overflow-hidden">
              {/* Simulated page */}
              <div className="absolute inset-0 flex flex-col">
                <div className="h-14 bg-slate-900 border-b border-slate-800 flex items-center px-6 gap-6">
                  <div className="w-24 h-4 rounded bg-slate-700" />
                  <div className="flex gap-4 ml-8">
                    {[1,2,3,4].map(i => (
                      <div key={i} className="w-14 h-3 rounded bg-slate-700" />
                    ))}
                  </div>
                  <div className="ml-auto w-20 h-7 rounded bg-nexamind-600/60" />
                </div>
                <div className="flex-1 flex items-center justify-center bg-gradient-to-b from-slate-950 to-slate-900 p-8">
                  <div className="text-center space-y-4">
                    <div className="w-64 h-8 rounded bg-slate-700 mx-auto" />
                    <div className="w-48 h-4 rounded bg-slate-800 mx-auto" />
                    <div className="w-32 h-10 rounded bg-nexamind-600 mx-auto mt-6" />
                  </div>
                </div>
              </div>

              {/* Animated cursor */}
              {isPlaying && (
                <motion.div
                  className="absolute w-4 h-4 pointer-events-none z-10"
                  animate={{
                    x: 200 + Math.sin(progress * 0.3) * 150,
                    y: 150 + Math.cos(progress * 0.2) * 100,
                  }}
                  transition={{ duration: 0.5 }}
                >
                  <svg viewBox="0 0 24 24" fill="white" stroke="black" strokeWidth="1">
                    <path d="M4 0l16 12-7 1-4 8-5-21z" />
                  </svg>
                </motion.div>
              )}

              {/* Click ripple */}
              {isPlaying && Math.floor(progress) % 15 === 0 && (
                <motion.div
                  key={Math.floor(progress)}
                  className="absolute w-8 h-8 rounded-full border-2 border-nexamind-400 pointer-events-none"
                  style={{
                    left: 200 + Math.sin(progress * 0.3) * 150 - 16,
                    top: 150 + Math.cos(progress * 0.2) * 100 - 16,
                  }}
                  initial={{ scale: 0, opacity: 1 }}
                  animate={{ scale: 2, opacity: 0 }}
                  transition={{ duration: 0.4 }}
                />
              )}
            </div>
          </div>

          {/* Events sidebar */}
          <div className="w-56 border-l bg-card/60 flex flex-col">
            <div className="px-4 py-3 border-b">
              <p className="text-xs font-medium">Event Timeline</p>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {events.map((event, i) => {
                const isPast = i <= currentEventIdx
                const isCurrent = i === currentEventIdx
                return (
                  <motion.div
                    key={i}
                    className={`flex items-start gap-2 p-2 rounded-lg text-xs transition-colors ${
                      isCurrent
                        ? 'bg-nexamind-500/20 text-nexamind-300'
                        : isPast
                        ? 'text-muted-foreground'
                        : 'text-muted-foreground/40'
                    }`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full mt-1 flex-shrink-0 ${
                      event.type === 'rage_click' ? 'bg-red-400' :
                      event.type === 'click' ? 'bg-nexamind-400' :
                      event.type === 'pageview' ? 'bg-emerald-400' :
                      'bg-muted-foreground'
                    }`} />
                    <div>
                      <p>{event.label}</p>
                      <p className="text-[10px] opacity-60">{formatDuration(event.time * 1000)}</p>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Player controls */}
        <div className="border-t px-4 py-3 space-y-2">
          {/* Progress bar */}
          <div className="relative group">
            <div className="h-1.5 bg-muted rounded-full overflow-hidden cursor-pointer"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                setProgress(((e.clientX - rect.left) / rect.width) * 100)
              }}
            >
              <motion.div
                className="h-full bg-nexamind-500 rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="ghost" size="icon" className="h-7 w-7"
              onClick={() => setProgress(0)}
            >
              <SkipBack className="h-3.5 w-3.5" />
            </Button>

            <Button
              size="icon" className="h-8 w-8"
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying
                ? <Pause className="h-4 w-4" />
                : <Play className="h-4 w-4" />
              }
            </Button>

            <Button
              variant="ghost" size="icon" className="h-7 w-7"
              onClick={() => setProgress(100)}
            >
              <SkipForward className="h-3.5 w-3.5" />
            </Button>

            <span className="text-xs text-muted-foreground">
              {formatDuration(currentTimeMs)} / {formatDuration(session.durationMs)}
            </span>

            <div className="ml-auto flex items-center gap-2">
              {/* Speed selector */}
              <div className="flex rounded border overflow-hidden text-xs">
                {[0.5, 1, 2, 4].map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`px-2 py-1 transition-colors ${
                      speed === s ? 'bg-nexamind-500 text-white' : 'hover:bg-accent text-muted-foreground'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
