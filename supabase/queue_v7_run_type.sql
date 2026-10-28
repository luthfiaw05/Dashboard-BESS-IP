-- Queue v7: test runs kept apart from production runs. Run once in the Supabase SQL Editor
-- AFTER queue_v6_atomic_commit.sql; safe to re-run.
--
-- run_type = 'production' (default) | 'test'. A request is a test when its payload carries
-- "run_type": "test" (QA scripts and smoke tests do); the dashboard form never sets it.
-- Test runs stay in the database as evidence; the dashboard lists only production runs.

alter table public.bess_run_requests
  add column if not exists run_type text not null default 'production' check (run_type in ('production', 'test'));
alter table public.bess_runs
  add column if not exists run_type text not null default 'production' check (run_type in ('production', 'test'));
create index if not exists bess_runs_run_type_saved_idx on public.bess_runs (run_type, saved_at desc);

-- Existing QA work (QA datasets, QA scripts' "qa-"/"codex-" idempotency keys, QA run ids).
update public.bess_run_requests
set run_type = 'test'
where run_type <> 'test'
  and (idempotency_key like 'qa-%' or idempotency_key like 'codex-%' or claimed_by like 'qa-%'
       or run_id like 'run_qa%' or payload ->> 'qa' is not null
       or payload #>> '{load,upload_name}' ilike 'qa%');
update public.bess_runs r
set run_type = 'test'
where r.run_type <> 'test'
  and (r.load_source ilike 'qa%' or r.run_id like 'run_qa%'
       or exists (select 1 from public.bess_run_requests q where q.id = r.request_id and q.run_type = 'test'));

-- Same as queue_v3, plus run_type from the payload.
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
  v_run_type text := case when p_payload ->> 'run_type' = 'test' then 'test' else 'production' end;
  v_target text;
  v_sha text;
  v_row public.bess_run_requests;
begin
  -- Same click / network retry: hand back the request that already exists.
  select * into v_row from public.bess_run_requests where idempotency_key = p_idempotency_key;
  if found then
    return v_row;
  end if;

  if v_solver = 'gurobi' then
    v_target := public.bess_gurobi_target();
    if v_target is null then
      raise exception 'GUROBI_NOT_READY: no computer with a working Gurobi license is online. Choose HiGHS or SCIP, or start the model computer.'
        using errcode = 'P0001';
    end if;
  elsif v_solver in ('highs', 'scip') then
    v_target := 'local';
  else
    raise exception 'SOLVER_UNKNOWN: solver % is not supported', v_solver using errcode = '22023';
  end if;

  if p_dataset_id is not null then
    select d.sha256 into v_sha from public.bess_datasets d where d.dataset_id = p_dataset_id;
    if v_sha is null then
      raise exception 'DATASET_NOT_FOUND: dataset % does not exist', p_dataset_id using errcode = '22023';
    end if;
  end if;

  insert into public.bess_run_requests
    (payload, solver, execution_target, idempotency_key, dataset_id, dataset_sha256, schema_version, model_version,
     run_type, message)
  values
    (p_payload, v_solver, v_target, p_idempotency_key, p_dataset_id, v_sha, p_schema_version, p_model_version,
     v_run_type, case v_target when 'cloud' then 'Waiting for the cloud worker' else 'Waiting for the model computer' end)
  on conflict (idempotency_key) do nothing
  returning * into v_row;
  if v_row.id is null then  -- lost a race with the same key
    select * into v_row from public.bess_run_requests where idempotency_key = p_idempotency_key;
  end if;
  return v_row;
end $$;

-- Same as queue_v6; the saved run takes the request's run_type.
create or replace function public.complete_run_request(
  p_id bigint,
  p_attempt_id uuid,
  p_run jsonb,
  p_solver_status text default null,
  p_message text default null,
  p_effective_config jsonb default null
) returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_run_type text;
begin
  update public.bess_run_requests
  set status = 'done', run_id = p_run ->> 'run_id', solver_status = p_solver_status, error_code = null,
      message = p_message, effective_config = coalesce(p_effective_config, effective_config),
      finished_at = now(), lease_expires_at = null, updated_at = now()
  where id = p_id and attempt_id = p_attempt_id and status = 'running'
  returning run_type into v_run_type;
  if not found then
    return false;
  end if;

  insert into public.bess_runs
    (run_id, run_created_at, optimization_mode, solver, termination_condition, load_source,
     summary, results, request_id, execution_target, run_type)
  values
    (p_run ->> 'run_id', (p_run ->> 'run_created_at')::timestamptz, p_run ->> 'optimization_mode',
     p_run ->> 'solver', p_run ->> 'termination_condition', p_run ->> 'load_source',
     p_run -> 'summary', p_run -> 'results', p_id, p_run ->> 'execution_target', v_run_type)
  on conflict (run_id) do nothing;
  return true;
end $$;

revoke execute on function public.submit_run_request(jsonb, text, uuid, int, text) from public, anon, authenticated;
grant execute on function public.submit_run_request(jsonb, text, uuid, int, text) to service_role;
revoke execute on function public.complete_run_request(bigint, uuid, jsonb, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.complete_run_request(bigint, uuid, jsonb, text, text, jsonb) to service_role;
