-- Run this in your Supabase project's SQL Editor (Dashboard -> SQL Editor -> New query)

-- 1. Create the assignments table
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(trim(subject)) > 0 and char_length(subject) <= 60),
  details text not null check (char_length(trim(details)) > 0 and char_length(details) <= 300),
  deadline timestamptz not null,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 2. Index for fast per-user sorting by nearest deadline
create index if not exists assignments_user_deadline_idx
  on public.assignments (user_id, completed, deadline asc);

-- 3. Enable Row Level Security (RLS) so each student only sees their own assignments
alter table public.assignments enable row level security;

-- 4. RLS Policies
drop policy if exists "Users can view their own assignments" on public.assignments;
create policy "Users can view their own assignments"
  on public.assignments
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own assignments" on public.assignments;
create policy "Users can insert their own assignments"
  on public.assignments
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own assignments" on public.assignments;
create policy "Users can update their own assignments"
  on public.assignments
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own assignments" on public.assignments;
create policy "Users can delete their own assignments"
  on public.assignments
  for delete
  using (auth.uid() = user_id);
