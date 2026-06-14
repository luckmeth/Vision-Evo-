'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Play, Monitor, Smartphone, Clock, MousePointerClick, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { SessionPlayer } from './session-player'
import { cn } from '@/lib/utils'
import { sessionsApi, type Session } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  const m = Math.floor(s / 60)
  const sec = s % 60
  return m > 0 ? `${m}m ${sec}s` : `${sec}s`
}

export function SessionList() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [playingId, setPlayingId] = useState<string | null>(null)

  useEffect(() => {
    const session = getAuthSession()
    if (!session?.website?.id) { setLoading(false); return }

    sessionsApi.list(session.website.id, 14, 30)
      .then(({ sessions: rows }) => {
        setSessions(rows)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 space-y-3">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-16 animate-pulse bg-muted rounded-lg" />)}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium">Session Recordings</CardTitle>
          <Badge variant="secondary" className="text-xs">{sessions.length} sessions</Badge>
        </div>
      </CardHeader>
      <CardContent>
        {sessions.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <Play className="h-8 w-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No sessions recorded yet. Install the SDK to start capturing sessions.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => {
              const deviceType = s.device?.type ?? 'desktop'
              const DeviceIcon = deviceType === 'mobile' ? Smartphone : Monitor
              return (
                <motion.div key={s.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border bg-card/60 p-4 hover:border-nexamind-500/20 transition-colors">
                  <div className="flex items-center gap-4">
                    <DeviceIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <span className="truncate">{s.sessionId}</span>
                        <Badge variant="secondary" className="text-[10px] h-4 capitalize">{deviceType}</Badge>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDuration(s.durationMs)}</span>
                        <span>{s.pageviews} pages</span>
                        <span>{s.device?.browser ?? ''} / {s.device?.os ?? ''}</span>
                      </div>
                      {s.pathSequence && s.pathSequence.length > 0 && (
                        <div className="flex items-center gap-1 mt-1.5 text-[10px] text-muted-foreground">
                          {s.pathSequence.slice(0, 4).map((p, i) => (
                            <span key={i} className="flex items-center gap-1">
                              {i > 0 && <ArrowRight className="h-2.5 w-2.5" />}
                              <span className="font-mono">{p}</span>
                            </span>
                          ))}
                          {s.pathSequence.length > 4 && <span>+{s.pathSequence.length - 4} more</span>}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground flex-shrink-0">
                      {new Date(s.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  </div>
                </motion.div>
              )
            })}
          </div>
        )}

        {playingId && <SessionPlayer sessionId={playingId} onClose={() => setPlayingId(null)} />}
      </CardContent>
    </Card>
  )
}
