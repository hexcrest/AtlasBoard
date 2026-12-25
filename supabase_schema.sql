-- AtlasBoard Real-Time Online Database Schema (Supabase / PostgreSQL)
-- Run this in your Supabase SQL Editor to enable shared board persistence across devices.

create table if not exists public.atlas_boards (
  id text primary key,
  join_code text,
  owner_id text not null,
  owner_name text not null,
  title text not null default 'Untitled',
  shared boolean not null default true,
  snapshot jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_atlas_boards_join_code on public.atlas_boards (join_code);

alter table public.atlas_boards enable row level security;

-- Public collaboration access for shared AtlasBoard documents (controlled via board ID & share link permissions)
create policy "atlas_boards_select" on public.atlas_boards
  for select using (true);

create policy "atlas_boards_insert" on public.atlas_boards
  for insert with check (true);

create policy "atlas_boards_update" on public.atlas_boards
  for update using (true);
