SET search_path = nexamind, public;

CREATE TABLE IF NOT EXISTS nexamind.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  plan nexamind.plan NOT NULL DEFAULT 'hobby', stripe_customer_id TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES nexamind.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE, name TEXT, avatar_url TEXT,
  role nexamind.role NOT NULL DEFAULT 'viewer', password_hash TEXT, google_id TEXT,
  last_login_at TIMESTAMP, created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.websites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES nexamind.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL, domain TEXT NOT NULL, sdk_key TEXT NOT NULL UNIQUE,
  mode nexamind.mode NOT NULL DEFAULT 'observer', favicon_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id UUID NOT NULL REFERENCES nexamind.websites(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL, user_fingerprint TEXT, device JSONB,
  path_sequence JSONB, duration_ms INTEGER,
  pageviews INTEGER NOT NULL DEFAULT 0, geo JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_website_idx ON nexamind.sessions(website_id);
CREATE INDEX IF NOT EXISTS sessions_created_idx ON nexamind.sessions(created_at);
CREATE TABLE IF NOT EXISTS nexamind.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id UUID NOT NULL REFERENCES nexamind.websites(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL, type TEXT NOT NULL, url TEXT NOT NULL DEFAULT '',
  properties JSONB, received_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS events_website_idx ON nexamind.events(website_id);
CREATE INDEX IF NOT EXISTS events_type_idx ON nexamind.events(type);
CREATE INDEX IF NOT EXISTS events_received_idx ON nexamind.events(received_at);
CREATE TABLE IF NOT EXISTS nexamind.insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id UUID NOT NULL REFERENCES nexamind.websites(id) ON DELETE CASCADE,
  agent TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  impact_score REAL NOT NULL DEFAULT 0, confidence REAL NOT NULL DEFAULT 0,
  status nexamind.insight_status NOT NULL DEFAULT 'active',
  can_auto_fix BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS insights_website_idx ON nexamind.insights(website_id);
CREATE TABLE IF NOT EXISTS nexamind.recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  insight_id UUID NOT NULL REFERENCES nexamind.insights(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'code_patch', code_patch TEXT, preview_url TEXT, pr_url TEXT,
  approved_at TIMESTAMP, deployed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id UUID NOT NULL REFERENCES nexamind.websites(id) ON DELETE CASCADE,
  name TEXT NOT NULL, description TEXT,
  status nexamind.experiment_status NOT NULL DEFAULT 'draft',
  variants JSONB NOT NULL DEFAULT '[]',
  traffic_split REAL NOT NULL DEFAULT 1.0,
  goal_metric TEXT NOT NULL DEFAULT 'conversion',
  started_at TIMESTAMP, concluded_at TIMESTAMP, winner_id TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.experiment_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES nexamind.experiments(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL, variant_id TEXT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.experiment_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES nexamind.experiments(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL,
  conversions INTEGER NOT NULL DEFAULT 0, impressions INTEGER NOT NULL DEFAULT 0,
  p_value REAL, is_winner BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.evolutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id UUID NOT NULL REFERENCES nexamind.websites(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
  before_snapshot TEXT, after_snapshot TEXT, impact JSONB,
  status TEXT NOT NULL DEFAULT 'deployed',
  auto_applied BOOLEAN NOT NULL DEFAULT FALSE,
  canary_pct INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id UUID NOT NULL REFERENCES nexamind.websites(id) ON DELETE CASCADE,
  key TEXT NOT NULL, rules JSONB, enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.agent_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent TEXT NOT NULL, website_id UUID REFERENCES nexamind.websites(id) ON DELETE CASCADE,
  memory_type TEXT NOT NULL DEFAULT 'insight', content TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS nexamind.model_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  insight_id UUID NOT NULL REFERENCES nexamind.insights(id) ON DELETE CASCADE,
  feedback nexamind.feedback NOT NULL, reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
