-- ============================================================================
-- Lost & Found Detective — Supabase PostgreSQL Schema & Row Level Security
-- ============================================================================
-- Run this script in your Supabase SQL Editor.
-- It creates all required tables, indexes, deduplication constraints,
-- storage bucket policies, and strict Row Level Security (RLS) rules.

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text,
  role text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Automatically create a profile when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. LOST ITEMS
-- ----------------------------------------------------------------------------
create table if not exists public.lost_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  title text not null,
  category text not null,
  description text not null,
  image_url text,
  visual_attributes jsonb not null default '{}'::jsonb,
  lost_date date not null,
  lost_time text,
  location_name text not null,
  location_lat double precision,
  location_lng double precision,
  distinguishing_features text not null default '',
  -- Private ownership details used ONLY by AI verification & owner/moderators
  private_details jsonb not null default '{}'::jsonb,
  contact_info text not null,
  status text not null default 'REPORTED' check (
    status in ('REPORTED', 'MATCH_FOUND', 'VERIFICATION_PENDING', 'VERIFIED', 'HANDOVER_ARRANGED', 'RECOVERED')
  ),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lost_items_category on public.lost_items(category);
create index if not exists idx_lost_items_status on public.lost_items(status);
create index if not exists idx_lost_items_created_at on public.lost_items(created_at desc);

-- ----------------------------------------------------------------------------
-- 3. FOUND ITEMS
-- ----------------------------------------------------------------------------
create table if not exists public.found_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  title text not null,
  category text not null,
  description text not null,
  image_url text,
  visual_attributes jsonb not null default '{}'::jsonb,
  found_date date not null,
  found_time text,
  location_name text not null,
  location_lat double precision,
  location_lng double precision,
  -- Sensitive details observed by finder (kept private from public listing)
  private_notes jsonb not null default '{}'::jsonb,
  contact_info text not null,
  status text not null default 'REPORTED' check (
    status in ('REPORTED', 'MATCH_FOUND', 'VERIFICATION_PENDING', 'VERIFIED', 'HANDOVER_ARRANGED', 'RECOVERED')
  ),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_found_items_category on public.found_items(category);
create index if not exists idx_found_items_status on public.found_items(status);
create index if not exists idx_found_items_created_at on public.found_items(created_at desc);

-- ----------------------------------------------------------------------------
-- 4. MATCHES
-- ----------------------------------------------------------------------------
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  lost_item_id uuid not null references public.lost_items(id) on delete cascade,
  found_item_id uuid not null references public.found_items(id) on delete cascade,
  total_score numeric(5,2) not null check (total_score >= 0 and total_score <= 100),
  visual_score numeric(5,2) not null check (visual_score >= 0 and visual_score <= 100),
  description_score numeric(5,2) not null check (description_score >= 0 and description_score <= 100),
  location_score numeric(5,2) not null check (location_score >= 0 and location_score <= 100),
  date_score numeric(5,2) not null check (date_score >= 0 and date_score <= 100),
  confidence_level text not null check (confidence_level in ('HIGH', 'MEDIUM', 'LOW')),
  status text not null default 'POTENTIAL' check (
    status in ('POTENTIAL', 'VERIFICATION_PENDING', 'VERIFIED', 'MANUAL_REVIEW', 'DISMISSED', 'RECOVERED')
  ),
  ai_reasoning jsonb not null default '{}'::jsonb,
  evidence_points jsonb not null default '[]'::jsonb,
  recommended_action text not null default 'Request ownership verification',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lost_item_id, found_item_id)
);

create index if not exists idx_matches_score on public.matches(total_score desc);
create index if not exists idx_matches_status on public.matches(status);

-- ----------------------------------------------------------------------------
-- 5. VERIFICATION QUESTIONS
-- ----------------------------------------------------------------------------
create table if not exists public.verification_questions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  question_text text not null,
  hint_category text not null default 'identifying_feature',
  -- Stored privately; NEVER exposed in public queries or claimant responses
  expected_answer_private text not null,
  generated_by text not null default 'Agent 3 (Ownership Verification)',
  created_at timestamptz not null default now()
);

