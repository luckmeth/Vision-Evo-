import type { FastifyPluginAsync, FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import bcrypt from 'bcryptjs'
import { db } from '../db/client'
import { organizations, users, websites } from '../db/schema'
import crypto from 'node:crypto'

interface LoginBody { email: string; password: string }
interface RegisterBody { name: string; email: string; password: string; orgName: string; domain: string }

export const authRoute: FastifyPluginAsync = async (app: FastifyInstance) => {

  // ── POST /api/v1/auth/register ────────────────────────────────────────────
  app.post<{ Body: RegisterBody }>('/register', {
    schema: {
      body: {
        type: 'object',
        required: ['name', 'email', 'password', 'orgName', 'domain'],
        properties: {
          name:    { type: 'string', minLength: 1 },
          email:   { type: 'string', format: 'email' },
          password:{ type: 'string', minLength: 6 },
          orgName: { type: 'string', minLength: 1 },
          domain:  { type: 'string', minLength: 1 },
        },
      },
    },
  }, async (req, reply) => {
    const { name, email, password, orgName, domain } = req.body

    // Check duplicate
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1)
    if (existing.length > 0) {
      return reply.status(409).send({ error: 'Email already registered' })
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const slug = orgName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + crypto.randomBytes(3).toString('hex')

    const [org] = await db.insert(organizations).values({ name: orgName, slug, plan: 'growth' }).returning()
    const [user] = await db.insert(users).values({ orgId: org!.id, email, name, role: 'owner', passwordHash }).returning()

    const sdkKey = `nm_live_${crypto.randomBytes(24).toString('hex')}`
    const [website] = await db.insert(websites).values({
      orgId: org!.id, name: 'My Website',
      domain: domain.replace(/^https?:\/\//, ''),
      sdkKey, mode: 'observer',
    }).returning()

    const token = app.jwt.sign(
      { userId: user!.id, orgId: org!.id, role: 'owner' },
      { expiresIn: '30d' }
    )

    return reply.status(201).send({
      token,
      user: { id: user!.id, name, email, role: 'owner' },
      org: { id: org!.id, name: orgName, slug, plan: 'growth' },
      website: { id: website!.id, sdkKey, domain: website!.domain, mode: 'observer' },
    })
  })

  // ── POST /api/v1/auth/login ───────────────────────────────────────────────
  app.post<{ Body: LoginBody }>('/login', {
    schema: {
      body: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email:    { type: 'string' },
          password: { type: 'string' },
        },
      },
    },
  }, async (req, reply) => {
    const { email, password } = req.body

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
    if (!user) return reply.status(401).send({ error: 'Invalid credentials' })

    // Allow demo login without password for the seeded demo account
    const isDemo = email === 'demo@nexamind.io' && password === 'demo'
    const passwordOk = isDemo || (user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false)
    if (!passwordOk) return reply.status(401).send({ error: 'Invalid credentials' })

    // Fetch org + primary website
    const [org] = await db.select().from(organizations).where(eq(organizations.id, user.orgId)).limit(1)
    const [website] = await db.select().from(websites).where(eq(websites.orgId, user.orgId)).limit(1)

    // Update last login
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id))

    const token = app.jwt.sign(
      { userId: user.id, orgId: user.orgId, role: user.role },
      { expiresIn: '30d' }
    )

    return reply.send({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl },
      org: org ? { id: org.id, name: org.name, slug: org.slug, plan: org.plan } : null,
      website: website ? { id: website.id, sdkKey: website.sdkKey, domain: website.domain, mode: website.mode, name: website.name } : null,
    })
  })

  // ── GET /api/v1/auth/me ───────────────────────────────────────────────────
  app.get('/me', {
    preHandler: [app.authenticate],
  }, async (req, reply) => {
    const { userId, orgId } = req.user as { userId: string; orgId: string; role: string }

    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
    const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1)
    const [website] = await db.select().from(websites).where(eq(websites.orgId, orgId)).limit(1)

    if (!user) return reply.status(401).send({ error: 'User not found' })

    return reply.send({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl },
      org: org ? { id: org.id, name: org.name, slug: org.slug, plan: org.plan } : null,
      website: website ? { id: website.id, sdkKey: website.sdkKey, domain: website.domain, mode: website.mode, name: website.name } : null,
    })
  })
}
