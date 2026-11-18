"use client";

// Local-only (user decision 2026-11-18): everything runs on this computer, no Supabase.
// Runs start directly in the local backend (backend/local_runs.py, /api/local/*) and stay
// in its work folder (%LOCALAPPDATA%\BESS-IP\runs). Same exports as before, so pages are unchanged.

import { useEffect, useState } from "react";
import { api, type RunResults } from "@/lib/api";

export class QueueError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

export type ExecutionTarget = "local" | "cloud";

export type RunRequest = {
  id: number;
  created_at: string;
  // Job status. The solver's own outcome (optimal, infeasible, time limit…) is solver_status.
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  cancel_requested_at: string | null;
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

async function local<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init).catch(() => null);
  if (!res) throw new Error("The local backend is not responding. Start it with backend/start.ps1.");
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new QueueError(data?.detail ?? "The request failed.", res.status === 409 ? "WORKER_BUSY" : "ENGINE_ERROR");
  return data as T;
}

export const cloud = {
  // No cloud storage: runs stay on this computer.
  configured: false,

  enqueue: (payload: unknown, _idempotencyKey: string) =>
    local<RunRequest>("/api/local/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ payload }),
    }),

  cancel: (id: number) => local<RunRequest>(`/api/local/requests/${id}/cancel`, { method: "POST" }),

  request: (id: number) => local<RunRequest | null>(`/api/local/requests/${id}`),

  // The local backend is the only worker.
  async workers(): Promise<Worker[]> {
    const info = await local<{ version: string; solvers: Record<string, SolverReadiness> }>("/api/local/info");
    return [
      {
        worker_id: "this computer",
        execution_target: "local",
        solvers: info.solvers,
        version: info.version,
        heartbeat_at: new Date().toISOString(),
        current_request_id: null,
      },
    ];
  },
};

export const workerOnline = (_w: Worker) => true;

// Every solver (HiGHS, SCIP, Gurobi) runs on this computer.
export function targetOf(_solver: string, _workers: Worker[] | null): ExecutionTarget {
  return "local";
}

export const TARGET_NAMES: Record<ExecutionTarget, string> = { local: "this computer", cloud: "cloud worker" };

// Solver readiness of this computer, refreshed every 60 s.
export function useWorkers() {
  const [state, setState] = useState<{ workers: Worker[] | null; error: string | null }>({ workers: null, error: null });
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      cloud
        .workers()
        .then((workers) => !cancelled && setState({ workers, error: null }))
        .catch((e) => !cancelled && setState({ workers: null, error: String(e?.message ?? e) }));
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  return state;
}

export async function saveRunToCloud(_runId: string) {
  throw new Error("Runs are kept on this computer.");
}

export async function loadResults(runId: string): Promise<{ data: RunResults; source: "local" | "cloud" }> {
  return { data: await api.results(runId), source: "local" };
}

export async function loadRunForm(runId: string): Promise<unknown | null> {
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

// Runs in the local work folder, newest first.
export function useRunList(refreshKey: unknown) {
  const [state, setState] = useState<{ entries: RunEntry[] | null; localError: string | null; cloudError: string | null }>({
    entries: null,
    localError: null,
    cloudError: null,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api
      .runs()
      .then((runs) => {
        if (cancelled) return;
        const entries = runs
          .map<RunEntry>((r) => ({
            run_id: r.run_id,
            created_at: r.created_at,
            optimization_mode: r.optimization_mode,
            load_source: r.load_source,
            solver: null,
            termination_condition: r.termination_condition ?? r.solver_status,
            status: r.status,
            local: true,
            cloud: false,
          }))
          // run_id starts with the run's start time (run_YYYYMMDD_HHMMSS).
          .sort((a, b) => b.run_id.localeCompare(a.run_id));
        setState({ entries, localError: null, cloudError: null });
      })
      .catch((e) => !cancelled && setState({ entries: [], localError: String(e?.message ?? e), cloudError: null }));
    return () => {
      cancelled = true;
    };
  }, [refreshKey, tick]);

  return { ...state, refresh: () => setTick((t) => t + 1) };
}
