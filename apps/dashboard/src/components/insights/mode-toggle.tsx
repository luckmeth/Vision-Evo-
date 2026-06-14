'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Eye, HandMetal, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { websitesApi } from '@/lib/api'

type Mode = 'observer' | 'assisted' | 'autonomous'

const modes: { value: Mode; label: string; description: string; icon: typeof Eye; color: string }[] = [
  {
    value: 'observer',
    label: 'Observer',
    description: 'AI watches and reports. No changes.',
    icon: Eye,
    color: 'text-blue-400 group-data-[active]:bg-blue-500/10 group-data-[active]:border-blue-500/30',
  },
  {
    value: 'assisted',
    label: 'Assisted',
    description: 'AI recommends. You approve.',
    icon: HandMetal,
    color: 'text-amber-400 group-data-[active]:bg-amber-500/10 group-data-[active]:border-amber-500/30',
  },
  {
    value: 'autonomous',
    label: 'Autonomous',
    description: 'AI acts. You review outcomes.',
    icon: Zap,
    color: 'text-nexamind-400 group-data-[active]:bg-nexamind-500/10 group-data-[active]:border-nexamind-500/30',
  },
]

interface ModeToggleProps {
  websiteId: string
  currentMode: Mode
  onModeChange?: (mode: Mode) => void
}

export function ModeToggle({ websiteId, currentMode, onModeChange }: ModeToggleProps) {
  const [mode, setMode] = useState<Mode>(currentMode)
  const [saving, setSaving] = useState(false)

  const handleChange = async (next: Mode) => {
    if (next === mode || saving) return
    setSaving(true)
    setMode(next)
    try {
      await websitesApi.updateMode(websiteId, next)
      onModeChange?.(next)
    } catch {
      setMode(mode)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Operation Mode</p>
      <div className="flex gap-2">
        {modes.map((m) => {
          const Icon = m.icon
          const active = mode === m.value
          return (
            <button
              key={m.value}
              data-active={active ? '' : undefined}
              onClick={() => handleChange(m.value)}
              disabled={saving}
              className={cn(
                'group relative flex flex-col items-center gap-1 rounded-xl border border-transparent',
                'px-4 py-3 text-center transition-all duration-200',
                'hover:border-border hover:bg-card/60',
                active && 'border-border bg-card/60',
              )}
            >
              {active && (
                <motion.div
                  layoutId="mode-indicator"
                  className="absolute inset-0 rounded-xl border bg-card/60"
                  style={{ zIndex: -1 }}
                  transition={{ type: 'spring', bounce: 0.2, duration: 0.3 }}
                />
              )}
              <Icon
                className={cn(
                  'h-4 w-4 transition-colors',
                  active ? m.color.split(' ')[0] : 'text-muted-foreground',
                )}
              />
              <span className={cn('text-xs font-medium', active ? 'text-foreground' : 'text-muted-foreground')}>
                {m.label}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {modes.find((m) => m.value === mode)?.description}
      </p>
    </div>
  )
}
