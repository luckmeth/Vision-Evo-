import 'dotenv/config'
import { initDb } from './client'
const db = await initDb()
import {
  organizations, users, websites, insights, recommendations,
  experiments, experimentResults, evolutions, sessions, events,
} from './schema'
import { eq } from 'drizzle-orm'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'

async function seed() {
  console.log('🌱 Seeding NexaMind database...')

  // Skip if already seeded
  const existing = await db.select().from(organizations).where(eq(organizations.slug, 'demo-company'))
  if (existing.length > 0) {
    console.log('  Demo org already exists — skipping seed')
    process.exit(0)
  }

  // ── Org + User ─────────────────────────────────────────────────────────────
  const [org] = await db.insert(organizations).values({
    name: 'Demo Company', slug: 'demo-company', plan: 'growth',
  }).returning()
  const orgId = org!.id

  const passwordHash = await bcrypt.hash('demo', 12)
  await db.insert(users).values({
    orgId, email: 'demo@nexamind.io', name: 'Demo User', role: 'owner', passwordHash,
  })
  console.log('  ✓ User: demo@nexamind.io / demo')

  // ── Website ────────────────────────────────────────────────────────────────
  const sdkKey = `nm_live_${crypto.randomBytes(24).toString('hex')}`
  const [website] = await db.insert(websites).values({
    orgId, name: 'My Website', domain: 'mywebsite.com', sdkKey, mode: 'observer',
  }).returning()
  const websiteId = website!.id
  console.log(`  ✓ Website: mywebsite.com`)

  // ── Sessions + Events (30 days) ────────────────────────────────────────────
  const DEVICES = [
    { type: 'desktop', os: 'macOS', browser: 'Chrome' },
    { type: 'mobile',  os: 'iOS',     browser: 'Safari' },
    { type: 'desktop', os: 'Windows', browser: 'Edge' },
    { type: 'tablet',  os: 'Android', browser: 'Chrome' },
  ]
  const PAGES = ['/', '/pricing', '/features', '/blog', '/docs', '/login', '/signup']

  const sessionBatch: (typeof sessions.$inferInsert)[] = []
  const eventBatch:   (typeof events.$inferInsert)[]   = []
  const now = Date.now()

  for (let day = 29; day >= 0; day--) {
    const base = now - day * 86400_000
    const dailySessions = Math.floor(80 + (29 - day) * 3 + Math.random() * 20)

    for (let i = 0; i < dailySessions; i++) {
      const sessionId = crypto.randomBytes(8).toString('hex')
      const device = DEVICES[Math.floor(Math.random() * DEVICES.length)]!
      const pageCount = Math.floor(1 + Math.random() * 5)
      const durationMs = Math.floor(30_000 + Math.random() * 300_000)
      const ts = new Date(base + Math.random() * 86400_000)

      sessionBatch.push({
        websiteId, sessionId,
        userFingerprint: crypto.randomBytes(16).toString('hex'),
        device: { type: device.type, os: device.os, browser: device.browser },
        pathSequence: PAGES.slice(0, pageCount),
        durationMs, pageviews: pageCount, createdAt: ts,
      })

      for (let p = 0; p < pageCount; p++) {
        const url = PAGES[p % PAGES.length] ?? '/'
        eventBatch.push({
          websiteId, sessionId, type: 'pageview', url,
          properties: { title: url },
          receivedAt: new Date(ts.getTime() + p * 60_000),
        })
      }

      if (Math.random() < 0.08) {
        eventBatch.push({
          websiteId, sessionId, type: 'purchase', url: '/checkout/success',
          properties: { revenue: Math.floor(49 + Math.random() * 300), plan: 'growth' },
          receivedAt: new Date(ts.getTime() + durationMs),
        })
      }
    }
  }

  for (let i = 0; i < sessionBatch.length; i += 500)
    await db.insert(sessions).values(sessionBatch.slice(i, i + 500))
  for (let i = 0; i < eventBatch.length; i += 500)
    await db.insert(events).values(eventBatch.slice(i, i + 500))
  console.log(`  ✓ ${sessionBatch.length} sessions, ${eventBatch.length} events`)

  // ── Insights ───────────────────────────────────────────────────────────────
  const insightRows = await db.insert(insights).values([
    {
      websiteId, agent: 'UX Agent', category: 'conversion',
      title: 'Pricing page trust friction is driving abandonment',
      description: 'Users spend 4.2s on package comparison then leave without scrolling to CTAs. Heat map shows 78% of users never see the "Start Free Trial" button.',
      impactScore: 0.91, confidence: 0.91, status: 'active', canAutoFix: false,
    },
    {
      websiteId, agent: 'Performance Agent', category: 'performance',
      title: 'LCP is 4.1s — above the 2.5s good threshold',
      description: 'The hero image (1.4MB PNG) is blocking first contentful paint. Converting to WebP would reduce LCP to ~1.8s.',
      impactScore: 0.85, confidence: 0.97, status: 'active', canAutoFix: true,
    },
    {
      websiteId, agent: 'SEO Agent', category: 'seo',
      title: 'Missing meta descriptions on 14 product pages',
      description: 'Pages without meta descriptions get 20-30% lower CTR. Auto-generating from page content is low-risk and high-impact.',
      impactScore: 0.72, confidence: 0.99, status: 'active', canAutoFix: true,
    },
    {
      websiteId, agent: 'UX Agent', category: 'accessibility',
      title: 'Mobile button tap targets are too small (< 44px)',
      description: '23 interactive elements on mobile have tap areas below the 44x44px minimum.',
      impactScore: 0.64, confidence: 0.95, status: 'approved', canAutoFix: true,
    },
    {
      websiteId, agent: 'SEO Agent', category: 'seo',
      title: 'Add schema markup for product pricing pages',
      description: 'Structured data enables rich search snippets — lifting organic CTR by an estimated 15-20%.',
      impactScore: 0.58, confidence: 0.88, status: 'dismissed', canAutoFix: false,
    },
  ]).returning()

  for (const insight of insightRows) {
    if (insight.canAutoFix) {
      await db.insert(recommendations).values({
        insightId: insight.id, type: 'code_patch',
        codePatch: insight.category === 'performance'
          ? `<img src="/hero.webp" srcset="/hero-400.webp 400w, /hero.webp 1200w" loading="lazy" alt="hero" />`
          : `button, a { min-height: 44px; min-width: 44px; padding: 12px 16px; }`,
      })
    }
  }
  console.log(`  ✓ ${insightRows.length} insights`)

  // ── Experiments ────────────────────────────────────────────────────────────
  const now2 = new Date()
  const expRows = await db.insert(experiments).values([
    {
      websiteId, name: 'Pricing page CTA button color',
      description: 'Changing the CTA from gray to indigo to increase free trial signups',
      status: 'running',
      variants: [
        { id: 'control',   name: 'Control (Gray)',   weight: 50 },
        { id: 'variant_a', name: 'Variant A (Indigo)', weight: 50 },
      ],
      trafficSplit: 0.5, goalMetric: 'signup_rate',
      createdAt: new Date(now2.getTime() - 14 * 86400_000),
    },
    {
      websiteId, name: 'Homepage hero copy',
      description: 'Benefit-focused headline vs feature-focused',
      status: 'concluded',
      variants: [
        { id: 'control',   name: 'Control (Feature-focused)', weight: 50 },
        { id: 'variant_a', name: 'Variant A (Benefit-focused)', weight: 50 },
      ],
      trafficSplit: 0.5, goalMetric: 'conversion_rate',
      winnerId: 'variant_a', concludedAt: new Date(now2.getTime() - 2 * 86400_000),
      createdAt: new Date(now2.getTime() - 30 * 86400_000),
    },
    {
      websiteId, name: 'Streamlining email send time',
      description: 'Sending emails at 10am local time',
      status: 'draft',
      variants: [
        { id: 'control',   name: 'Current (2pm)', weight: 50 },
        { id: 'variant_a', name: 'New (10am)',     weight: 50 },
      ],
      trafficSplit: 0.5, goalMetric: 'open_rate',
      createdAt: new Date(now2.getTime() - 1 * 86400_000),
    },
  ]).returning()

  // Add experiment results for running + concluded experiments
  await db.insert(experimentResults).values([
    // Pricing CTA (running)
    { experimentId: expRows[0]!.id, variantId: 'control',   impressions: 2847, conversions: 142, pValue: 0.067, isWinner: false },
    { experimentId: expRows[0]!.id, variantId: 'variant_a', impressions: 2831, conversions: 201, pValue: 0.067, isWinner: false },
    // Hero copy (concluded)
    { experimentId: expRows[1]!.id, variantId: 'control',   impressions: 5210, conversions: 263, pValue: 0.023, isWinner: false },
    { experimentId: expRows[1]!.id, variantId: 'variant_a', impressions: 5198, conversions: 389, pValue: 0.023, isWinner: true  },
  ])
  console.log(`  ✓ ${expRows.length} experiments`)

  // ── Evolution history ──────────────────────────────────────────────────────
  await db.insert(evolutions).values([
    {
      websiteId, changeType: 'performance', title: 'Hero image optimized (PNG → WebP)',
      description: 'LCP dropped from 4.1s to 1.9s.',
      impact: { lcp: '4.1s → 1.9s', pageSpeed: '+24 points' },
      status: 'deployed', autoApplied: true, canaryPct: 100,
      createdAt: new Date(now2.getTime() - 7 * 86400_000),
    },
    {
      websiteId, changeType: 'ux_improvement', title: 'Navigation simplified (7 → 4 items)',
      description: 'Removed 3 nav items with <0.5% CTR.',
      impact: { sessionDepth: '+22%', ctr: '+18%' },
      status: 'deployed', autoApplied: false, canaryPct: 100,
      createdAt: new Date(now2.getTime() - 12 * 86400_000),
    },
    {
      websiteId, changeType: 'seo', title: 'Meta descriptions added to 14 pages',
      description: 'Auto-generated from page content. Organic CTR improved 23%.',
      impact: { organicCtr: '+23%', organicTraffic: '+11%' },
      status: 'deployed', autoApplied: true, canaryPct: 100,
      createdAt: new Date(now2.getTime() - 18 * 86400_000),
    },
    {
      websiteId, changeType: 'ux_improvement', title: 'Checkout flow 4 → 2 steps',
      description: 'Merged billing + shipping. A/B tested on 10% traffic.',
      impact: { checkoutCompletion: '+34%', revenue: '+$12.4K/mo' },
      status: 'deployed', autoApplied: false, canaryPct: 100,
      createdAt: new Date(now2.getTime() - 25 * 86400_000),
    },
  ])
  console.log('  ✓ 4 evolution events')

  console.log('\n✅ Seed complete!')
  console.log('─────────────────────────────────')
  console.log('  Login:   demo@nexamind.io / demo')
  console.log(`  SDK key: ${sdkKey.substring(0, 24)}...`)
  console.log('─────────────────────────────────')
  process.exit(0)
}

void seed()
