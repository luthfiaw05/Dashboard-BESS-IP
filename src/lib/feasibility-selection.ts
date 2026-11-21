import type { ResultSet, RunResults } from "@/lib/api";

// Technical screening of a run's cases (Base + sensitivity scenarios), and the hand-off of
// the technically feasible ones to the financial feasibility page.

// Unserved load below this is solver noise, not a shortfall.
const UNSERVED_TOLERANCE_MWH = 1e-3;

export type CaseCheck = {
  name: string;
  feasible: boolean;
  /** Why the case is not feasible or cannot be sent on; null when it can. */
  reason: string | null;
  summary: Record<string, unknown>;
  powerMw: number | null;
  energyMwh: number | null;
  /** CF per generator id (fraction), from generator_<id>_capacity_factor. */
  unitCf: Record<string, number>;
  /** BESS charging energy per year (MWh/yr): dispatch charge × step × annualization. */
  chargeMwhPerYear: number | null;
};

// The run summary stores numbers as text ("5636.86"); accept both.
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

function chargePerYear(result: ResultSet | null, s: Record<string, unknown>): number | null {
  const charge = result?.dispatch?.columns?.bess_charge_mw;
  const ts = result?.dispatch?.timestamp;
  const annual = num(s.annualization_factor);
  if (!charge?.length || !ts || ts.length < 2 || annual === null) return null;
  const stepH = (Date.parse(ts[1].replace(" ", "T")) - Date.parse(ts[0].replace(" ", "T"))) / 3.6e6;
  if (!(stepH > 0)) return null;
  return charge.reduce<number>((sum, v) => sum + (typeof v === "number" && v > 0 ? v : 0), 0) * stepH * annual;
}

function check(name: string, result: ResultSet | null, failure: string | null): CaseCheck {
  const summary = result?.summary ?? null;
  const s = summary ?? {};
  const unitCf: Record<string, number> = {};
  for (const [k, v] of Object.entries(s)) {
    const m = /^generator_(.+)_capacity_factor$/.exec(k);
    const x = num(v);
    if (m && x !== null) unitCf[m[1]] = x;
  }
  const powerMw = num(s.bess_power_capacity_opt_mw);
  const energyMwh = num(s.bess_energy_capacity_opt_mwh);
  const termination = String(s.termination_condition ?? "").toLowerCase();
  const unserved = num(s.load_shedding_energy_mwh);
  let reason: string | null = null;
  let feasible = true;
  if (!summary) {
    feasible = false;
    reason = failure ? `No solution: ${failure}` : "No solution";
  } else if (termination.includes("infeasible") || termination.includes("unbounded")) {
    feasible = false;
    reason = `Solver: ${termination}`;
  } else if (unserved !== null && unserved > UNSERVED_TOLERANCE_MWH) {
    feasible = false;
    reason = `Unserved load ${unserved.toLocaleString("en-US", { maximumFractionDigits: 2 })} MWh`;
  }
  // Feasible, but nothing to evaluate financially without a BESS.
  const sendable = feasible && energyMwh !== null && energyMwh > 0;
  if (feasible && !sendable) reason = "No BESS built (0 MWh)";
  return { name, feasible, reason, summary: s, powerMw, energyMwh, unitCf, chargeMwhPerYear: chargePerYear(result, s) };
}

export function screenRun(data: RunResults): CaseCheck[] {
  return [
    check("Base", data.base ?? null, null),
    ...data.sensitivity.map((s) =>
      check(String(s.meta.name), s.results ?? null, s.results ? null : String(s.meta.error ?? s.meta.termination ?? "failed")),
    ),
  ];
}

export const canSend = (c: CaseCheck) => c.feasible && c.energyMwh !== null && c.energyMwh > 0;

export type FeasibilitySelection = {
  runId: string;
  createdAt: string;
  /** Round-trip efficiency of the run's BESS, %, when the run's inputs are known. */
  rtePct: number | null;
  cases: { name: string; powerMw: number | null; energyMwh: number; unitCf?: Record<string, number>; chargeMwhPerYear?: number | null }[];
};

const KEY = "bess-feasibility-selection-v1";

export function saveSelection(sel: FeasibilitySelection) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sel));
  } catch {}
}

export function readSelection(): FeasibilitySelection | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as FeasibilitySelection) : null;
  } catch {
    return null;
  }
}

export function clearSelection() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** RTE of the run's BESS from the inputs stored with the run (charge × discharge efficiency). */
export function runRtePct(data: RunResults): number | null {
  const form = data.input?.dashboard_form as { bess?: { charge_efficiency_pct?: unknown; discharge_efficiency_pct?: unknown } } | undefined;
  const c = num(form?.bess?.charge_efficiency_pct);
  const d = num(form?.bess?.discharge_efficiency_pct);
  return c !== null && d !== null ? (c * d) / 100 : null;
}
