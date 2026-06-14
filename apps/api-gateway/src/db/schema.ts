import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  integer,
  real,
  boolean,
  pgEnum,
  index,
  vector,
} from 'drizzle-orm/pg-core'

// ─── Enums ──────────────────────────────────────────────────────────────────

export const planEnum = pgEnum('plan', ['hobby', 'starter', 'growth', 'scale', 'enterprise'])
export const roleEnum = pgEnum('role', ['owner', 'admin', 'viewer'])
export const modeEnum = pgEnum('mode', ['observer', 'assisted', 'autonomous'])
export const insightStatusEnum = pgEnum('insight_status', ['active', 'approved', 'dismissed', 'deployed'])
export const experimentStatusEnum = pgEnum('experiment_status', ['draft', 'running', 'paused', 'concluded'])
export const feedbackEnum = pgEnum('feedback', ['positive', 'negative'])

// ─── Organizations ───────────────────────────────────────────────────────────

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  plan: planEnum('plan').notNull().default('hobby'),
  stripeCustomerId: text('stripe_customer_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

// ─── Users ───────────────────────────────────────────────────────────────────

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  email: text('email').notNull().unique(),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  role: roleEnum('role').notNull().default('viewer'),
  passwordHash: text('password_hash'),
  googleId: text('google_id'),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// ─── Websites ────────────────────────────────────────────────────────────────

export const websites = pgTable('websites', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  domain: text('domain').notNull(),
  sdkKey: text('sdk_key').notNull().unique(),
  mode: modeEnum('mode').notNull().default('observer'),
  faviconUrl: text('favicon_url'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => ({
  orgIdx: index('websites_org_idx').on(t.orgId),
}))

// ─── Sessions ────────────────────────────────────────────────────────────────

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  websiteId: uuid('website_id').notNull().references(() => websites.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').notNull(),
  userFingerprint: text('user_fingerprint'),
  device: jsonb('device'),
  pathSequence: jsonb('path_sequence').$type<string[]>(),
  durationMs: integer('duration_ms'),
  pageviews: integer('pageviews').notNull().default(0),
  geo: jsonb('geo'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => ({
  websiteIdx: index('sessions_website_idx').on(t.websiteId),
  createdAtIdx: index('sessions_created_at_idx').on(t.createdAt),
}))

// ─── Events ──────────────────────────────────────────────────────────────────

export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  websiteId: uuid('website_id').notNull().references(() => websites.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').notNull(),
  type: text('type').notNull(),
  url: text('url').notNull(),
  properties: jsonb('properties'),
  receivedAt: timestamp('received_at').notNull().defaultNow(),
}, (t) => ({
  websiteIdx: index('events_website_idx').on(t.websiteId),
  sessionIdx: index('events_session_idx').on(t.sessionId),
  receivedAtIdx: index('events_received_at_idx').on(t.receivedAt),
  typeIdx: index('events_type_idx').on(t.type),
}))

// ─── Insights ────────────────────────────────────────────────────────────────

export const insights = pgTable('insights', {
  id: uuid('id').primaryKey().defaultRandom(),
  websiteId: uuid('website_id').notNull().references(() => websites.id, { onDelete: 'cascade' }),
  agent: text('agent').notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  impactScore: real('impact_score').notNull().default(0),
  confidence: real('confidence').notNull().default(0),
  status: insightStatusEnum('status').notNull().default('active'),
  canAutoFix: boolean('can_auto_fix').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (t) => ({
  websiteIdx: index('insights_website_idx').on(t.websiteId),
  statusIdx: index('insights_status_idx').on(t.status),
}))

// ─── Recommendations ─────────────────────────────────────────────────────────

export const recommendations = pgTable('recommendations', {
  id: uuid('id').primaryKey().defaultRandom(),
  insightId: uuid('insight_id').notNull().references(() => insights.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  codePatch: text('code_patch'),
  previewUrl: text('preview_url'),
  prUrl: text('pr_url'),
  approvedAt: timestamp('approved_at'),
  deployedAt: timestamp('deployed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// ─── Experiments ─────────────────────────────────────────────────────────────

export const experiments = pgTable('experiments', {
  id: uuid('id').primaryKey().defaultRandom(),
  websiteId: uuid('website_id').notNull().references(() => websites.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  status: experimentStatusEnum('status').notNull().default('draft'),
  variants: jsonb('variants').notNull().$type<Array<{ id: string; name: string; weight: number }>>(),
  trafficSplit: real('traffic_split').notNull().default(1.0),
  goalMetric: text('goal_metric').notNull().default('conversion'),
  startedAt: timestamp('started_at'),
  concludedAt: timestamp('concluded_at'),
  winnerId: text('winner_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => ({
  websiteIdx: index('experiments_website_idx').on(t.websiteId),
}))

export const experimentAssignments = pgTable('experiment_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  experimentId: uuid('experiment_id').notNull().references(() => experiments.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').notNull(),
  variantId: text('variant_id').notNull(),
  assignedAt: timestamp('assigned_at').notNull().defaultNow(),
})

export const experimentResults = pgTable('experiment_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  experimentId: uuid('experiment_id').notNull().references(() => experiments.id, { onDelete: 'cascade' }),
  variantId: text('variant_id').notNull(),
  conversions: integer('conversions').notNull().default(0),
  impressions: integer('impressions').notNull().default(0),
  pValue: real('p_value'),
  isWinner: boolean('is_winner').notNull().default(false),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

// ─── Evolutions ──────────────────────────────────────────────────────────────

export const evolutions = pgTable('evolutions', {
  id: uuid('id').primaryKey().defaultRandom(),
  websiteId: uuid('website_id').notNull().references(() => websites.id, { onDelete: 'cascade' }),
  changeType: text('change_type').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  beforeSnapshot: text('before_snapshot'),
  afterSnapshot: text('after_snapshot'),
  impact: jsonb('impact'),
  status: text('status').notNull().default('deployed'),
  autoApplied: boolean('auto_applied').notNull().default(false),
  canaryPct: integer('canary_pct').notNull().default(100),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => ({
  websiteIdx: index('evolutions_website_idx').on(t.websiteId),
}))

// ─── Feature Flags ───────────────────────────────────────────────────────────

export const featureFlags = pgTable('feature_flags', {
  id: uuid('id').primaryKey().defaultRandom(),
  websiteId: uuid('website_id').notNull().references(() => websites.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  rules: jsonb('rules'),
  enabled: boolean('enabled').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (t) => ({
  websiteKeyIdx: index('flags_website_key_idx').on(t.websiteId, t.key),
}))

// ─── Agent Memories ──────────────────────────────────────────────────────────

export const agentMemories = pgTable('agent_memories', {
  id: uuid('id').primaryKey().defaultRandom(),
  agent: text('agent').notNull(),
  websiteId: uuid('website_id').references(() => websites.id, { onDelete: 'cascade' }),
  memoryType: text('memory_type').notNull(),
  content: text('content').notNull(),
  embedding: vector('embedding', { dimensions: 1536 }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => ({
  agentIdx: index('memories_agent_idx').on(t.agent),
}))

// ─── Model Feedback ──────────────────────────────────────────────────────────

export const modelFeedback = pgTable('model_feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  insightId: uuid('insight_id').notNull().references(() => insights.id, { onDelete: 'cascade' }),
  feedback: feedbackEnum('feedback').notNull(),
  reason: text('reason'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})
