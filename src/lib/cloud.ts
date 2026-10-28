"use client";

// The backend copies every finished run to Supabase (table bess_runs) and removes
// its local files; the dashboard reads saved runs from here.

import { useEffect, useState } from "react";
import { ApiError, api, type RunResults } from "@/lib/api";
import { supabase, supabaseConfigured } from "@/lib/supabase/client";

const TABLE = "bess_runs";
const LIST_COLUMNS = "run_id, saved_at, run_created_at, optimization_mode, solver, termination_condition, load_source, summary";

export type CloudRun = {
  run_id: string;
  saved_at: string;
  run_created_at: string | null;
  optimization_mode: string | null;
  solver: string | null;
  termination_condition: string | null;
  load_source: string | null;
  summary: Record<string, unknown>;
};

const fail = (what: string, message: string) => new Error(`Supabase (${what}): ${message}`);

export const cloud = {
  configured: supabaseConfigured,

  async list(): Promise<CloudRun[]> {
    // Production runs only; test runs (QA, smoke tests) stay in the database as evidence.
    const { data, error } = await supabase()
      .from(TABLE)
      .select(LIST_COLUMNS)
      .eq("run_type", "production")
      .order("saved_at", { ascending: false })
      .limit(200);
    if (error) throw fail("run list", error.message);
    return (data ?? []) as CloudRun[];
  },

  async results(runId: string): Promise<RunResults | null> {
    const { data, error } = await supabase().from(TABLE).select("results").eq("run_id", runId).maybeSingle();
    if (error) throw fail("run results", error.message);
    return (data?.results as RunResults | undefined) ?? null;
  },

  // Only the run's input (not the full results) for restoring the form.
  async input(runId: string): Promise<RunResults["input"]> {
    const { data, error } = await supabase().from(TABLE).select("input:results->input").eq("run_id", runId).maybeSingle();
    if (error) throw fail("run input", error.message);
    return (data as { input: RunResults["input"] } | null)?.input ?? null;
  },

  // Every run goes through the queue. The dashboard server submits it (src/app/queue/route.ts);
  // the database picks the worker from the solver. The same key on a retry returns the same request.
  async enqueue(payload: unknown, idempotencyKey: string): Promise<RunRequest> {
    const res = await fetch("/queue", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ payload, idempotency_key: idempotencyKey }),
    }).catch(() => null);
    if (!res) throw new Error("The dashboard server cannot be reached. Check the connection and try again.");
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new QueueError(data?.detail ?? "The run could not be queued.", data?.code ?? "QUEUE_ERROR");
    return data as RunRequest;
  },

  async cancel(id: number): Promise<RunRequest> {
    const res = await fetch(`/queue?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (!res) throw new Error("The dashboard server cannot be reached. Check the connection and try again.");
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.detail ?? "The run could not be stopped.");
    return data as RunRequest;
  },

  async request(id: number): Promise<RunRequest | null> {
    const { data, error } = await supabase().from(QUEUE).select(REQUEST_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw fail("run request", error.message);
    return (data as RunRequest | null) ?? null;
  },

  async workers(): Promise<Worker[]> {
    const { data, error } = await supabase().from("bess_workers").select("worker_id, execution_target, solvers, version, heartbeat_at, current_request_id");
    if (error) throw fail("workers", error.message);
    return (data ?? []) as Worker[];
  },
};

export class QueueError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

const QUEUE = "bess_run_requests";
const REQUEST_COLUMNS =
  "id, created_at, status, run_id, message, claimed_by, updated_at, solver, execution_target, attempt, max_attempts, heartbeat_at, started_at, finished_at, solver_status, error_code, cancel_requested_at, progress";

export type ExecutionTarget = "local" | "cloud";

export type RunRequest = {
  id: number;
  created_at: string;
  // Job status. The solver's own outcome (optimal, infeasible, time limit…) is solver_status.
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  // Set when someone pressed Stop; the worker stops the run within seconds.
  cancel_requested_at: string | null;
  // Live progress written by the worker every few seconds (supabase/queue_v5_progress.sql).
  progress: RunProgress | null;
  run_id: string | null;
  message: string | null;
  claimed_by: string | null;
  updated_at: string;
  solver: string | null;
  execution_target: ExecutionTarget | null;
  attempt: number;
  max_attempts: number;
  heartbeat_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  solver_status: string | null;
  error_code: string | null;
};

export type RunProgress = {
  step: "prepare" | "build" | "solve" | "results" | "sensitivity" | "save" | "done" | "stopped";
  phase: string;
  elapsed_s: number;
  // Latest branch-and-bound line of the solver log; null before the search starts.
  solver: { incumbent: number | null; bound: number | null; gap_pct: number | null; nodes: number | null; time_s: number | null } | null;
  mip_gap_target_pct: number;
  time_limit_s: number;
};

export type SolverReadiness = { ready: boolean; code: string; detail: string; version: string | null };

export type Worker = {
  worker_id: string;
  execution_target: ExecutionTarget;
  solvers: Record<string, SolverReadiness>;
  version: string | null;
  heartbeat_at: string;
  current_request_id: number | null;
};

// Same rule as bess_worker_online() in queue_v2.sql.
export const workerOnline = (w: Worker) => Date.now() - new Date(w.heartbeat_at).getTime() < 2 * 60_000;

// Same routing as submit_run_request() in queue_v3_local_gurobi.sql (the database decides; this is
// for display): Gurobi goes to a licensed cloud worker, else to a licensed model computer.
export function targetOf(solver: string, workers: Worker[] | null): ExecutionTarget {
  if (solver !== "gurobi") return "local";
  const licensed = (target: ExecutionTarget) =>
    (workers ?? []).some((w) => w.execution_target === target && workerOnline(w) && w.solvers.gurobi?.ready);
  return licensed("cloud") || !licensed("local") ? "cloud" : "local";
}

export const TARGET_NAMES: Record<ExecutionTarget, string> = { local: "model computer", cloud: "cloud worker" };

// Worker list, refreshed every 30 s.
export function useWorkers() {
  const [state, setState] = useState<{ workers: Worker[] | null; error: string | null }>({ workers: null, error: null });
  useEffect(() => {
    if (!cloud.configured) return;
    let cancelled = false;
    const load = () =>
      cloud
        .workers()
        .then((workers) => !cancelled && setState({ workers, error: null }))
        .catch((e) => !cancelled && setState({ workers: null, error: String(e?.message ?? e) }));
    load();
    const timer = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  return state;
}

// Retry for a finished run whose automatic save failed; the backend saves it and removes the local copy.
export async function saveRunToCloud(runId: string) {
  await api.saveToCloud(runId);
}

// Results from the local backend, or from Supabase when the run is not available locally.
export async function loadResults(runId: string): Promise<{ data: RunResults; source: "local" | "cloud" }> {
  try {
    return { data: await api.results(runId), source: "local" };
  } catch (e) {
    if (!cloud.configured) throw e;
    const data = await cloud.results(runId);
    if (data) return { data, source: "cloud" };
    throw e instanceof ApiError ? e : new Error(String(e));
  }
}

// The form a run was started with, from Supabase or else the local backend.
export async function loadRunForm(runId: string): Promise<unknown | null> {
  if (cloud.configured) {
    try {
      const input = await cloud.input(runId);
      if (input?.dashboard_form) return input.dashboard_form;
    } catch {}
  }
  try {
    return (await api.results(runId)).input?.dashboard_form ?? null;
  } catch {
    return null;
  }
}

export type RunEntry = {
  run_id: string;
  created_at: string | null;
  optimization_mode: string | null;
  load_source: string | null;
  solver: string | null;
  termination_condition: string | null;
  status: string;
  local: boolean;
  cloud: boolean;
};

// Runs from the backend and from Supabase, merged by run_id, newest first.
export function useRunList(refreshKey: unknown) {
  const [state, setState] = useState<{
    entries: RunEntry[] | null;
    localError: string | null;
    cloudError: string | null;
  }>({ entries: null, localError: null, cloudError: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([api.runs(), cloud.configured ? cloud.list() : Promise.resolve([] as CloudRun[])]).then(
      ([local, remote]) => {
        if (cancelled) return;
        const byId = new Map<string, RunEntry>();
        if (local.status === "fulfilled") {
          for (const r of local.value)
            byId.set(r.run_id, {
              run_id: r.run_id,
              created_at: r.created_at,
              optimization_mode: r.optimization_mode,
              load_source: r.load_source,
              solver: null,
              termination_condition: r.termination_condition ?? r.solver_status,
              status: r.status,
              local: true,
              cloud: false,
            });
        }
        if (remote.status === "fulfilled") {
          for (const r of remote.value) {
            const known = byId.get(r.run_id);
            if (known) {
              known.cloud = true;
              known.solver = r.solver;
            } else
              byId.set(r.run_id, {
                run_id: r.run_id,
                created_at: r.run_created_at,
                optimization_mode: r.optimization_mode,
                load_source: r.load_source,
                solver: r.solver,
                termination_condition: r.termination_condition,
                status: "done",
                local: false,
                cloud: true,
              });
          }
        }
        // run_id starts with the run's start time (run_YYYYMMDD_HHMMSS), so it orders every run, failed ones included.
        const entries = [...byId.values()].sort((a, b) => b.run_id.localeCompare(a.run_id));
        const reason = (r: PromiseSettledResult<unknown>) =>
          // The local list is optional away from the model computer; the cloud list is what matters there.
          r.status === "rejected" ? (r.reason instanceof ApiError && r.reason.offline ? null : String(r.reason?.message ?? r.reason)) : null;
        setState({ entries, localError: reason(local), cloudError: reason(remote) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [refreshKey, tick]);

  return { ...state, refresh: () => setTick((t) => t + 1) };
}
