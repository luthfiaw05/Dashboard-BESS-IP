-- Queue v2: cloud datasets, worker registry, leased run requests.
-- Run once in the Supabase SQL Editor AFTER schema.sql; safe to re-run.
--
-- Who may do what:
--   anon (browser, publishable key): read run requests, workers and saved runs. Nothing else.
--   service_role (secret key, server side only): everything below, through the functions.
--     Used by the dashboard server (Next.js /queue route), the prep API and the workers.
-- Routing (solver -> execution target) is decided here, from the payload, never by the browser:
--   highs, scip -> 'local'  (model computer)      gurobi -> 'cloud' (cloud worker)

-- ------------------------------------------------------------------ datasets
-- Uploaded load CSVs live in the private bucket bess-datasets; this table is their index.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bess-datasets', 'bess-datasets', false, 52428800, array['text/csv', 'text/plain', 'application/vnd.ms-excel', 'application/octet-stream'])
on conflict (id) do nothing;

create table if not exists public.bess_datasets (
  dataset_id uuid primary key default gen_random_uuid(),
  original_name text not null check (char_length(original_name) between 1 and 255),
  storage_path text not null unique,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  -- One shared dashboard account for now; per-user isolation needs Supabase Auth.
  owner text not null default 'shared',
  uploaded_at timestamptz not null default now(),
  -- Structure check at upload: columns, row count, detected separator.
  csv_check jsonb not null default '{}'::jsonb
);
alter table public.bess_datasets enable row level security;
revoke all on table public.bess_datasets from anon, authenticated;
grant select, insert on table public.bess_datasets to service_role;

-- ------------------------------------------------------------------- workers
create table if not exists public.bess_workers (
  worker_id text primary key check (char_length(worker_id) between 1 and 100),
  execution_target text not null check (execution_target in ('local', 'cloud')),
  -- {"highs": {"ready": true, "version": "1.15.1"}, "gurobi": {"ready": false, "code": "LICENSE_MISSING", "detail": "..."}}
  solvers jsonb not null default '{}'::jsonb,
  version text,
  started_at timestamptz not null default now(),
  heartbeat_at timestamptz not null default now(),
  current_request_id bigint
);
alter table public.bess_workers enable row level security;
grant select on table public.bess_workers to anon, authenticated;
revoke insert, update, delete, truncate on table public.bess_workers from anon, authenticated;
grant select, insert, update on table public.bess_workers to service_role;
drop policy if exists "bess_workers readable" on public.bess_workers;
create policy "bess_workers readable" on public.bess_workers for select to anon, authenticated using (true);

-- -------------------------------------------------------------- run requests
alter table public.bess_run_requests
  add column if not exists solver text,
  add column if not exists execution_target text check (execution_target in ('local', 'cloud')),
  add column if not exists idempotency_key text unique check (char_length(idempotency_key) between 8 and 100),
  add column if not exists attempt int not null default 0,
  add column if not exists max_attempts int not null default 2 check (max_attempts between 1 and 5),
  add column if not exists attempt_id uuid,
  add column if not exists lease_expires_at timestamptz,
  add column if not exists heartbeat_at timestamptz,
  add column if not exists started_at timestamptz,
  add column if not exists finished_at timestamptz,
  add column if not exists dataset_id uuid references public.bess_datasets (dataset_id),
  add column if not exists dataset_sha256 text,
  add column if not exists schema_version int,
  add column if not exists model_version text,
  -- What the solver actually used after model defaults (written by the worker).
  add column if not exists effective_config jsonb,
  -- Job status (status) and solver outcome are separate: a job can finish with an infeasible model.
  add column if not exists solver_status text,
  add column if not exists error_code text;

create index if not exists bess_run_requests_claim_idx on public.bess_run_requests (execution_target, id) where status = 'queued';
create index if not exists bess_run_requests_lease_idx on public.bess_run_requests (lease_expires_at) where status = 'running';

-- Requests are created only through submit_run_request (routing + idempotency).
revoke insert on table public.bess_run_requests from anon, authenticated;
drop policy if exists "bess_run_requests insertable" on public.bess_run_requests;

-- Saved runs are written only by workers (secret key); browsers read them.
revoke insert on table public.bess_runs from anon, authenticated;
drop policy if exists "bess_runs insertable" on public.bess_runs;
alter table public.bess_runs add column if not exists request_id bigint;
alter table public.bess_runs add column if not exists execution_target text;

-- ------------------------------------------------------------------ functions
-- A worker counts as online when its heartbeat is at most this old.
create or replace function public.bess_worker_online(p_heartbeat timestamptz)
returns boolean language sql immutable
set search_path = ''
as $$ select p_heartbeat > now() - interval '2 minutes' $$;

