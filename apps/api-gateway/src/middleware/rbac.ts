/**
 * Role-Based Access Control middleware
 *
 * Roles: owner > admin > viewer
 * Applied as a preHandler hook on protected routes.
 */

import type { FastifyRequest, FastifyReply } from 'fastify'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { users, websites } from '../db/schema'

export type Role = 'owner' | 'admin' | 'viewer'

const ROLE_HIERARCHY: Record<Role, number> = {
  owner: 3,
  admin: 2,
  viewer: 1,
}

function hasPermission(userRole: Role, requiredRole: Role): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole]
}

/**
 * Require a minimum role for the authenticated user.
 * JWT must include { userId, orgId }.
 */
export function requireRole(minRole: Role) {
  return async function (req: FastifyRequest, reply: FastifyReply): Promise<void> {
    const payload = req.user as { userId?: string; orgId?: string } | undefined

    if (!payload?.userId || !payload?.orgId) {
      return void reply.status(401).send({ error: 'Unauthorized' })
    }

    const user = await db.query.users.findFirst({
      where: eq(users.id, payload.userId),
      columns: { role: true, orgId: true },
    })

    if (!user) return void reply.status(401).send({ error: 'User not found' })

    if (user.orgId !== payload.orgId) {
      return void reply.status(403).send({ error: 'Forbidden: org mismatch' })
    }

    if (!hasPermission(user.role as Role, minRole)) {
      return void reply.status(403).send({
        error: `Forbidden: requires ${minRole} role, you have ${user.role}`,
      })
    }
  }
}

/**
 * Verify the authenticated user has access to the requested website.
 * Reads websiteId from params, query, or body.
 */
export async function verifyWebsiteAccess(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const payload = req.user as { userId?: string; orgId?: string } | undefined
  if (!payload?.orgId) return void reply.status(401).send({ error: 'Unauthorized' })

  const params = req.params as Record<string, string>
  const query = req.query as Record<string, string>
  const body = req.body as Record<string, string> | undefined

  const websiteId = params['id'] ?? params['websiteId'] ?? query['websiteId'] ?? body?.['websiteId']

  if (!websiteId) return // No website to check

  const website = await db.query.websites.findFirst({
    where: eq(websites.id, websiteId),
    columns: { orgId: true },
  })

  if (!website) return void reply.status(404).send({ error: 'Website not found' })

  if (website.orgId !== payload.orgId) {
    return void reply.status(403).send({ error: 'Forbidden: website belongs to a different organization' })
  }
}
