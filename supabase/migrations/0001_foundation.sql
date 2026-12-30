-- EM Social AI: foundation schema (PROPOSED, for review before Phase 1).
-- Times are timestamptz (UTC). Money is integer paise. AI cost is integer micro-USD.
-- Background jobs are not here: pg-boss creates and owns its own schema.
create schema if not exists private;
revoke all on schema private from public;

-- ---------- Platform ----------
create table platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table platform_settings (           -- single row: global switches
  id boolean primary key default true check (id),
  maintenance_mode boolean not null default false,
  publishing_paused boolean not null default false,
  paid_ai_paused boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into platform_settings default values;

create table ai_models (                   -- model routing without code changes
  id uuid primary key default gen_random_uuid(),
  task text not null check (task in ('plan','copy','quality_check','media_tagging','assistant','report','image','voice','music')),
  provider text not null, model text not null,
  priority int not null default 1,         -- 1 = first choice, 2 = fallback
  input_usd_micros_per_mtok bigint, output_usd_micros_per_mtok bigint, unit_usd_micros bigint,
  active boolean not null default true, price_checked_on date,
  unique (task, priority)
);
create table platform_capabilities (       -- what each social platform supports
  platform text not null, capability text not null,
  mode text not null check (mode in ('automatic','assisted','unsupported','unverified')),
  notes text, checked_on date,
  primary key (platform, capability)
);

-- ---------- People and tenants ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text, locale text not null default 'en',
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now()
);
create table workspaces (                  -- one per owner or agency
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active' check (status in ('active','suspended')),
  publishing_paused boolean not null default false,
  created_at timestamptz not null default now()
);
create table workspace_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner')),  -- widen for team roles later
  primary key (workspace_id, user_id)
);
create index on workspace_members(user_id);

create table organizations (               -- one business; the isolation and billing unit
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete restrict,
  name text not null, industry text, description text, website text,
  country text, region text, business_type text, contact_method text,
  selling_points text[] not null default '{}', objectives text[] not null default '{}',
  timezone text not null default 'Asia/Kolkata',
  status text not null default 'active' check (status in ('active','suspended')),
  status_reason text, status_changed_by uuid references auth.users(id) on delete set null,
  publishing_paused boolean not null default false,
  generation_paused boolean not null default false,
  high_risk_industry boolean not null default false,   -- forces human review
  created_at timestamptz not null default now()
);
create index on organizations(workspace_id);
create table organization_members (        -- invited business owner / client
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'org_admin' check (role in ('org_admin')),
  can_view_billing boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index on organization_members(user_id);
create table invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  email text not null, token_hash text not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null, accepted_at timestamptz
);

-- ---------- Brand intelligence ----------
create table brand_profiles (
  organization_id uuid primary key references organizations(id) on delete cascade,
  colours jsonb not null default '[]', fonts jsonb not null default '{}',
  tone text, visual_style text, caption_style text,
  languages text[] not null default '{en}',
  words_to_use text[] not null default '{}', words_to_avoid text[] not null default '{}',
  restricted_topics text[] not null default '{}',
  ai_summary text,                         -- short text reused in every AI request
  learned_summary text,                    -- plain-language "what your AI has learned"
  updated_at timestamptz not null default now()
);
create table master_instruction_versions ( -- newest version is live; revert = insert a copy
  organization_id uuid not null references organizations(id) on delete cascade,
  version int not null, body text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (organization_id, version)
);
create table brand_preferences (           -- "Remember this preference"
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  area text not null check (area in ('design','caption','schedule','content')),
  instruction text not null, params jsonb not null default '{}',
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on brand_preferences(organization_id) where active;
create table audience_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, is_default boolean not null default false,
  details jsonb not null default '{}',     -- countries, languages, age groups, motivations, objections...
  unique (organization_id, id)
);
create table products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, kind text not null default 'product' check (kind in ('product','service','campaign')),
  description text, verified_facts jsonb not null default '{}',  -- only these may be claimed in captions
  unique (organization_id, id)
);
create table media_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  product_id uuid,
  purpose text not null default 'library' check (purpose in ('library','logo','reference','rendered','audio')),
  media_type text not null check (media_type in ('image','video','audio')),
  storage_key text not null unique, mime text not null, bytes bigint not null check (bytes > 0),
  width int, height int, duration_ms int, sha256 text not null,
  status text not null default 'processing' check (status in ('processing','ready','rejected')),
  tags text[] not null default '{}', user_note text,
  style jsonb,                             -- extracted traits, for purpose = 'reference'
  ai_generated boolean not null default false,
  rights_confirmed boolean not null default false,
  use_count int not null default 0, last_used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, product_id) references products(organization_id, id) on delete set null (product_id)
);
create index on media_assets(organization_id, purpose, last_used_at nulls first);
create unique index on media_assets(organization_id, sha256) where purpose = 'library';

