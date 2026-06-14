/**
 * PGlite dev database — zero-install embedded PostgreSQL for local dev.
 * Used when DATABASE_URL starts with "pglite://" or is not set.
 * Data persists to ~/.nexamind-dev/db (IDB-backed in Node via filesystem).
 */
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import * as schema from './schema'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'

const DATA_DIR = path.join(os.homedir(), '.nexamind-dev', 'db')

export async function createPGliteClient() {
  // Ensure data directory exists
  fs.mkdirSync(DATA_DIR, { recursive: true })

  const pg = new PGlite(DATA_DIR)
  await pg.waitReady

  // Bootstrap schema (idempotent)
  await pg.exec(`
    -- uuid-ossp not needed; gen_random_uuid() is built-in

    -- Enums
    DO $$ BEGIN CREATE TYPE plan AS ENUM ('hobby','starter','growth','scale','enterprise');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE role AS ENUM ('owner','admin','viewer');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE mode AS ENUM ('observer','assisted','autonomous');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE insight_status AS ENUM ('active','approved','dismissed','deployed');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE experiment_status AS ENUM ('draft','running','paused','concluded');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE feedback AS ENUM ('positive','negative');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    CREATE TABLE IF NOT EXISTS organizations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
      plan plan NOT NULL DEFAULT 'hobby', stripe_customer_id TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE, name TEXT, avatar_url TEXT,
      role role NOT NULL DEFAULT 'viewer', password_hash TEXT, google_id TEXT,
      last_login_at TIMESTAMP, created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS websites (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      name TEXT NOT NULL, domain TEXT NOT NULL, sdk_key TEXT NOT NULL UNIQUE,
      mode mode NOT NULL DEFAULT 'observer', favicon_url TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL, user_fingerprint TEXT, device JSONB,
      path_sequence JSONB, duration_ms INTEGER,
      pageviews INTEGER NOT NULL DEFAULT 0, geo JSONB,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL, type TEXT NOT NULL, url TEXT NOT NULL DEFAULT '',
      properties JSONB, received_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS insights (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      agent TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      impact_score REAL NOT NULL DEFAULT 0, confidence REAL NOT NULL DEFAULT 0,
      status insight_status NOT NULL DEFAULT 'active',
      can_auto_fix BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS recommendations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      insight_id UUID NOT NULL REFERENCES insights(id) ON DELETE CASCADE,
      type TEXT NOT NULL, code_patch TEXT, preview_url TEXT, pr_url TEXT,
      approved_at TIMESTAMP, deployed_at TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS experiments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      name TEXT NOT NULL, description TEXT,
      status experiment_status NOT NULL DEFAULT 'draft',
      variants JSONB NOT NULL DEFAULT '[]',
      traffic_split REAL NOT NULL DEFAULT 1.0,
      goal_metric TEXT NOT NULL DEFAULT 'conversion',
      started_at TIMESTAMP, concluded_at TIMESTAMP, winner_id TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS experiment_assignments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL, variant_id TEXT NOT NULL,
      assigned_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS experiment_results (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
      variant_id TEXT NOT NULL,
      conversions INTEGER NOT NULL DEFAULT 0, impressions INTEGER NOT NULL DEFAULT 0,
      p_value REAL, is_winner BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS evolutions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      change_type TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
      before_snapshot TEXT, after_snapshot TEXT, impact JSONB,
      status TEXT NOT NULL DEFAULT 'deployed',
      auto_applied BOOLEAN NOT NULL DEFAULT FALSE,
      canary_pct INTEGER NOT NULL DEFAULT 100,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS feature_flags (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      key TEXT NOT NULL, rules JSONB, enabled BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS agent_memories (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      agent TEXT NOT NULL, website_id UUID REFERENCES websites(id) ON DELETE CASCADE,
      memory_type TEXT NOT NULL, content TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS model_feedback (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      insight_id UUID NOT NULL REFERENCES insights(id) ON DELETE CASCADE,
      feedback feedback NOT NULL, reason TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `)

  return drizzle(pg, { schema })
}