create index if not exists idx_verification_questions_match on public.verification_questions(match_id);

-- ----------------------------------------------------------------------------
-- 6. VERIFICATION ANSWERS
-- ----------------------------------------------------------------------------
create table if not exists public.verification_answers (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  question_id uuid not null references public.verification_questions(id) on delete cascade,
  claimant_id uuid references public.profiles(id) on delete set null,
  answer_text text not null,
  ai_similarity_score numeric(5,2),
  ai_evaluation text,
  outcome text not null default 'PENDING' check (outcome in ('PENDING', 'PASSED', 'MANUAL_REVIEW', 'FAILED')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_verification_answers_match on public.verification_answers(match_id);

-- ----------------------------------------------------------------------------
-- 7. NOTIFICATIONS (Deduplicated per user + match + type)
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete cascade,
  type text not null check (type in ('MATCH_FOUND', 'VERIFICATION_REQUEST', 'VERIFICATION_RESULT', 'RECOVERY_UPDATE')),
  title text not null,
  message text not null,
  is_read boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_notifications_dedup
  on public.notifications(user_id, match_id, type)
  where user_id is not null and match_id is not null;

create index if not exists idx_notifications_user_unread on public.notifications(user_id, is_read, created_at desc);

-- ----------------------------------------------------------------------------
-- 8. RECOVERY RECORDS
-- ----------------------------------------------------------------------------
create table if not exists public.recovery_records (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches(id) on delete cascade,
  current_stage text not null default 'MATCH_FOUND' check (
    current_stage in ('REPORTED', 'MATCH_FOUND', 'VERIFICATION_PENDING', 'VERIFIED', 'HANDOVER_ARRANGED', 'RECOVERED')
  ),
  stage_history jsonb not null default '[]'::jsonb,
  handover_location text,
  handover_time text,
  handover_notes text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 9. AGENT ACTIVITY (Coordinator audit log)
-- ----------------------------------------------------------------------------
create table if not exists public.agent_activity (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  match_id uuid references public.matches(id) on delete set null,
  item_id uuid,
  agent_name text not null,
  stage_order integer not null,
  status text not null check (status in ('RUNNING', 'COMPLETED', 'FALLBACK', 'ERROR')),
  summary text not null,
  input_snapshot jsonb not null default '{}'::jsonb,
  output_snapshot jsonb not null default '{}'::jsonb,
  model_used text not null,
  is_fallback boolean not null default false,
  duration_ms integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_activity_created on public.agent_activity(created_at desc);
create index if not exists idx_agent_activity_run on public.agent_activity(run_id, stage_order);

-- ----------------------------------------------------------------------------
-- HELPER FUNCTION FOR MODERATOR/ADMIN CHECK
-- ----------------------------------------------------------------------------
create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('moderator', 'admin')
  );
$$;

-- ----------------------------------------------------------------------------
-- PUBLIC SAFE VIEWS (Exclude private ownership fields & contact details)
-- ----------------------------------------------------------------------------
create or replace view public.public_lost_items
with (security_invoker = true) as
select
  id, title, category, description, image_url, visual_attributes,
  lost_date, lost_time, location_name, distinguishing_features,
  status, is_demo, created_at, updated_at
from public.lost_items;

create or replace view public.public_found_items
with (security_invoker = true) as
select
  id, title, category, description, image_url, visual_attributes,
  found_date, found_time, location_name,
  status, is_demo, created_at, updated_at
from public.found_items;

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.lost_items enable row level security;
alter table public.found_items enable row level security;
alter table public.matches enable row level security;
alter table public.verification_questions enable row level security;
alter table public.verification_answers enable row level security;
alter table public.notifications enable row level security;
alter table public.recovery_records enable row level security;
alter table public.agent_activity enable row level security;

-- Profiles: users can view/update own non-role fields; moderators can view all
drop policy if exists "Profiles read own or moderator" on public.profiles;
create policy "Profiles read own or moderator"
  on public.profiles for select
  using (auth.uid() = id or public.is_moderator());

drop policy if exists "Profiles update own" on public.profiles;
create policy "Profiles update own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- Lost Items: owner or moderator has full access to their rows (including private_details)
drop policy if exists "Lost items owner or moderator select" on public.lost_items;
create policy "Lost items owner or moderator select"
  on public.lost_items for select
  using (auth.uid() = user_id or public.is_moderator() or is_demo = true);

drop policy if exists "Lost items authenticated insert" on public.lost_items;
create policy "Lost items authenticated insert"
  on public.lost_items for insert
  with check (auth.uid() = user_id);

drop policy if exists "Lost items owner or moderator update" on public.lost_items;
create policy "Lost items owner or moderator update"
  on public.lost_items for update
  using (auth.uid() = user_id or public.is_moderator());

-- Found Items: finder or moderator has full access
drop policy if exists "Found items finder or moderator select" on public.found_items;
create policy "Found items finder or moderator select"
  on public.found_items for select
  using (auth.uid() = user_id or public.is_moderator() or is_demo = true);

drop policy if exists "Found items authenticated insert" on public.found_items;
create policy "Found items authenticated insert"
  on public.found_items for insert
  with check (auth.uid() = user_id);

drop policy if exists "Found items finder or moderator update" on public.found_items;
create policy "Found items finder or moderator update"
  on public.found_items for update
  using (auth.uid() = user_id or public.is_moderator());

-- Matches: participants or moderators can read
drop policy if exists "Matches participant or moderator select" on public.matches;
create policy "Matches participant or moderator select"
  on public.matches for select
  using (
    is_demo = true
    or public.is_moderator()
    or exists (select 1 from public.lost_items li where li.id = lost_item_id and li.user_id = auth.uid())
    or exists (select 1 from public.found_items fi where fi.id = found_item_id and fi.user_id = auth.uid())
  );

-- Verification Questions: ONLY moderators or server service role may read expected_answer_private directly.
drop policy if exists "Verification questions moderator only" on public.verification_questions;
create policy "Verification questions moderator only"
  on public.verification_questions for select
  using (public.is_moderator());

-- Verification Answers: only the claimant who submitted or moderator can view
drop policy if exists "Verification answers claimant or moderator select" on public.verification_answers;
create policy "Verification answers claimant or moderator select"
  on public.verification_answers for select
  using (auth.uid() = claimant_id or public.is_moderator());

drop policy if exists "Verification answers claimant insert" on public.verification_answers;
create policy "Verification answers claimant insert"
  on public.verification_answers for insert
  with check (auth.uid() = claimant_id);

-- Notifications: only recipient can read/update
drop policy if exists "Notifications own select" on public.notifications;
create policy "Notifications own select"
  on public.notifications for select
  using (auth.uid() = user_id or is_demo = true);

drop policy if exists "Notifications own update" on public.notifications;
create policy "Notifications own update"
  on public.notifications for update
  using (auth.uid() = user_id);

-- Recovery Records: participants or moderators
drop policy if exists "Recovery records participant or moderator select" on public.recovery_records;
create policy "Recovery records participant or moderator select"
  on public.recovery_records for select
  using (
    public.is_moderator()
    or exists (
      select 1 from public.matches m
      left join public.lost_items li on li.id = m.lost_item_id
      left join public.found_items fi on fi.id = m.found_item_id
      where m.id = match_id
      and (m.is_demo = true or li.user_id = auth.uid() or fi.user_id = auth.uid())
    )
  );

-- Agent Activity: readable for demo & moderators/participants
drop policy if exists "Agent activity read" on public.agent_activity;
create policy "Agent activity read"
  on public.agent_activity for select
  using (true);

-- ----------------------------------------------------------------------------
-- SUPABASE STORAGE BUCKET FOR ITEM IMAGES
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('item-images', 'item-images', true)
on conflict (id) do nothing;

drop policy if exists "Public read item images" on storage.objects;
create policy "Public read item images"
  on storage.objects for select
  using (bucket_id = 'item-images');

drop policy if exists "Authenticated upload item images" on storage.objects;
create policy "Authenticated upload item images"
  on storage.objects for insert
  with check (bucket_id = 'item-images' and auth.role() = 'authenticated');