-- ---------- Social connections ----------
create table social_connections (          -- one authorisation, owned by exactly one organisation
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  provider text not null default 'meta', external_business_id text,
  permissions text[] not null default '{}',
  status text not null default 'active' check (status in ('active','needs_reconnect','revoked')),
  token_expires_at timestamptz,            -- null = provider reports no expiry
  last_checked_at timestamptz, created_at timestamptz not null default now(),
  unique (organization_id, id)
);
create table private.connection_credentials (  -- AES-256-GCM ciphertext; key stays in the server environment
  connection_id uuid primary key references social_connections(id) on delete cascade,
  ciphertext bytea not null, nonce bytea not null, key_version int not null
);
create table social_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  connection_id uuid not null,
  platform text not null default 'instagram', external_id text not null, username text not null,
  status text not null default 'connected' check (status in ('connected','needs_reconnect','disconnected')),
  publishing_paused boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, connection_id) references social_connections(organization_id, id) on delete cascade
);
-- One live Instagram account belongs to one organisation: prevents double publishing.
create unique index social_accounts_one_owner on social_accounts(platform, external_id) where status <> 'disconnected';

-- ---------- Planning and content ----------
create table automation_settings (
  social_account_id uuid primary key,
  organization_id uuid not null,
  mode text not null default 'approval' check (mode in ('manual','approval','autopilot')),
  autopilot_enabled_by uuid references auth.users(id) on delete set null, autopilot_enabled_at timestamptz,
  posts_per_week int not null default 3 check (posts_per_week between 1 and 21),
  stories_per_week int not null default 2 check (stories_per_week between 0 and 35),
  content_mix jsonb not null default '{}', publish_days int[] not null default '{1,3,5}',
  publish_windows jsonb not null default '[]',
  always_review_formats text[] not null default '{}',
  planning_weekday int not null default 4 check (planning_weekday between 0 and 6),
  review_deadline_hours int not null default 48,
  weekly_ai_image_limit int not null default 0,
  foreign key (organization_id, social_account_id) references social_accounts(organization_id, id) on delete cascade,
  check (mode <> 'autopilot' or autopilot_enabled_at is not null)
);
create table weekly_cycles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, social_account_id uuid not null, week_start date not null,
  status text not null default 'collecting_media'
    check (status in ('collecting_media','generating','ready_for_review','completed','skipped')),
  media_requested int not null default 0, media_skipped boolean not null default false,
  user_priorities text, strategy jsonb not null default '{}', report jsonb,
  review_due_at timestamptz, created_at timestamptz not null default now(),
  unique (social_account_id, week_start), unique (organization_id, id),
  foreign key (organization_id, social_account_id) references social_accounts(organization_id, id) on delete cascade
);
create table templates (                   -- shared designs, no customer data
  id uuid primary key default gen_random_uuid(),
  code text not null unique, name text not null, formats text[] not null, spec jsonb not null,
  active boolean not null default true
);
create table content_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  social_account_id uuid, cycle_id uuid, audience_id uuid, product_id uuid,
  template_id uuid references templates(id),
  source_item_id uuid references content_items(id) on delete set null,  -- repurposed / "more like this"
  format text not null check (format in ('image','carousel','reel','story')),
  category text, objective text,
  status text not null default 'draft' check (status in
    ('draft','pending_approval','approved','scheduled','publishing','published','failed','needs_review','rejected')),
  delivery text not null default 'automatic' check (delivery in ('automatic','assisted')),
  requires_approval boolean not null default true,
  current_version int not null default 1, approved_version int,
  approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  scheduled_at timestamptz, published_at timestamptz, external_post_id text,
  ai_label boolean not null default false,       -- sent to Instagram as the AI disclosure
  quality jsonb, attention_reason text,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, social_account_id) references social_accounts(organization_id, id) on delete set null (social_account_id),
  foreign key (organization_id, cycle_id) references weekly_cycles(organization_id, id) on delete set null (cycle_id),
  foreign key (organization_id, audience_id) references audience_profiles(organization_id, id) on delete set null (audience_id),
  foreign key (organization_id, product_id) references products(organization_id, id) on delete set null (product_id),
  -- The database itself refuses to queue content whose current version was not approved.
  constraint approval_required check (
    status not in ('approved','scheduled','publishing') or not requires_approval
    or approved_version is not distinct from current_version),
  constraint schedule_complete check (
    status not in ('scheduled','publishing') or (scheduled_at is not null and social_account_id is not null))
);
create index content_due on content_items(scheduled_at) where status = 'scheduled';
create index on content_items(organization_id, scheduled_at);
create table content_versions (            -- caption and design per version; enables undo
  organization_id uuid not null, content_item_id uuid not null, version int not null,
  hook text, caption text, cta text, hashtags text[] not null default '{}',
  design jsonb not null default '{}',      -- template params, slides, reel timeline, audio choice
  created_by uuid references auth.users(id) on delete set null,   -- null = AI
  created_at timestamptz not null default now(),
  primary key (content_item_id, version),
  foreign key (organization_id, content_item_id) references content_items(organization_id, id) on delete cascade
);
create table content_assets (
  organization_id uuid not null, content_item_id uuid not null, version int not null,
  position int not null, asset_id uuid not null,
  role text not null default 'source' check (role in ('source','rendered','cover','audio')),
  primary key (content_item_id, version, role, position),
  foreign key (content_item_id, version) references content_versions(content_item_id, version) on delete cascade,
  foreign key (organization_id, content_item_id) references content_items(organization_id, id) on delete cascade,
  foreign key (organization_id, asset_id) references media_assets(organization_id, id) on delete restrict
);
create table content_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, content_item_id uuid not null,
  action text not null check (action in ('approved','rejected','change_requested','edited')),
  reason text check (reason in ('design_style','unnatural','wrong_product','poor_caption','wrong_audience',
    'incorrect_information','repetitive','wrong_time','other')),
  note text, user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (organization_id, content_item_id) references content_items(organization_id, id) on delete cascade
);
create index on content_feedback(organization_id, created_at desc);