create or replace function public.submit_run_request(
  p_payload jsonb,
  p_idempotency_key text,
  p_dataset_id uuid default null,
  p_schema_version int default null,
  p_model_version text default null
) returns public.bess_run_requests
language plpgsql security definer
set search_path = ''
as $$
declare
  v_solver text := lower(coalesce(p_payload #>> '{solver,solver}', ''));
  v_target text;
  v_sha text;
  v_row public.bess_run_requests;
begin
  -- Same click / network retry: hand back the request that already exists.
  select * into v_row from public.bess_run_requests where idempotency_key = p_idempotency_key;
  if found then
    return v_row;
  end if;

  v_target := case v_solver when 'gurobi' then 'cloud' when 'highs' then 'local' when 'scip' then 'local' end;
  if v_target is null then
    raise exception 'SOLVER_UNKNOWN: solver % is not supported', v_solver using errcode = '22023';
  end if;
  if v_target = 'cloud' and not exists (
    select 1 from public.bess_workers w
    where w.execution_target = 'cloud'
      and public.bess_worker_online(w.heartbeat_at)
      and coalesce((w.solvers #>> '{gurobi,ready}')::boolean, false)
  ) then
    raise exception 'GUROBI_NOT_READY: no cloud worker with a working Gurobi license is online. Choose HiGHS or SCIP, or try again once Gurobi is activated.'
      using errcode = 'P0001';
  end if;
  if p_dataset_id is not null then
    select d.sha256 into v_sha from public.bess_datasets d where d.dataset_id = p_dataset_id;
    if v_sha is null then
      raise exception 'DATASET_NOT_FOUND: dataset % does not exist', p_dataset_id using errcode = '22023';
    end if;
  end if;

  insert into public.bess_run_requests
    (payload, solver, execution_target, idempotency_key, dataset_id, dataset_sha256, schema_version, model_version, message)
  values
    (p_payload, v_solver, v_target, p_idempotency_key, p_dataset_id, v_sha, p_schema_version, p_model_version,
     case v_target when 'cloud' then 'Waiting for the cloud worker' else 'Waiting for the model computer' end)
  on conflict (idempotency_key) do nothing
  returning * into v_row;
  if v_row.id is null then  -- lost a race with the same key
    select * into v_row from public.bess_run_requests where idempotency_key = p_idempotency_key;
  end if;
  return v_row;
end $$;

-- Atomic claim with a lease. Expired leases (worker died) go back to the queue, or fail
-- once max_attempts is used up, so nothing stays "running" forever.
create or replace function public.claim_run_request(p_worker text, p_target text, p_lease_seconds int default 120)
returns setof public.bess_run_requests
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.bess_run_requests r
  set status = case when r.attempt >= r.max_attempts then 'failed' else 'queued' end,
      error_code = case when r.attempt >= r.max_attempts then 'LEASE_EXPIRED' else r.error_code end,
      message = case when r.attempt >= r.max_attempts
                     then 'The worker stopped responding; no attempts left.'
                     else 'The worker stopped responding; queued again.' end,
      finished_at = case when r.attempt >= r.max_attempts then now() else null end,
      attempt_id = null, lease_expires_at = null, updated_at = now()
  where r.status = 'running' and r.execution_target = p_target and r.lease_expires_at < now();

  return query
  update public.bess_run_requests r
  set status = 'running', attempt = r.attempt + 1, attempt_id = gen_random_uuid(),
      claimed_by = p_worker, started_at = now(), heartbeat_at = now(),
      lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      message = 'Picked up by ' || p_worker, updated_at = now()
  where r.id = (
    select q.id from public.bess_run_requests q
    where q.status = 'queued' and q.execution_target = p_target
    order by q.id
    limit 1
    for update skip locked
  )
  returning r.*;
end $$;

-- Extends the lease. Returns false when this attempt no longer owns the request
-- (lease expired and someone else took it): the worker must drop its work.
create or replace function public.heartbeat_run_request(p_id bigint, p_attempt_id uuid, p_lease_seconds int default 120, p_message text default null)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.bess_run_requests
  set heartbeat_at = now(), lease_expires_at = now() + make_interval(secs => p_lease_seconds),
      message = coalesce(p_message, message), updated_at = now()
  where id = p_id and attempt_id = p_attempt_id and status = 'running';
  return found;
end $$;

-- Final state, accepted only from the attempt that owns the request (no late overwrites).
create or replace function public.finish_run_request(
  p_id bigint, p_attempt_id uuid, p_status text, p_run_id text default null,
  p_solver_status text default null, p_error_code text default null, p_message text default null,
  p_effective_config jsonb default null
) returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_status not in ('done', 'failed') then
    raise exception 'finish status must be done or failed' using errcode = '22023';
  end if;
  update public.bess_run_requests
  set status = p_status, run_id = coalesce(p_run_id, run_id), solver_status = p_solver_status,
      error_code = p_error_code, message = p_message, effective_config = coalesce(p_effective_config, effective_config),
      finished_at = now(), lease_expires_at = null, updated_at = now()
  where id = p_id and attempt_id = p_attempt_id and status = 'running';
  return found;
end $$;

create or replace function public.worker_heartbeat(p_worker text, p_target text, p_solvers jsonb, p_version text default null, p_current_request bigint default null)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.bess_workers (worker_id, execution_target, solvers, version, heartbeat_at, current_request_id)
  values (p_worker, p_target, p_solvers, p_version, now(), p_current_request)
  on conflict (worker_id) do update
  set execution_target = excluded.execution_target, solvers = excluded.solvers, version = excluded.version,
      heartbeat_at = now(), current_request_id = excluded.current_request_id;
$$;

-- Only the server side (secret key) may call these.
revoke execute on function public.submit_run_request(jsonb, text, uuid, int, text) from public, anon, authenticated;
revoke execute on function public.claim_run_request(text, text, int) from public, anon, authenticated;
revoke execute on function public.heartbeat_run_request(bigint, uuid, int, text) from public, anon, authenticated;
revoke execute on function public.finish_run_request(bigint, uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.worker_heartbeat(text, text, jsonb, text, bigint) from public, anon, authenticated;
grant execute on function public.submit_run_request(jsonb, text, uuid, int, text) to service_role;
grant execute on function public.claim_run_request(text, text, int) to service_role;
grant execute on function public.heartbeat_run_request(bigint, uuid, int, text) to service_role;
grant execute on function public.finish_run_request(bigint, uuid, text, text, text, text, text, jsonb) to service_role;
grant execute on function public.worker_heartbeat(text, text, jsonb, text, bigint) to service_role;
