-- Supabase / PostgreSQL Schema for Oryza Descriptor Data Collector
-- Run this script in the Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.accessions (
  id uuid primary key default gen_random_uuid(),
  accession_number text not null,
  accession_name text not null default '',
  institute_code text not null default '',
  species_type text not null default 'cultivated' check (species_type in ('cultivated', 'wild')),
  scientific_name text not null default 'Oryza sativa',
  cultivar_group text not null default '1',
  sowing_date text not null default '',
  environment text not null default '1',
  plot_number text not null default '',
  plant_spacing_cm text not null default '20',
  row_spacing_cm text not null default '25',
  replications integer not null default 3 check (replications between 1 and 20),
  plants_per_rep integer not null default 5 check (plants_per_rep between 1 and 50),
  observations jsonb not null default '{}'::jsonb,
  photos jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_accessions_number on public.accessions(accession_number);
create index if not exists idx_accessions_updated_at on public.accessions(updated_at desc);

-- Optional: Row Level Security (enable for production apps with Auth)
alter table public.accessions enable row level security;

-- Development policy allowing anon read/write (replace with auth-based policies for production)
drop policy if exists "Allow anon all on accessions" on public.accessions;
create policy "Allow anon all on accessions"
  on public.accessions
  for all
  using (true)
  with check (true);
