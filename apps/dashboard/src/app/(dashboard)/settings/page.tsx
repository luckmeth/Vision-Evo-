'use client'

import { useEffect, useState } from 'react'
import { Copy, Check, Globe, Key, Users, Bell, Code2, Terminal, Package, Zap, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ModeToggle } from '@/components/insights/mode-toggle'
import { cn } from '@/lib/utils'
import { websitesApi } from '@/lib/api'
import { getAuthSession } from '@/lib/auth'

function CopyableCode({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="relative group">
      {label && <p className="text-xs text-muted-foreground mb-1.5">{label}</p>}
      <div className="rounded-lg bg-zinc-950 border border-zinc-800 p-3 pr-10 overflow-x-auto">
        <pre className="text-xs text-zinc-300 font-mono whitespace-pre">{code}</pre>
      </div>
      <button
        onClick={copy}
        className="absolute right-2 top-[calc(50%+8px)] -translate-y-1/2 p-1.5 rounded-md hover:bg-zinc-800 transition-colors"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-zinc-400" />
        )}
      </button>
    </div>
  )
}

type Tab = 'install' | 'website' | 'team' | 'notifications'

const tabs: { value: Tab; label: string; icon: typeof Globe }[] = [
  { value: 'install', label: 'Install SDK', icon: Code2 },
  { value: 'website', label: 'Website', icon: Globe },
  { value: 'team', label: 'Team', icon: Users },
  { value: 'notifications', label: 'Notifications', icon: Bell },
]

