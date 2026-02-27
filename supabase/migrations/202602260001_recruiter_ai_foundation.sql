-- RecruiterAI foundation migration
-- Phase 1: schema, auth hooks, and row-level security

create extension if not exists pgcrypto with schema public;

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'app_role'
  ) then
    create type public.app_role as enum ('user', 'premium', 'admin');
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'resume_section_state'
  ) then
    create type public.resume_section_state as enum (
      'EMPTY',
      'COLLECTING',
      'DRAFTED',
      'REFINED',
      'FINAL'
    );
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'chat_message_role'
  ) then
    create type public.chat_message_role as enum ('user', 'assistant', 'system');
  end if;
end
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null default 'user',
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, role)
);

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Untitled Resume',
  target_role text,
  resume_data jsonb not null default '{}'::jsonb,
  section_states jsonb not null default '{}'::jsonb,
  current_version_number integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint resumes_resume_data_is_object
    check (jsonb_typeof(resume_data) = 'object'),
  constraint resumes_section_states_is_object
    check (jsonb_typeof(section_states) = 'object')
);

create table if not exists public.resume_versions (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references public.resumes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  version_number integer not null,
  snapshot jsonb not null,
  diff jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint resume_versions_snapshot_is_object
    check (jsonb_typeof(snapshot) = 'object'),
  constraint resume_versions_diff_is_object
    check (jsonb_typeof(diff) = 'object'),
  constraint resume_versions_resume_version_unique
    unique (resume_id, version_number)
);

create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid not null references public.resumes (id) on delete cascade,
  active_section text not null,
  status text not null default 'active',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  constraint chat_sessions_metadata_is_object
    check (jsonb_typeof(metadata) = 'object')
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.chat_message_role not null,
  content text not null,
  extracted_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint chat_messages_extracted_data_is_object
    check (jsonb_typeof(extracted_data) = 'object')
);

create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references public.resumes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  version_id uuid references public.resume_versions (id) on delete set null,
  section_scores jsonb not null default '{}'::jsonb,
  overall_score numeric(5,2) not null default 0,
  impact_score numeric(4,2) not null default 0,
  clarity_score numeric(4,2) not null default 0,
  ats_score numeric(5,2) not null default 0,
  seniority_score numeric(4,2) not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint scores_section_scores_is_object
    check (jsonb_typeof(section_scores) = 'object')
);

create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid references public.resumes (id) on delete cascade,
  event_name text not null,
  event_data jsonb not null default '{}'::jsonb,
  token_usage integer,
  latency_ms integer,
  request_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  constraint analytics_events_event_data_is_object
    check (jsonb_typeof(event_data) = 'object')
);

create index if not exists idx_resumes_user_id
  on public.resumes (user_id);

create index if not exists idx_resume_versions_resume_id_created_at
  on public.resume_versions (resume_id, created_at desc);

create index if not exists idx_chat_sessions_user_id_created_at
  on public.chat_sessions (user_id, created_at desc);

create index if not exists idx_chat_messages_session_id_created_at
  on public.chat_messages (session_id, created_at asc);

create index if not exists idx_scores_resume_id_created_at
  on public.scores (resume_id, created_at desc);

create index if not exists idx_analytics_events_user_id_created_at
  on public.analytics_events (user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_profiles_set_updated_at on public.profiles;
create trigger trg_profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

drop trigger if exists trg_resumes_set_updated_at on public.resumes;
create trigger trg_resumes_set_updated_at
before update on public.resumes
for each row
execute function public.set_updated_at();

drop trigger if exists trg_chat_sessions_set_updated_at on public.chat_sessions;
create trigger trg_chat_sessions_set_updated_at
before update on public.chat_sessions
for each row
execute function public.set_updated_at();

drop trigger if exists trg_scores_set_updated_at on public.scores;
create trigger trg_scores_set_updated_at
before update on public.scores
for each row
execute function public.set_updated_at();

create or replace function public.has_role(
  required_role public.app_role,
  uid uuid default auth.uid()
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = coalesce(uid, auth.uid())
      and (ur.role = required_role or ur.role = 'admin')
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'user')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.resumes enable row level security;
alter table public.resume_versions enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.scores enable row level security;
alter table public.analytics_events enable row level security;

drop policy if exists "Profiles are readable by owner" on public.profiles;
create policy "Profiles are readable by owner"
on public.profiles
for select
using (auth.uid() = id);

drop policy if exists "Profiles are insertable by owner" on public.profiles;
create policy "Profiles are insertable by owner"
on public.profiles
for insert
with check (auth.uid() = id);

drop policy if exists "Profiles are updatable by owner" on public.profiles;
create policy "Profiles are updatable by owner"
on public.profiles
for update
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "User roles are readable by owner" on public.user_roles;
create policy "User roles are readable by owner"
on public.user_roles
for select
using (auth.uid() = user_id);

drop policy if exists "User roles are manageable by admin" on public.user_roles;
create policy "User roles are manageable by admin"
on public.user_roles
for all
using (public.has_role('admin'))
with check (public.has_role('admin'));

drop policy if exists "Resumes are owner scoped" on public.resumes;
create policy "Resumes are owner scoped"
on public.resumes
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Resume versions are owner scoped" on public.resume_versions;
create policy "Resume versions are owner scoped"
on public.resume_versions
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Chat sessions are owner scoped" on public.chat_sessions;
create policy "Chat sessions are owner scoped"
on public.chat_sessions
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Chat messages are owner scoped" on public.chat_messages;
create policy "Chat messages are owner scoped"
on public.chat_messages
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Scores are owner scoped" on public.scores;
create policy "Scores are owner scoped"
on public.scores
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Analytics events are owner scoped" on public.analytics_events;
create policy "Analytics events are owner scoped"
on public.analytics_events
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

grant usage on schema public to authenticated;
grant execute on function public.has_role(public.app_role, uuid)
to authenticated, service_role;
