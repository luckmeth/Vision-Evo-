-- NexaMind PostgreSQL initialization
-- Runs once on first container start via docker-entrypoint-initdb.d

SET timezone = 'UTC';

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ─── Enums ───────────────────────────────────────────────────────────────────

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

-- ─── Tables ───────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  plan plan NOT NULL DEFAULT 'hobby', stripe_customer_id TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE, name TEXT, avatar_url TEXT,
  role role NOT NULL DEFAULT 'viewer', password_hash TEXT, google_id TEXT,
  last_login_at TIMESTAMP, created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_org_idx ON users(org_id);

CREATE TABLE IF NOT EXISTS websites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL, domain TEXT NOT NULL, sdk_key TEXT NOT NULL UNIQUE,
  mode mode NOT NULL DEFAULT 'observer', favicon_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS websites_org_idx ON websites(org_id);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL, user_fingerprint TEXT, device JSONB,
  path_sequence JSONB, duration_ms INTEGER,
  pageviews INTEGER NOT NULL DEFAULT 0, geo JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_website_idx ON sessions(website_id);
CREATE INDEX IF NOT EXISTS sessions_created_idx ON sessions(created_at);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL, type TEXT NOT NULL,
  properties JSONB NOT NULL DEFAULT '{}',
  timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS events_website_idx ON events(website_id);
CREATE INDEX IF NOT EXISTS events_type_idx ON events(type);
CREATE INDEX IF NOT EXISTS events_timestamp_idx ON events(timestamp);

CREATE TABLE IF NOT EXISTS insights (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  agent TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT, impact_score REAL NOT NULL DEFAULT 0,
  confidence REAL NOT NULL DEFAULT 0,
  status insight_status NOT NULL DEFAULT 'active',
  can_auto_fix BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS insights_website_idx ON insights(website_id);
CREATE INDEX IF NOT EXISTS insights_status_idx ON insights(status);

CREATE TABLE IF NOT EXISTS recommendations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  insight_id UUID NOT NULL REFERENCES insights(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'code_patch', code_patch TEXT,
  preview_url TEXT, approved_at TIMESTAMP, deployed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS experiments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  name TEXT NOT NULL, hypothesis TEXT,
  status experiment_status NOT NULL DEFAULT 'draft',
  variants JSONB NOT NULL DEFAULT '[]',
  traffic_split REAL NOT NULL DEFAULT 0.5,
  goal_metric TEXT NOT NULL DEFAULT 'conversion_rate',
  winner TEXT, concluded_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS experiments_website_idx ON experiments(website_id);

CREATE TABLE IF NOT EXISTS experiment_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL, variant TEXT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS exp_assignments_exp_idx ON experiment_assignments(experiment_id);

CREATE TABLE IF NOT EXISTS experiment_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  variant TEXT NOT NULL, impressions INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  p_value REAL, winner BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evolutions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
  before_snapshot JSONB, after_snapshot JSONB, impact JSONB,
  status TEXT NOT NULL DEFAULT 'deployed',
  auto_applied BOOLEAN NOT NULL DEFAULT FALSE,
  canary_pct INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS evolutions_website_idx ON evolutions(website_id);

CREATE TABLE IF NOT EXISTS flags (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  key TEXT NOT NULL, rules JSONB NOT NULL DEFAULT '{}',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS heatmaps (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  url TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'click',
  data JSONB NOT NULL DEFAULT '{}', sample_count INTEGER NOT NULL DEFAULT 0,
  date DATE NOT NULL DEFAULT CURRENT_DATE
);
CREATE INDEX IF NOT EXISTS heatmaps_website_url_idx ON heatmaps(website_id, url, date);

CREATE TABLE IF NOT EXISTS agent_memories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent TEXT NOT NULL, website_id UUID REFERENCES websites(id) ON DELETE CASCADE,
  memory_type TEXT NOT NULL DEFAULT 'insight', content TEXT NOT NULL,
  embedding vector(1536), created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS model_feedback (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  insight_id UUID NOT NULL REFERENCES insights(id) ON DELETE CASCADE,
  feedback feedback NOT NULL, reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
