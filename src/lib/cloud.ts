"use client";

// Finished runs are copied to Supabase (table bess_runs) so they can be reopened
// without the backend or another solve.

import { useEffect, useState } from "react";
import { ApiError, api, type RunListItem, type RunResults } from "@/lib/api";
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
    if (error) throw fail("daftar run", error.message);
    return (data ?? []) as CloudRun[];
  },

  async results(runId: string): Promise<RunResults | null> {
    const { data, error } = await supabase().from(TABLE).select("results").eq("run_id", runId).maybeSingle();
    if (error) throw fail("hasil run", error.message);
    return (data?.results as RunResults | undefined) ?? null;
  },

  // Saved runs are immutable: a run_id that already exists is left as it is.
  async save(meta: RunListItem, results: RunResults): Promise<void> {
    const params = results.base.run_parameters as { solver?: string };
    const { error } = await supabase()
      .from(TABLE)
      .upsert(
        {
          run_id: meta.run_id,
          run_created_at: meta.created_at,
          optimization_mode: meta.optimization_mode,
          solver: params.solver ?? null,
          termination_condition: meta.termination_condition,
          load_source: meta.load_source,
          summary: results.base.summary,
          results,
        },
        { onConflict: "run_id", ignoreDuplicates: true },
      );
    if (error) throw fail("simpan run", error.message);
  },
};

// Copy one finished local run (from the backend's runs/ folder) to Supabase.
export async function saveRunToCloud(runId: string) {
  const [results, runs] = await Promise.all([api.results(runId), api.runs()]);
  const meta = runs.find((r) => r.run_id === runId);
  if (!meta) throw new Error(`Run ${runId} tidak ditemukan di backend.`);
  await cloud.save(meta, results);
}

// Results from the local backend, or from Supabase when the run is not available locally.
export async function loadResults(runId: string): Promise<{ data: RunResults; source: "lokal" | "cloud" }> {
  try {
    return { data: await api.results(runId), source: "lokal" };
  } catch (e) {
    if (!cloud.configured) throw e;
    const data = await cloud.results(runId);
    if (data) return { data, source: "cloud" };
    throw e instanceof ApiError ? e : new Error(String(e));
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
