// Client for the FastAPI bridge (04_Dashboard/backend), proxied at /api by next.config.ts.

export class ApiError extends Error {
  constructor(
    message: string,
    readonly offline = false,
  ) {
    super(message);
  }
}

export const OFFLINE_MESSAGE =
  "The model computer isn't reachable from this site, so files, templates and cost fits can't be loaded here. Use the dashboard on the model computer, or connect its backend.";
const TIMEOUT_MESSAGE = "The model computer didn't answer in time. Try again.";

// Message for a failed request, including "not reachable": user actions must never fail silently.
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// The backend can be briefly away (starting up, restarting, busy): keep retrying this long
// before telling the user it isn't reachable.
const OFFLINE_RETRY_MS = 30_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T>(path: string, init?: RequestInit, timeoutMs = 30_000): Promise<T> {
  const giveUpAt = Date.now() + OFFLINE_RETRY_MS;
  let res: Response;
  for (;;) {
    try {
      res = await fetch(path, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      // A timeout means the backend is there but slow; anything else means it can't be reached.
      if (e instanceof DOMException && e.name === "TimeoutError") throw new ApiError(TIMEOUT_MESSAGE);
      if (Date.now() < giveUpAt) { await sleep(1500); continue; }
      throw new ApiError(OFFLINE_MESSAGE, true);
    }
    // The Next.js proxy answers with a plain-text 5xx when the backend isn't listening.
    if (res.status >= 500 && !res.headers.get("content-type")?.includes("json")) {
      if (Date.now() < giveUpAt) { await sleep(1500); continue; }
      throw new ApiError(OFFLINE_MESSAGE, true);
    }
    break;
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {}
    throw new ApiError(detail);
  }
  return res.json() as Promise<T>;
}

const post = <T>(path: string, body: unknown) =>
  call<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

type Row = Record<string, unknown>;

export type Templates = {
  default_form?: import("./model").Form;
  settings: { path: string; values: { files: Row; load: Row; model: Row } };
  generators: { path: string; rows: Row[] }[];
  bess: { path: string; row: Row }[];
  curves: { path: string; rows: Row[] };
  load_files: string[];
};

export type LoadSpec = {
  source: string;
  project_path?: string;
  upload_id?: string;
  upload_name?: string;
  upload_sha256?: string;
  delimiter: string;
};

// Whole load column for the preview chart; long files come as per-bucket min/max.
export type LoadSeries = {
  start: string;
  rows: number;
  skipped: number;
  hours: number[];
  values?: number[];
  min?: number[];
  max?: number[];
};

export type RunState = {
  run_id: string;
  status: "running" | "done" | "failed";
  phase: string;
  messages: string[];
  error: string | null;
  // Set by the backend after a finished run is copied to Supabase.
  cloud_status?: "saved" | "failed" | "skipped" | null;
  cloud_error?: string | null;
  elapsed_seconds: number | null;
  solver_log: string;
};

export type RunListItem = {
  run_id: string;
  status: string;
  created_at: string | null;
  load_source: string | null;
  optimization_mode: string | null;
  solver_status: string | null;
  termination_condition: string | null;
};

export type ResultSet = {
  summary: Record<string, unknown>;
  table: { Category: string; Item: string; Value: string; Unit: string }[];
  dispatch: { timestamp: string[]; columns: Record<string, (number | null)[]> };
  run_parameters: Record<string, unknown>;
};

export type RunResults = {
  input?: { dashboard_form?: unknown } | null;
  model_version?: string;
  technical_comparison?: Record<string, unknown>[];
  cost_comparison?: Record<string, unknown>[];
  run_id: string;
  base: ResultSet;
  sensitivity: { meta: Record<string, unknown>; results: ResultSet | null }[];
};

export const api = {
  defaults: () => call<import("./model").Form>("/api/config/default"),
  health: () => call<{ gurobi: { available: boolean; detail: string } }>("/api/health"),
  templates: () => call<Templates>("/api/templates"),
  upload: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return call<{ upload_id: string; upload_name: string; upload_sha256: string }>("/api/uploads", { method: "POST", body }, 120_000);
  },
  inspect: (spec: LoadSpec) =>
    post<{
      columns: string[];
      row_count: number;
      preview: unknown[][];
      delimiter?: string;
      delimiter_detected?: boolean;
      date_columns?: number[];
      numeric_columns?: number[];
      interval_minutes?: number | null;
    }>(
      "/api/load/inspect",
      spec,
    ),
  series: (
    spec: LoadSpec & {
      timestamp_column: number;
      value_column: number;
      start?: string | null;
      duration_hours?: number | null;
      max_points?: number;
    },
  ) =>
    post<LoadSeries>("/api/load/series", spec),
  profile: (
    spec: LoadSpec & {
      timestamp_column: number;
      value_column: number;
      interval_minutes: number;
      percentile?: number | null;
      method?: "daily_percentile" | "daily_binned_mode";
      bins?: number | null;
      label?: string;
      minimum?: number | null;
      maximum?: number | null;
    },
  ) => post<{ time: string[]; values: number[] }>("/api/load/profile", spec),
  fit: (points: { loading_mw: number; marginal_cost_usd_per_mwh: number }[]) =>
    post<{ alpha: number; beta: number; gamma: number }>("/api/costs/fit", { points }),
  startRun: (payload: unknown) => post<RunState>("/api/runs", payload),
  runs: () => call<RunListItem[]>("/api/runs"),
  run: (id: string) => call<RunState>(`/api/runs/${encodeURIComponent(id)}`),
  results: (id: string) => call<RunResults>(`/api/runs/${encodeURIComponent(id)}/results`, undefined, 120_000),
  // share_03 simulation_settings.json / run_parameters.json → dashboard form (converted by the backend).
  importShare03: (text: string) =>
    call<{ form: unknown; notices: string[] }>("/api/settings/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: text,
    }),
  saveToCloud: (id: string) => post<{ run_id: string; saved: boolean }>(`/api/runs/${encodeURIComponent(id)}/cloud`, {}),
};
