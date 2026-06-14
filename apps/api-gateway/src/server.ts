import 'dotenv/config'
import { initDb } from './db/client'
import Fastify from 'fastify'
import fastifyCors from '@fastify/cors'
import fastifyHelmet from '@fastify/helmet'
import fastifyJwt from '@fastify/jwt'
import fastifyRateLimit from '@fastify/rate-limit'
import { eventsRoute } from './routes/events'
import { insightsRoute } from './routes/insights'
import { experimentsRoute } from './routes/experiments'
import { heatmapsRoute } from './routes/heatmaps'
import { sessionsRoute } from './routes/sessions'
import { healthRoute } from './routes/health'
import { websitesRoute } from './routes/websites'
import { internalRoute } from './routes/internal'
import { canaryRoute } from './routes/canary'
import { webhooksRoute } from './routes/webhooks'
import { authRoute } from './routes/auth'
import { analyticsRoute } from './routes/analytics'
import { sdkRoute } from './routes/sdk'

const PORT = parseInt(process.env['PORT'] ?? '4000', 10)
const JWT_SECRET = process.env['JWT_SECRET'] ?? 'dev-secret-change-in-production'

async function bootstrap() {
  const app = Fastify({
    logger: {
      level: process.env['NODE_ENV'] === 'production' ? 'info' : 'debug',
      transport: process.env['NODE_ENV'] !== 'production'
        ? { target: 'pino-pretty', options: { colorize: true } }
        : undefined,
    },
    trustProxy: true,
  })

  // ── Plugins ────────────────────────────────────────────────────────────────
  await app.register(fastifyHelmet, { contentSecurityPolicy: false })
  await app.register(fastifyCors, {
    origin: true,
    credentials: true,
  })
  await app.register(fastifyJwt, { secret: JWT_SECRET })
  await app.register(fastifyRateLimit, {
    max: 200,
    timeWindow: '1 minute',
    keyGenerator: (req) => (req.headers['x-sdk-key'] as string) || req.ip,
  })

  // ── Decorators ─────────────────────────────────────────────────────────────
  app.decorate('authenticate', async function (
    request: import('fastify').FastifyRequest,
    reply: import('fastify').FastifyReply
  ) {
    try {
      await request.jwtVerify()
    } catch {
      await reply.status(401).send({ error: 'Unauthorized' })
    }
  })

  // ── Initialize database ────────────────────────────────────────────────────
  await initDb()
  app.log.info('✅ Database connected')

  // ── Routes ─────────────────────────────────────────────────────────────────
  await app.register(healthRoute,      { prefix: '/health' })
  await app.register(sdkRoute,         { prefix: '/sdk' })
  await app.register(internalRoute,    { prefix: '/internal' })
  await app.register(authRoute,        { prefix: '/api/v1/auth' })
  await app.register(eventsRoute,      { prefix: '/api/v1/events' })
  await app.register(insightsRoute,    { prefix: '/api/v1/insights' })
  await app.register(experimentsRoute, { prefix: '/api/v1/experiments' })
  await app.register(heatmapsRoute,    { prefix: '/api/v1/heatmaps' })
  await app.register(sessionsRoute,    { prefix: '/api/v1/sessions' })
  await app.register(websitesRoute,    { prefix: '/api/v1/websites' })
  await app.register(canaryRoute,      { prefix: '/api/v1/canary' })
  await app.register(webhooksRoute,    { prefix: '/api/v1/webhooks' })
  await app.register(analyticsRoute,   { prefix: '/api/v1/analytics' })

  // ── Global error handler ───────────────────────────────────────────────────
  app.setErrorHandler((error, _req, reply) => {
    app.log.error(error)
    void reply.status(error.statusCode ?? 500).send({
      error: error.message ?? 'Internal server error',
    })
  })

  try {
    await app.listen({ port: PORT, host: '0.0.0.0' })
    app.log.info(`✅ NexaMind API Gateway listening on :${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

void bootstrap()