-- ---------- Publishing and results ----------
create table publish_attempts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, content_item_id uuid not null,
  state text not null default 'started' check (state in
    ('started','container_created','publish_sent','succeeded','failed','uncertain')),
  container_id text, external_post_id text, error_code text, error_detail text,
  started_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (organization_id, content_item_id) references content_items(organization_id, id) on delete cascade
);
-- Only one open or successful attempt per item. An uncertain result blocks retry until reconciled.
create unique index one_live_attempt on publish_attempts(content_item_id) where state <> 'failed';
create table post_metrics (
  organization_id uuid not null, content_item_id uuid not null,
  metric text not null, captured_on date not null,
  value numeric,                           -- null = Instagram did not provide it; never store 0 for missing
  primary key (content_item_id, metric, captured_on),
  foreign key (organization_id, content_item_id) references content_items(organization_id, id) on delete cascade
);
create table account_metrics (
  organization_id uuid not null, social_account_id uuid not null,
  metric text not null, captured_on date not null, value numeric,
  primary key (social_account_id, metric, captured_on),
  foreign key (organization_id, social_account_id) references social_accounts(organization_id, id) on delete cascade
);

-- ---------- Plans, features, billing ----------
create table plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, name text not null, price_paise bigint not null check (price_paise >= 0),
  limits jsonb not null, features text[] not null, active boolean not null default true
);
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references organizations(id) on delete cascade, -- never two per organisation
  plan_id uuid not null references plans(id),
  price_paise bigint not null,             -- agreed price, preserved when the plan price changes
  limit_overrides jsonb not null default '{}',
  status text not null check (status in ('trialing','active','past_due','suspended','cancelled','expired')),
  trial_ends_at timestamptz, renews_on date, external_ref text
);
create table subscription_addons (
  subscription_id uuid not null references subscriptions(id) on delete cascade,
  code text not null, quantity int not null check (quantity > 0), price_paise bigint not null,
  primary key (subscription_id, code)
);
create table discount_tiers (
  min_organizations int primary key, percent numeric(5,2) not null check (percent between 0 and 100),
  active boolean not null default true
);
create table invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete restrict,
  period_start date not null, total_paise bigint not null, tax_paise bigint not null default 0,
  status text not null default 'draft' check (status in ('draft','sent','paid','void')),
  external_ref text, unique (workspace_id, period_start)
);
create table invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  organization_id uuid references organizations(id) on delete set null,
  organization_name text not null, description text not null,
  base_paise bigint not null, discount_paise bigint not null default 0, amount_paise bigint not null
);
create table feature_controls (            -- a "false" at any level wins
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('platform','workspace','organization','social_account')),
  scope_id uuid, feature text not null, enabled boolean not null,
  reason text, set_by uuid references auth.users(id) on delete set null,
  check ((scope = 'platform') = (scope_id is null)),
  unique nulls not distinct (scope, scope_id, feature)
);

