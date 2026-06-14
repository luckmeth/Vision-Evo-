const https = require('https');

const TOKEN = process.env.SUPABASE_TOKEN || '';
const PROJECT = process.env.SUPABASE_PROJECT || 'ujfjiklnsnfwbgrmiouv';

function sql(query) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query });
    const opts = {
      hostname: 'api.supabase.com',
      path: `/v1/projects/${PROJECT}/database/query`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }
    };
    const req = https.request(opts, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        if (d.startsWith('{"message"')) reject(new Error(JSON.parse(d).message));
        else resolve(JSON.parse(d));
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function run() {
  console.log('🚀 Setting up NexaMind database on Supabase...\n');

  // ── Extensions ─────────────────────────────────────────────────────────────
  await sql(`CREATE EXTENSION IF NOT EXISTS vector`);
  console.log('✓ Extensions enabled');

  // ── Enums ──────────────────────────────────────────────────────────────────
  await sql(`
    DO $$ BEGIN CREATE TYPE plan AS ENUM ('hobby','starter','growth','scale','enterprise'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE role AS ENUM ('owner','admin','viewer'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE mode AS ENUM ('observer','assisted','autonomous'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE insight_status AS ENUM ('active','approved','dismissed','deployed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE experiment_status AS ENUM ('draft','running','paused','concluded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE TYPE feedback AS ENUM ('positive','negative'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);
  console.log('✓ Enums created');

  // ── Tables ─────────────────────────────────────────────────────────────────
  await sql(`
    CREATE TABLE IF NOT EXISTS organizations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
      plan plan NOT NULL DEFAULT 'hobby', stripe_customer_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE, name TEXT, avatar_url TEXT,
      role role NOT NULL DEFAULT 'viewer',
      password_hash TEXT, google_id TEXT,
      last_login_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS users_org_idx ON users(org_id);
    CREATE TABLE IF NOT EXISTS websites (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      name TEXT NOT NULL, domain TEXT NOT NULL,
      sdk_key TEXT NOT NULL UNIQUE,
      mode mode NOT NULL DEFAULT 'observer', favicon_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS websites_org_idx ON websites(org_id);
  `);

  await sql(`
    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL, user_fingerprint TEXT,
      device JSONB, path_sequence JSONB,
      duration_ms INTEGER, pageviews INTEGER NOT NULL DEFAULT 0, geo JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS sessions_website_idx ON sessions(website_id);
    CREATE INDEX IF NOT EXISTS sessions_created_idx ON sessions(created_at);
    CREATE TABLE IF NOT EXISTS events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL, type TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '', properties JSONB,
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS events_website_idx ON events(website_id);
    CREATE INDEX IF NOT EXISTS events_type_idx ON events(type);
    CREATE INDEX IF NOT EXISTS events_received_idx ON events(received_at);
  `);

  await sql(`
    CREATE TABLE IF NOT EXISTS insights (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      agent TEXT NOT NULL, category TEXT NOT NULL,
      title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      impact_score REAL NOT NULL DEFAULT 0, confidence REAL NOT NULL DEFAULT 0,
      status insight_status NOT NULL DEFAULT 'active',
      can_auto_fix BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS insights_website_idx ON insights(website_id);
    CREATE TABLE IF NOT EXISTS recommendations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      insight_id UUID NOT NULL REFERENCES insights(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'code_patch',
      code_patch TEXT, preview_url TEXT, pr_url TEXT,
      approved_at TIMESTAMPTZ, deployed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS experiments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      name TEXT NOT NULL, description TEXT,
      status experiment_status NOT NULL DEFAULT 'draft',
      variants JSONB NOT NULL DEFAULT '[]',
      traffic_split REAL NOT NULL DEFAULT 1.0,
      goal_metric TEXT NOT NULL DEFAULT 'conversion',
      started_at TIMESTAMPTZ, concluded_at TIMESTAMPTZ, winner_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS experiments_website_idx ON experiments(website_id);
    CREATE TABLE IF NOT EXISTS experiment_assignments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL, variant_id TEXT NOT NULL,
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS experiment_results (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
      variant_id TEXT NOT NULL,
      conversions INTEGER NOT NULL DEFAULT 0, impressions INTEGER NOT NULL DEFAULT 0,
      p_value REAL, is_winner BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await sql(`
    CREATE TABLE IF NOT EXISTS evolutions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      change_type TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
      before_snapshot TEXT, after_snapshot TEXT, impact JSONB,
      status TEXT NOT NULL DEFAULT 'deployed',
      auto_applied BOOLEAN NOT NULL DEFAULT FALSE,
      canary_pct INTEGER NOT NULL DEFAULT 100,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS evolutions_website_idx ON evolutions(website_id);
    CREATE TABLE IF NOT EXISTS feature_flags (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      website_id UUID NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
      key TEXT NOT NULL, rules JSONB, enabled BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS agent_memories (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      agent TEXT NOT NULL, website_id UUID REFERENCES websites(id) ON DELETE CASCADE,
      memory_type TEXT NOT NULL DEFAULT 'insight', content TEXT NOT NULL,
      embedding vector(1536), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS model_feedback (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      insight_id UUID NOT NULL REFERENCES insights(id) ON DELETE CASCADE,
      feedback feedback NOT NULL, reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  console.log('✓ All tables created');

  // ── Seed org + user + website ───────────────────────────────────────────────
  const orgRes = await sql(`
    INSERT INTO organizations (name, slug, plan) VALUES ('Demo Company','demo-company','growth')
    ON CONFLICT (slug) DO NOTHING RETURNING id
  `);

  let orgId;
  if (orgRes.length > 0) {
    orgId = orgRes[0].id;
  } else {
    const existing = await sql(`SELECT id FROM organizations WHERE slug='demo-company'`);
    orgId = existing[0].id;
  }
  console.log('✓ Organization:', orgId);

  await sql(`
    INSERT INTO users (org_id, email, name, role, password_hash)
    VALUES ('${orgId}','demo@nexamind.io','Demo User','owner',
      '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy')
    ON CONFLICT (email) DO NOTHING
  `);
  console.log('✓ User: demo@nexamind.io / demo');

  const sdkKey = 'nm_live_' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const webRes = await sql(`
    INSERT INTO websites (org_id, name, domain, sdk_key, mode)
    VALUES ('${orgId}','My Website','mywebsite.com','${sdkKey}','observer')
    ON CONFLICT DO NOTHING RETURNING id, sdk_key
  `);

  let websiteId, finalSdkKey;
  if (webRes.length > 0) {
    websiteId = webRes[0].id; finalSdkKey = webRes[0].sdk_key;
  } else {
    const existing = await sql(`SELECT id, sdk_key FROM websites WHERE org_id='${orgId}' LIMIT 1`);
    websiteId = existing[0].id; finalSdkKey = existing[0].sdk_key;
  }
  console.log('✓ Website:', websiteId);
  console.log('✓ SDK Key:', finalSdkKey);

  // ── Insights ───────────────────────────────────────────────────────────────
  await sql(`
    INSERT INTO insights (website_id,agent,category,title,description,impact_score,confidence,status,can_auto_fix) VALUES
    ('${websiteId}','UX Agent','conversion','Pricing page trust friction is driving abandonment','Users spend 4.2s on package comparison then leave without scrolling to CTAs. 78% never see the CTA button.',0.91,0.91,'active',false),
    ('${websiteId}','Performance Agent','performance','LCP is 4.1s — above the 2.5s good threshold','Hero image (1.4MB PNG) blocking FCP. Converting to WebP would reduce LCP to ~1.8s.',0.85,0.97,'active',true),
    ('${websiteId}','SEO Agent','seo','Missing meta descriptions on 14 product pages','Pages without meta descriptions get 20-30% lower CTR in search results.',0.72,0.99,'active',true),
    ('${websiteId}','UX Agent','accessibility','Mobile button tap targets are too small (< 44px)','23 interactive elements have tap areas below the 44x44px minimum.',0.64,0.95,'approved',true),
    ('${websiteId}','SEO Agent','seo','Add schema markup for product pricing pages','Structured data enables rich search snippets — lifting organic CTR 15-20%.',0.58,0.88,'dismissed',false)
  `);
  console.log('✓ 5 insights seeded');

  // Recommendations for auto-fixable insights
  await sql(`
    INSERT INTO recommendations (insight_id, type, code_patch)
    SELECT id, 'code_patch', '<img src="/hero.webp" srcset="/hero-400.webp 400w, /hero.webp 1200w" loading="lazy" fetchpriority="high" alt="hero" />'
    FROM insights WHERE website_id='${websiteId}' AND title LIKE 'LCP%'
  `);
  await sql(`
    INSERT INTO recommendations (insight_id, type, code_patch)
    SELECT id, 'code_patch', 'button, a, [role="button"] { min-height: 44px; min-width: 44px; padding: 12px 16px; }'
    FROM insights WHERE website_id='${websiteId}' AND title LIKE 'Mobile button%'
  `);

  // ── Experiments ────────────────────────────────────────────────────────────
  const exp1 = await sql(`
    INSERT INTO experiments (website_id,name,description,status,variants,traffic_split,goal_metric,created_at)
    VALUES ('${websiteId}','Pricing page CTA button color','Gray vs Indigo CTA','running',
      '[{"id":"control","name":"Control (Gray)","weight":50},{"id":"variant_a","name":"Variant A (Indigo)","weight":50}]',
      0.5,'signup_rate', NOW() - INTERVAL '14 days') RETURNING id
  `);
  const exp2 = await sql(`
    INSERT INTO experiments (website_id,name,description,status,variants,traffic_split,goal_metric,winner_id,concluded_at,created_at)
    VALUES ('${websiteId}','Homepage hero copy','Benefit vs feature headline','concluded',
      '[{"id":"control","name":"Control","weight":50},{"id":"variant_a","name":"Benefit-focused","weight":50}]',
      0.5,'conversion_rate','variant_a', NOW() - INTERVAL '2 days', NOW() - INTERVAL '30 days') RETURNING id
  `);
  await sql(`
    INSERT INTO experiments (website_id,name,description,status,variants,traffic_split,goal_metric)
    VALUES ('${websiteId}','Email send time test','Morning vs afternoon','draft',
      '[{"id":"control","name":"Current (2pm)","weight":50},{"id":"variant_a","name":"New (10am)","weight":50}]',
      0.5,'open_rate')
  `);

  await sql(`
    INSERT INTO experiment_results (experiment_id,variant_id,impressions,conversions,p_value,is_winner) VALUES
    ('${exp1[0].id}','control',2847,142,0.067,false),
    ('${exp1[0].id}','variant_a',2831,201,0.067,false),
    ('${exp2[0].id}','control',5210,263,0.023,false),
    ('${exp2[0].id}','variant_a',5198,389,0.023,true)
  `);
  console.log('✓ 3 experiments + results seeded');

  // ── Evolutions ─────────────────────────────────────────────────────────────
  await sql(`
    INSERT INTO evolutions (website_id,change_type,title,description,impact,status,auto_applied,canary_pct,created_at) VALUES
    ('${websiteId}','performance','Hero image optimized (PNG → WebP)','LCP 4.1s → 1.9s after WebP conversion.','{"lcp":"4.1s → 1.9s","pageSpeed":"+24 pts"}','deployed',true,100, NOW()-INTERVAL'7 days'),
    ('${websiteId}','ux_improvement','Navigation simplified (7 → 4 items)','Removed 3 nav items with <0.5% CTR.','{"sessionDepth":"+22%","ctr":"+18%"}','deployed',false,100, NOW()-INTERVAL'12 days'),
    ('${websiteId}','seo','Meta descriptions added to 14 pages','Organic CTR +23% in 30 days.','{"organicCtr":"+23%"}','deployed',true,100, NOW()-INTERVAL'18 days'),
    ('${websiteId}','ux_improvement','Checkout flow 4 → 2 steps','Merged billing+shipping. +34% completion.','{"checkoutCompletion":"+34%"}','deployed',false,100, NOW()-INTERVAL'25 days')
  `);
  console.log('✓ 4 evolution events seeded');

  // ── Sessions (30 days of traffic) ──────────────────────────────────────────
  await sql(`
    INSERT INTO sessions (website_id,session_id,device,path_sequence,duration_ms,pageviews,created_at)
    SELECT '${websiteId}',
      'sess_'||i,
      CASE (i%3) WHEN 0 THEN '{"type":"desktop","os":"macOS","browser":"Chrome"}'::jsonb
                 WHEN 1 THEN '{"type":"mobile","os":"iOS","browser":"Safari"}'::jsonb
                 ELSE        '{"type":"desktop","os":"Windows","browser":"Edge"}'::jsonb END,
      CASE (i%4) WHEN 0 THEN '["/","/pricing"]'::jsonb
                 WHEN 1 THEN '["/","/features","/pricing"]'::jsonb
                 WHEN 2 THEN '["/blog"]'::jsonb
                 ELSE        '["/","/docs","/pricing","/signup"]'::jsonb END,
      30000+(random()*270000)::int,
      1+(i%4),
      NOW()-(random()*30*INTERVAL'1 day')
    FROM generate_series(1,1500) AS i
  `);
  console.log('✓ 1,500 sessions seeded');

  // ── Events ─────────────────────────────────────────────────────────────────
  await sql(`
    INSERT INTO events (website_id,session_id,type,url,properties,received_at)
    SELECT '${websiteId}','sess_'||i,'pageview',
      CASE (i%5) WHEN 0 THEN '/' WHEN 1 THEN '/pricing'
                 WHEN 2 THEN '/features' WHEN 3 THEN '/blog' ELSE '/docs' END,
      '{}'::jsonb,
      NOW()-(random()*30*INTERVAL'1 day')
    FROM generate_series(1,1500) i
  `);
  await sql(`
    INSERT INTO events (website_id,session_id,type,url,properties,received_at)
    SELECT '${websiteId}','sess_'||i,'purchase','/checkout/success',
      ('{"revenue":'||(49+(random()*200)::int)||',"plan":"growth"}')::jsonb,
      NOW()-(random()*30*INTERVAL'1 day')
    FROM generate_series(1,120) i
  `);
  console.log('✓ 1,620 events seeded (1,500 pageviews + 120 purchases)');

  // ── Final verification ─────────────────────────────────────────────────────
  const counts = await sql(`
    SELECT 'organizations' AS tbl, COUNT(*)::int AS cnt FROM organizations
    UNION ALL SELECT 'users', COUNT(*)::int FROM users
    UNION ALL SELECT 'websites', COUNT(*)::int FROM websites
    UNION ALL SELECT 'sessions', COUNT(*)::int FROM sessions
    UNION ALL SELECT 'events', COUNT(*)::int FROM events
    UNION ALL SELECT 'insights', COUNT(*)::int FROM insights
    UNION ALL SELECT 'experiments', COUNT(*)::int FROM experiments
    UNION ALL SELECT 'evolutions', COUNT(*)::int FROM evolutions
  `);

  console.log('\n📊 Database summary:');
  counts.forEach(r => console.log('  ', r.tbl.padEnd(16), r.cnt));

  // ── Get connection string ──────────────────────────────────────────────────
  console.log('\n✅ Database setup complete!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('SDK Key:', finalSdkKey);
  console.log('DB Host: db.ujfjiklnsnfwbgrmiouv.supabase.co');
  console.log('');
  console.log('Next step: get your DB password from:');
  console.log('Supabase Dashboard → Settings → Database → Connection string');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

run().catch(e => console.error('❌', e.message));
