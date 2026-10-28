-- Queue v5: live progress of a running request. Run once in the Supabase SQL Editor AFTER
-- queue_v4_cancel.sql; safe to re-run.
--
-- progress (jsonb), written by the worker every few seconds while it runs the request:
--   {"step": "solve", "phase": "Optimizing with GUROBI", "elapsed_s": 470,
--    "solver": {"incumbent": 1.1634e9, "bound": 1.1598e9, "gap_pct": 0.31, "nodes": 46471, "time_s": 470},
--    "mip_gap_target_pct": 0.05, "time_limit_s": 0}
-- Browsers read it (anon has select on the table); only the worker (secret key) writes it.

alter table public.bess_run_requests add column if not exists progress jsonb;
