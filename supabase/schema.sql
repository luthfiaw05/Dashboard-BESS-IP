-- Saved BESS model runs, so a finished run never has to be solved again.
-- Run in the Supabase SQL Editor (project nsxmhwbrvbuybfnmszyd); safe to re-run.
--
-- Access model: the dashboard uses only the publishable key (role anon).
-- anon may read and add runs; it cannot change or delete them.

create table if not exists public.bess_runs (
  id bigint generated always as identity primary key,
  run_id text not null unique check (char_length(run_id) between 1 and 100),
  saved_at timestamptz not null default now(),
  run_created_at timestamptz,
  optimization_mode text,
  solver text,
  termination_condition text,
  load_source text,
  -- summary.csv of the base case, for the history list without loading results.
  summary jsonb not null,
  -- Full results as served by GET /api/runs/{id}/results (base, dispatch, sensitivity).
  results jsonb not null
);

create index if not exists bess_runs_saved_at_idx on public.bess_runs (saved_at desc);

alter table public.bess_runs enable row level security;

-- New tables are not exposed to the Data API automatically; grant explicitly.
grant select, insert on table public.bess_runs to anon, authenticated;
-- Projects that still auto-expose tables grant everything by default; saved runs stay immutable.
revoke update, delete, truncate on table public.bess_runs from anon, authenticated;

drop policy if exists "bess_runs readable" on public.bess_runs;
create policy "bess_runs readable" on public.bess_runs
  for select to anon, authenticated
  using (true);

drop policy if exists "bess_runs insertable" on public.bess_runs;
create policy "bess_runs insertable" on public.bess_runs
  for insert to anon, authenticated
  with check (true);

-- ---------------------------------------------------------------------------
-- Run queue: the dashboard (e.g. on Vercel) adds a request, the laptop that
-- computes the model claims it, runs it, and stores the result in bess_runs.
--
-- Browsers (publishable key) may add requests and read them. Only the laptop
-- worker changes a request, using the secret key (service_role, bypasses RLS).

create table if not exists public.bess_run_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  -- Same input the dashboard sends to POST /api/runs.
  payload jsonb not null,
  run_id text,
  message text,
  claimed_by text,
  updated_at timestamptz not null default now()
);

-- The worker only looks for queued requests.
create index if not exists bess_run_requests_queued_idx on public.bess_run_requests (id) where status = 'queued';

alter table public.bess_run_requests enable row level security;

grant select, insert on table public.bess_run_requests to anon, authenticated;
revoke update, delete, truncate on table public.bess_run_requests from anon, authenticated;
grant select, insert, update on table public.bess_run_requests to service_role;
grant select, insert on table public.bess_runs to service_role;

drop policy if exists "bess_run_requests readable" on public.bess_run_requests;
create policy "bess_run_requests readable" on public.bess_run_requests
  for select to anon, authenticated
  using (true);

-- New requests always start queued; only the worker sets progress or results.
drop policy if exists "bess_run_requests insertable" on public.bess_run_requests;
create policy "bess_run_requests insertable" on public.bess_run_requests
  for insert to anon, authenticated
  with check (status = 'queued' and run_id is null and message is null and claimed_by is null);
