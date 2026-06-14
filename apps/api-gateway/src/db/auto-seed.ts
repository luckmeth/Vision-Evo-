/**
 * Auto-seeds the MINIMUM needed to log in and start tracking — no fake metrics.
 *
 * Creates one org, one demo user, and one website pointed at the real site with
 * a fixed SDK key. Sessions, insights, experiments and evolutions start EMPTY
 * and fill in from real SDK traffic + real site analysis (POST /websites/:id/analyze).
 */
import { db } from './client'
import { organizations, users, websites } from './schema'
import { eq } from 'drizzle-orm'
import bcrypt from 'bcryptjs'

// Fixed key so the installed SDK keeps working across restarts.
export const DEMO_SDK_KEY = 'nm_live_l8ktky9ajv63z97gs4jlv'

export async function autoSeed() {
  const existing = await db.select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.slug, 'demo-company'))
    .limit(1)
  if (existing.length > 0) return

  console.log('🌱 Seeding minimal account (no fake metrics)...')

  const [org] = await db.insert(organizations).values({
    name: 'Demo Company', slug: 'demo-company', plan: 'growth',
  }).returning()
  const orgId = org!.id

  const passwordHash = await bcrypt.hash('demo', 10)
  await db.insert(users).values({
    orgId, email: 'demo@nexamind.io', name: 'Demo User', role: 'owner', passwordHash,
  })

  await db.insert(websites).values({
    orgId,
    name: 'Anti-Academic',
    domain: 'anti-academic.vercel.app',
    sdkKey: DEMO_SDK_KEY,
    mode: 'observer',
  })

  console.log('✅ Seeded. Login: demo@nexamind.io / demo')
  console.log('   Website: anti-academic.vercel.app — run "Analyze site" to generate real insights.')
}
