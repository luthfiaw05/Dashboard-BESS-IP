-- Queue v6: results of a queued run are committed atomically with the request.
-- Run once in the Supabase SQL Editor AFTER queue_v5_progress.sql; safe to re-run.
--
-- complete_run_request: in ONE transaction, (1) closes the request as done, but only when
-- p_attempt_id still owns it (status running), and (2) inserts the run into bess_runs.
-- An attempt that lost its lease gets false and nothing is published, so a late worker can
-- never put results online for a request another attempt has taken over.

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
begin
  update public.bess_run_requests
  set status = 'done', run_id = p_run ->> 'run_id', solver_status = p_solver_status, error_code = null,
      message = p_message, effective_config = coalesce(p_effective_config, effective_config),
      finished_at = now(), lease_expires_at = null, updated_at = now()
  where id = p_id and attempt_id = p_attempt_id and status = 'running';
  if not found then
    return false;
  end if;

  insert into public.bess_runs
    (run_id, run_created_at, optimization_mode, solver, termination_condition, load_source,
     summary, results, request_id, execution_target)
  values
    (p_run ->> 'run_id', (p_run ->> 'run_created_at')::timestamptz, p_run ->> 'optimization_mode',
     p_run ->> 'solver', p_run ->> 'termination_condition', p_run ->> 'load_source',
     p_run -> 'summary', p_run -> 'results', p_id, p_run ->> 'execution_target')
  on conflict (run_id) do nothing;
  return true;
end $$;

revoke execute on function public.complete_run_request(bigint, uuid, jsonb, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.complete_run_request(bigint, uuid, jsonb, text, text, jsonb) to service_role;
