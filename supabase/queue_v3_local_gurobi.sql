-- Queue v3: Gurobi may also run on the model computer (named-user academic license).
-- Run once in the Supabase SQL Editor AFTER queue_v2.sql; safe to re-run.
--
-- Routing for gurobi: a licensed cloud worker online -> 'cloud'; else a licensed local
-- worker online -> 'local'; else refused (GUROBI_NOT_READY). HiGHS/SCIP stay 'local'
-- and may wait in the queue while the model computer is off.

create or replace function public.bess_gurobi_target()
returns text language sql stable
set search_path = ''
as $$
  select w.execution_target
  from public.bess_workers w
  where public.bess_worker_online(w.heartbeat_at)
    and coalesce((w.solvers #>> '{gurobi,ready}')::boolean, false)
  order by (w.execution_target = 'cloud') desc, w.heartbeat_at desc
  limit 1
$$;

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

revoke execute on function public.bess_gurobi_target() from public, anon, authenticated;
grant execute on function public.bess_gurobi_target() to service_role;
revoke execute on function public.submit_run_request(jsonb, text, uuid, int, text) from public, anon, authenticated;
grant execute on function public.submit_run_request(jsonb, text, uuid, int, text) to service_role;
