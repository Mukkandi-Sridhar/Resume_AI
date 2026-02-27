create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email varchar(320) not null unique,
  full_name varchar(200),
  avatar_url varchar(500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists auth_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider varchar(50) not null,
  provider_account_id varchar(255) not null,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_provider_account unique (provider, provider_account_id)
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  refresh_token_hash varchar(128) not null,
  csrf_token varchar(128) not null,
  ip_address varchar(64),
  user_agent varchar(500),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title varchar(255) not null default 'Untitled Resume',
  target_role varchar(150),
  resume_data jsonb not null default '{}'::jsonb,
  section_states jsonb not null default '{}'::jsonb,
  current_version_number integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists resume_versions (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references resumes(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  version_number integer not null,
  diff jsonb not null default '{}'::jsonb,
  full_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  constraint uq_resume_version_number unique (resume_id, version_number)
);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references resumes(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role varchar(16) not null,
  section varchar(32),
  content text not null,
  extracted_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references resumes(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  version_id uuid references resume_versions(id) on delete set null,
  impact numeric(5,2) not null default 0,
  clarity numeric(5,2) not null default 0,
  ats numeric(5,2) not null default 0,
  seniority numeric(5,2) not null default 0,
  section_scores jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists analytics_events (
  id bigserial primary key,
  user_id uuid references users(id) on delete set null,
  resume_id uuid references resumes(id) on delete set null,
  request_id varchar(64),
  event_name varchar(120) not null,
  latency_ms integer,
  tokens_used integer,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_resumes_user_created on resumes(user_id, created_at);
create index if not exists idx_resumes_user_updated on resumes(user_id, updated_at);
create index if not exists idx_resume_versions_resume_created on resume_versions(resume_id, created_at);
create index if not exists idx_resume_versions_user_created on resume_versions(user_id, created_at);
create index if not exists idx_chat_messages_resume_created on chat_messages(resume_id, created_at);
create index if not exists idx_chat_messages_user_created on chat_messages(user_id, created_at);
create index if not exists idx_scores_resume_created on scores(resume_id, created_at);
create index if not exists idx_scores_user_created on scores(user_id, created_at);
create index if not exists idx_analytics_user_created on analytics_events(user_id, created_at);
create index if not exists idx_analytics_resume_created on analytics_events(resume_id, created_at);
create index if not exists idx_analytics_request on analytics_events(request_id);