-- ---------- Usage and cost ----------
create table usage_allowances (            -- what the customer sees as "AI usage allowance"
  organization_id uuid not null references organizations(id) on delete cascade,
  metric text not null check (metric in ('posts','stories','reels','ai_images','ai_text','voiceovers','music')),
  period_start date not null, limit_qty int not null check (limit_qty >= 0),
  reserved int not null default 0 check (reserved >= 0), used int not null default 0 check (used >= 0),
  primary key (organization_id, metric, period_start),
  constraint within_limit check (used + reserved <= limit_qty)
);
create table spend_budgets (               -- internal money caps; scope_id null = whole platform
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('platform','workspace','organization')), scope_id uuid,
  period_start date not null, period text not null check (period in ('day','month')),
  limit_micros bigint not null, reserved_micros bigint not null default 0, used_micros bigint not null default 0,
  unique nulls not distinct (scope, scope_id, period, period_start)
);
create table usage_ledger (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,    -- a retry can never charge twice
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  cycle_id uuid, content_item_id uuid,     -- cost per weekly cycle and per format
  operation text not null, metric text not null, quantity int not null check (quantity > 0),
  period_start date not null, budget_ids uuid[] not null default '{}',
  provider text, model text, input_tokens int, output_tokens int, images int, processing_ms int,
  estimated_micros bigint not null default 0, actual_micros bigint,
  status text not null default 'reserved' check (status in ('reserved','succeeded','failed')),
  created_at timestamptz not null default now(), settled_at timestamptz
);
create index on usage_ledger(organization_id, created_at);

-- ---------- Communication, audit, compliance ----------
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references organizations(id) on delete cascade,
  kind text not null, body jsonb not null default '{}', action_url text,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index on notifications(user_id, created_at desc);
create table assistant_actions (           -- chat requests that change something, with explicit confirmation
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  request text not null, proposal jsonb not null,
  status text not null default 'proposed' check (status in ('proposed','confirmed','completed','failed','dismissed')),
  created_at timestamptz not null default now()
);
create table support_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  summary text not null, context jsonb not null default '{}',
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now()
);
create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid, actor_role text not null, organization_id uuid, workspace_id uuid,
  action text not null, target text, detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on audit_logs(organization_id, created_at desc);
create table webhook_events (
  provider text not null, event_id text not null, payload jsonb not null,
  received_at timestamptz not null default now(), processed_at timestamptz,
  primary key (provider, event_id)
);
create table data_requests (               -- export, account deletion, Meta deletion callback
  id uuid primary key default gen_random_uuid(),
  user_id uuid, organization_id uuid, external_user_id text,
  kind text not null check (kind in ('export','delete')),
  confirmation_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  status text not null default 'received' check (status in ('received','processing','done','failed')),
  created_at timestamptz not null default now(), completed_at timestamptz
);
