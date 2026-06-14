'use client'

import { motion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  Brain,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Settings,
  Sparkles,
  Zap,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { NexaMindLogo } from '@/components/brand/logo'

const navItems = [
  { href: '/overview', icon: LayoutDashboard, label: 'Overview' },
  { href: '/behavior', icon: Activity, label: 'Behavior' },
  { href: '/insights', icon: Sparkles, label: 'AI Insights' },
  { href: '/experiments', icon: FlaskConical, label: 'Experiments' },
  { href: '/evolution', icon: GitBranch, label: 'Evolution' },
  { href: '/analytics', icon: BarChart3, label: 'Analytics' },
  { href: '/learning', icon: Brain, label: 'AI Learning' },
]

const bottomNavItems = [
  { href: '/settings', icon: Settings, label: 'Settings' },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="w-60 flex-shrink-0 border-r bg-card/40 flex flex-col">
      {/* Logo */}
      <div className="h-16 flex items-center gap-3 px-5 border-b">
        <NexaMindLogo className="h-7 w-7" />
        <span className="font-semibold text-sm tracking-tight">NexaMind</span>
        <span className="ml-auto text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-nexamind-500/20 text-nexamind-400">
          BETA
        </span>
      </div>

      {/* Website selector */}
      <div className="px-3 py-3 border-b">
        <button className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-accent transition-colors text-left">
          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-nexamind-400 to-nexamind-600 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate">mywebsite.com</p>
            <p className="text-[10px] text-muted-foreground">Observer mode</p>
          </div>
          <Zap className="h-3 w-3 text-muted-foreground flex-shrink-0" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-3 space-y-0.5">
        {navItems.map(({ href, icon: Icon, label }) => {
          const active = pathname.startsWith(href)
          return (
            <Link key={href} href={href}>
              <motion.div
                whileHover={{ x: 2 }}
                transition={{ duration: 0.15 }}
                className={cn(
                  'flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
                  active
                    ? 'bg-nexamind-500/15 text-nexamind-400 font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                )}
              >
                <Icon className="h-4 w-4 flex-shrink-0" />
                {label}
                {label === 'AI Insights' && (
                  <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-nexamind-500/20 text-nexamind-400">
                    12
                  </span>
                )}
              </motion.div>
            </Link>
          )
        })}
      </nav>

      {/* Bottom nav */}
      <div className="px-3 py-3 border-t space-y-0.5">
        {bottomNavItems.map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href}>
            <div className={cn(
              'flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
              pathname.startsWith(href)
                ? 'bg-nexamind-500/15 text-nexamind-400 font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent'
            )}>
              <Icon className="h-4 w-4" />
              {label}
            </div>
          </Link>
        ))}

        {/* User avatar */}
        <div className="flex items-center gap-3 px-3 py-2 mt-2">
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-nexamind-400 to-nexamind-600 flex items-center justify-center text-white text-xs font-semibold">
            U
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate">User</p>
            <p className="text-[10px] text-muted-foreground truncate">Growth plan</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
