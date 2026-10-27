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
    const { data, error } = await supabase().from(TABLE).select(LIST_COLUMNS).order("saved_at", { ascending: false }).limit(200);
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

  // Run queue: the model computer claims queued requests (backend/queue_worker.py).
  async enqueue(payload: unknown): Promise<RunRequest> {
    const { data, error } = await supabase().from(QUEUE).insert({ payload }).select(REQUEST_COLUMNS).single();
    if (error) throw fail("queue run", error.message);
    return data as RunRequest;
  },

  async request(id: number): Promise<RunRequest | null> {
    const { data, error } = await supabase().from(QUEUE).select(REQUEST_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw fail("run request", error.message);
    return (data as RunRequest | null) ?? null;
  },
};

const QUEUE = "bess_run_requests";
const REQUEST_COLUMNS = "id, created_at, status, run_id, message, claimed_by, updated_at";

export type RunRequest = {
  id: number;
  created_at: string;
  status: "queued" | "running" | "done" | "failed";
  run_id: string | null;
  message: string | null;
  claimed_by: string | null;
  updated_at: string;
};

// The model backend is reachable only from the computer that runs it; elsewhere
// (e.g. Vercel) runs go through the Supabase queue.
export const hasLocalBackend = () =>
  typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname);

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
              termination_condition: r.termination_condition ?? r.solver_status,
              status: r.status,
              local: true,
              cloud: false,
            });
        }
        if (remote.status === "fulfilled") {
          for (const r of remote.value) {
            const known = byId.get(r.run_id);
            if (known) known.cloud = true;
            else
              byId.set(r.run_id, {
                run_id: r.run_id,
                created_at: r.run_created_at,
                optimization_mode: r.optimization_mode,
                load_source: r.load_source,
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