const API_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000'

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>('install')
  const session = typeof window !== 'undefined' ? getAuthSession() : null
  const website = session?.website
  const user = session?.user

  const sdkKey = website?.sdkKey ?? ''
  const [name, setName] = useState(website?.name ?? '')
  const [domain, setDomain] = useState(website?.domain ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeResult, setAnalyzeResult] = useState<{ insightsGenerated: number; ttfbMs: number; htmlKb: number } | null>(null)
  const [analyzeError, setAnalyzeError] = useState<string | null>(null)

  useEffect(() => {
    if (website) { setName(website.name); setDomain(website.domain) }
  }, [website])

  const handleSave = async () => {
    if (!website?.id) return
    setSaving(true)
    setSaved(false)
    try {
      await websitesApi.update(website.id, { name, domain })
      const s = getAuthSession()
      if (s?.website) {
        s.website.name = name; s.website.domain = domain
        localStorage.setItem('nexamind_website', JSON.stringify(s.website))
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch {}
    setSaving(false)
  }

  const handleAnalyze = async () => {
    if (!website?.id) return
    setAnalyzing(true)
    setAnalyzeResult(null)
    setAnalyzeError(null)
    try {
      const result = await websitesApi.analyze(website.id)
      setAnalyzeResult({ insightsGenerated: result.insightsGenerated, ttfbMs: result.ttfbMs, htmlKb: result.htmlKb })
    } catch (e) {
      setAnalyzeError(e instanceof Error ? e.message : 'Analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const sdkSnippet = `<script src="${API_URL}/sdk/v1.js"\n  data-key="${sdkKey}"\n  async>\n</script>`

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Configure your NexaMind integration</p>
      </div>

      <div className="flex gap-1 mb-6 rounded-xl border p-1 bg-card/40">
        {tabs.map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg transition-colors',
                tab === t.value
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'install' && (
        <div className="space-y-6">
          {/* SDK Key */}
          <div className="rounded-xl border bg-card/60 p-5">
            <div className="flex items-center gap-2 mb-4">
              <Key className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">SDK Key</h2>
            </div>
            <div className="flex gap-2">
              <Input value={sdkKey} readOnly className="font-mono text-xs" />
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => navigator.clipboard.writeText(sdkKey)}
              >
                <Copy className="h-3.5 w-3.5" /> Copy
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Keep this key secret. Rotate it immediately if compromised.
            </p>
          </div>

          {/* Install methods */}
          <div className="rounded-xl border bg-card/60 p-5 space-y-5">
            <div className="flex items-center gap-2 mb-1">
              <Terminal className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">Installation</h2>
            </div>

            <div>
              <p className="text-xs font-medium mb-2 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" /> Any website — paste before &lt;/body&gt;
              </p>
              <CopyableCode code={sdkSnippet} />
            </div>

            <div>
              <p className="text-xs font-medium mb-2 flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5" /> Custom events (after the script loads)
              </p>
              <CopyableCode
                code={`// Track any custom event\nwindow.nexamind.track('purchase', { amount: 49, plan: 'starter' })\nwindow.nexamind.track('form_submit', { formId: 'contact' })`}
              />
            </div>
          </div>

          {/* What gets tracked */}
          <div className="rounded-xl border bg-card/60 p-5">
            <h2 className="text-sm font-semibold mb-3">What gets tracked automatically</h2>
            <div className="space-y-2 text-xs text-muted-foreground">
              {[
                ['Pageviews', 'Every page load and SPA navigation'],
                ['Clicks', 'Links, buttons, and elements with data-track'],
                ['Session', 'Duration, device, page sequence'],
                ['Custom', 'Anything you send via window.nexamind.track()'],
              ].map(([label, desc]) => (
                <div key={label} className="flex gap-3">
                  <span className="text-foreground font-medium w-20 flex-shrink-0">{label}</span>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'website' && (
        <div className="space-y-5">
          <div className="rounded-xl border bg-card/60 p-5">
            <h2 className="text-sm font-semibold mb-4">Website Details</h2>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="site-name" className="text-xs">Display name</Label>
                <Input id="site-name" value={name} onChange={(e) => setName(e.target.value)} className="text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="site-domain" className="text-xs">Domain</Label>
                <Input
                  id="site-domain"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="text-sm"
                  placeholder="yourdomain.com"
                />
                <p className="text-xs text-muted-foreground">Used for analysis — enter the full domain, e.g. mysite.com</p>
              </div>
              <Button size="sm" className="text-xs h-8 gap-1.5" onClick={handleSave} disabled={saving}>
                {saved ? <Check className="h-3.5 w-3.5" /> : null}
                {saving ? 'Saving…' : saved ? 'Saved' : 'Save changes'}
              </Button>
            </div>
          </div>

          {/* Analyze website */}
          <div className="rounded-xl border bg-card/60 p-5">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-sm font-semibold">Analyze Website Now</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Fetch and scan <span className="font-mono">{domain || 'your domain'}</span> for real SEO, performance, and UX issues.
                </p>
              </div>
              <Button
                size="sm"
                className="text-xs h-8 gap-1.5"
                onClick={handleAnalyze}
                disabled={analyzing || !domain}
              >
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                {analyzing ? 'Analyzing…' : 'Run Analysis'}
              </Button>
            </div>

            {analyzeResult && (
              <div className="mt-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-4 py-3 text-xs space-y-1">
                <p className="font-medium text-emerald-400">Analysis complete</p>
                <p className="text-muted-foreground">
                  Found <span className="text-foreground font-medium">{analyzeResult.insightsGenerated} insights</span> &nbsp;·&nbsp;
                  TTFB <span className="text-foreground font-medium">{analyzeResult.ttfbMs}ms</span> &nbsp;·&nbsp;
                  HTML <span className="text-foreground font-medium">{analyzeResult.htmlKb}KB</span>
                </p>
                <p className="text-muted-foreground">Check the <span className="text-foreground">Insights</span> tab to review findings.</p>
              </div>
            )}

            {analyzeError && (
              <div className="mt-3 rounded-lg bg-destructive/10 border border-destructive/20 px-4 py-3 text-xs text-destructive">
                {analyzeError}
              </div>
            )}
          </div>

          <div className="rounded-xl border bg-card/60 p-5">
            <h2 className="text-sm font-semibold mb-1">Operation Mode</h2>
            <p className="text-xs text-muted-foreground mb-4">
              Controls how much autonomy the AI has over your website.
            </p>
            <ModeToggle websiteId={website?.id ?? ''} currentMode={website?.mode ?? 'observer'} />

            <div className="mt-4 pt-4 border-t space-y-2 text-xs text-muted-foreground">
              <div className="flex gap-2">
                <span className="font-medium text-foreground w-24">Observer</span>
                AI watches, reports, and generates insights. No changes applied without explicit action.
              </div>
              <div className="flex gap-2">
                <span className="font-medium text-foreground w-24">Assisted</span>
                AI recommends changes and generates code patches. You review and approve each one.
              </div>
              <div className="flex gap-2">
                <span className="font-medium text-foreground w-24">Autonomous</span>
                AI deploys safe, high-confidence changes automatically with canary rollout and auto-rollback.
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-red-500/20 bg-card/60 p-5">
            <h2 className="text-sm font-semibold text-red-400 mb-1">Danger Zone</h2>
            <p className="text-xs text-muted-foreground mb-3">
              Permanently delete this website and all its data. This cannot be undone.
            </p>
            <Button variant="outline" size="sm" className="text-xs h-8 border-red-500/30 text-red-400 hover:bg-red-500/10">
              Delete website
            </Button>
          </div>
        </div>
      )}

      {tab === 'team' && (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card/60 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b">
              <h2 className="text-sm font-semibold">Team members</h2>
              <Button size="sm" className="h-7 text-xs gap-1.5">
                Invite member
              </Button>
            </div>
            <div className="divide-y">
              {user ? (
                <div className="flex items-center gap-3 px-5 py-3.5">
                  <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-semibold text-primary flex-shrink-0">
                    {(user.name ?? user.email).slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{user.name ?? 'You'}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs bg-primary/15 text-primary capitalize">
                    {user.role}
                  </Badge>
                </div>
              ) : (
                <p className="px-5 py-6 text-xs text-muted-foreground text-center">Not signed in.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="rounded-xl border bg-card/60 p-5 space-y-4">
          <h2 className="text-sm font-semibold">Notification Preferences</h2>
          {[
            { label: 'New AI insight generated', description: 'When an agent discovers a high-impact opportunity', enabled: true },
            { label: 'Experiment reaches significance', description: 'When a test variant shows statistical significance', enabled: true },
            { label: 'Autonomous change applied', description: 'When the AI applies a change in autonomous mode', enabled: false },
            { label: 'Weekly intelligence report', description: 'Summary of insights, experiments, and improvements', enabled: true },
          ].map((notif) => (
            <div key={notif.label} className="flex items-center justify-between py-2 border-b last:border-0">
              <div>
                <p className="text-sm font-medium">{notif.label}</p>
                <p className="text-xs text-muted-foreground">{notif.description}</p>
              </div>
              <button
                className={cn(
                  'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                  notif.enabled ? 'bg-primary' : 'bg-muted',
                )}
              >
                <span
                  className={cn(
                    'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                    notif.enabled ? 'translate-x-[18px]' : 'translate-x-1',
                  )}
                />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
