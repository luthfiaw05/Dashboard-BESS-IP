-- Queue v4: stopping a run. Run once in the Supabase SQL Editor AFTER queue_v3_local_gurobi.sql;
-- safe to re-run.
--
-- cancel_run_request(id): a queued request is cancelled at once (never starts); a running one
-- gets cancel_requested_at, the worker sees it within seconds, kills the model process and
-- finishes the request as 'cancelled'. A cancelled request whose worker died is not re-queued.

alter table public.bess_run_requests drop constraint if exists bess_run_requests_status_check;
alter table public.bess_run_requests
  add constraint bess_run_requests_status_check check (status in ('queued', 'running', 'done', 'failed', 'cancelled'));
alter table public.bess_run_requests add column if not exists cancel_requested_at timestamptz;

create or replace function public.cancel_run_request(p_id bigint)
returns public.bess_run_requests
language plpgsql security definer
set search_path = ''
as $$
declare
  v_row public.bess_run_requests;
begin
  update public.bess_run_requests
  set status = case when status = 'queued' then 'cancelled' else status end,
      finished_at = case when status = 'queued' then now() else finished_at end,
      cancel_requested_at = coalesce(cancel_requested_at, now()),
      message = case when status = 'queued' then 'Stopped before it started.' else 'Stopping…' end,
      updated_at = now()
  where id = p_id and status in ('queued', 'running')
  returning * into v_row;
  if v_row.id is null then
    select * into v_row from public.bess_run_requests where id = p_id;
  end if;
  return v_row;
end $$;

-- Same as queue_v2, plus: an expired lease of a request that was asked to stop ends as cancelled.
create or replace function public.claim_run_request(p_worker text, p_target text, p_lease_seconds int default 120)
returns setof public.bess_run_requests
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.bess_run_requests r
  set status = case when r.cancel_requested_at is not null then 'cancelled'
                    when r.attempt >= r.max_attempts then 'failed' else 'queued' end,
      error_code = case when r.cancel_requested_at is null and r.attempt >= r.max_attempts then 'LEASE_EXPIRED' else r.error_code end,
      message = case when r.cancel_requested_at is not null then 'Stopped.'
                     when r.attempt >= r.max_attempts then 'The worker stopped responding; no attempts left.'
                     else 'The worker stopped responding; queued again.' end,
      finished_at = case when r.cancel_requested_at is not null or r.attempt >= r.max_attempts then now() else null end,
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

-- Same as queue_v2, plus the 'cancelled' final state.
create or replace function public.finish_run_request(
  p_id bigint, p_attempt_id uuid, p_status text, p_run_id text default null,
  p_solver_status text default null, p_error_code text default null, p_message text default null,
  p_effective_config jsonb default null
) returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_status not in ('done', 'failed', 'cancelled') then
    raise exception 'finish status must be done, failed or cancelled' using errcode = '22023';
  end if;
  update public.bess_run_requests
  set status = p_status, run_id = coalesce(p_run_id, run_id), solver_status = p_solver_status,
      error_code = p_error_code, message = p_message, effective_config = coalesce(p_effective_config, effective_config),
      finished_at = now(), lease_expires_at = null, updated_at = now()
  where id = p_id and attempt_id = p_attempt_id and status = 'running';
  return found;
end $$;

revoke execute on function public.cancel_run_request(bigint) from public, anon, authenticated;
grant execute on function public.cancel_run_request(bigint) to service_role;
revoke execute on function public.claim_run_request(text, text, int) from public, anon, authenticated;
grant execute on function public.claim_run_request(text, text, int) to service_role;
revoke execute on function public.finish_run_request(bigint, uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.finish_run_request(bigint, uuid, text, text, text, text, text, jsonb) to service_role;
