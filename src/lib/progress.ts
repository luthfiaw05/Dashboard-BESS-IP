// Completeness of each input step, shown in the sidebar.
// "done" = the step passes the same checks the engine runs (backend/runner.py,
// model_helpers.py), "todo" = something is missing or would be rejected,
// "off" = an optional section that is switched off.

import { activeGeneratorIds, annualizationFactor, isDailyProfile, operationMode, pairTmlMw, type Form, type GeneratorRow, type Num } from "@/lib/model";

export type StepStatus = { state: "done" | "todo" | "off"; missing: string[] };

const empty = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");
const inRange = (v: Num | undefined, lo: number, hi: number) => typeof v === "number" && v >= lo && v <= hi;
const RESERVED_SCENARIO_NAMES = ["base", "parameter", "generator", "unit"];

function status(missing: string[]): StepStatus {
  return { state: missing.length ? "todo" : "done", missing };
}

function loadData(f: Form): StepStatus {
  const l = f.load;
  const missing: string[] = [];
  if (!f.optimization_mode) missing.push("Simulation method");
  if (!l.source || (l.source === "project" ? empty(l.project_path) : empty(l.upload_id))) missing.push("Load file");
  if (!l.profile_mode) missing.push("Profile type");
  if (empty(l.timestamp_column)) missing.push("Time column");
  if (empty(l.load_column)) missing.push("Load column");
  if (!empty(l.timestamp_column) && l.timestamp_column === l.load_column) missing.push("Time and load columns must differ");
  if (!(typeof l.interval_minutes === "number" && l.interval_minutes > 0)) missing.push("Data interval > 0");
  if (l.profile_mode === "daily_percentile" && !inRange(l.profile_percentile, 0, 100)) missing.push("Load percentile 0–100");
  if (
    l.profile_mode === "daily_binned_mode" &&
    !(typeof l.profile_bins === "number" && Number.isInteger(l.profile_bins) && l.profile_bins >= 1 && l.profile_bins <= 1000)
  )
    missing.push("Load bins: whole number 1–1000");
  if (l.profile_mode === "chronological" && l.duration_hours.trim() && !(Number(l.duration_hours) > 0))
    missing.push("Duration must be a positive number of hours");
  if (annualizationFactor(f) === null) missing.push("Valid annualization factor");
  return status(missing);
}

// Cost data the engine needs for each method (manual α β γ, fitted, piecewise).
function costGaps(f: Form, g: GeneratorRow): string[] {
  if (!g.cost_type) return ["cost method"];
  const points = f.cost_curves.filter(
    (p) => p.generator_id.trim() === g.id.trim() && !empty(p.loading_mw) && !empty(p.marginal_cost_usd_per_mwh),
  ).length;
  // One point is valid: the engine then uses it as a constant marginal cost.
  if (g.cost_type === "piecewise") return points < 1 ? ["marginal cost points"] : [];
  if (g.cost_coefficient_source === "fit_from_points") return points < 1 ? ["marginal cost points to fit"] : [];
  return empty(g.alpha_cost_per_mw2h) || empty(g.beta_cost_per_mwh) || empty(g.gamma_cost_per_h) ? ["α, β, γ"] : [];
}

function generators(f: Form): StepStatus {
  const missing: string[] = [];
  // An active unit without a name would be dropped silently; flag it instead.
  const unnamed = f.generators.filter((g) => g.active && !g.id.trim()).length;
  if (unnamed) missing.push(`${unnamed} active unit${unnamed > 1 ? "s" : ""} without a name`);
  const units = f.generators.filter((g) => g.active && g.id.trim());
  if (!units.length) return status([...missing, "At least one active unit"]);
  const ids = units.map((g) => g.id.trim());
  if (new Set(ids).size !== ids.length) missing.push("Unit names must be unique");
  for (const g of units) {
    const gaps: string[] = [];
    if (!g.initial_status) gaps.push("initial status");
    if (!(typeof g.p_max_mw === "number" && g.p_max_mw > 0)) gaps.push("Pmax > 0");
    if (!inRange(g.p_min_mw, 0, typeof g.p_max_mw === "number" ? g.p_max_mw : Infinity)) gaps.push("TML 0–DMN MW");
    for (const [v, label] of [
      [g.ramp_up_mw_per_min, "ramp up ≥ 0"],
      [g.ramp_down_mw_per_min, "ramp down ≥ 0"],
      [g.min_up_time_hours, "min UP ≥ 0"],
      [g.min_down_time_hours, "min DOWN ≥ 0"],
    ] as const)
      if (typeof v === "number" && v < 0) gaps.push(label);
    for (const [v, label] of [
      [g.capacity_factor_min_pct, "min CF 0–100 %"],
      [g.capacity_factor_max_pct, "max CF 0–100 %"],
    ] as const)
      if (!empty(v) && !inRange(v, 0, 100)) gaps.push(label);
    if (typeof g.capacity_factor_min_pct === "number" && typeof g.capacity_factor_max_pct === "number" && g.capacity_factor_min_pct > g.capacity_factor_max_pct)
      gaps.push("min CF ≤ max CF");
    gaps.push(...costGaps(f, g));
    if (gaps.length) missing.push(`${g.id}: ${gaps.join(", ")}`);
  }
  return status(missing);
}

function solar(f: Form): StepStatus {
  const s = f.solar_pv;
  if (!s.enabled) return { state: "off", missing: [] };
  const missing: string[] = [];
  if (empty(s.id)) missing.push("PV unit name");
  if (!(typeof s.p_nom_mw === "number" && s.p_nom_mw > 0)) missing.push("Installed capacity > 0");
  if (!(typeof s.marginal_cost_usd_per_mwh === "number" && s.marginal_cost_usd_per_mwh >= 0)) missing.push("Marginal cost ≥ 0");
  if (empty(s.availability_column)) missing.push("Availability column");
  if (!empty(s.availability_column) && (s.availability_column === f.load.timestamp_column || s.availability_column === f.load.load_column))
    missing.push("Availability column must differ from time/load columns");
  if (isDailyProfile(f.load.profile_mode) && !inRange(s.profile_percentile, 0, 100)) missing.push("PV percentile 0–100");
  return status(missing);
}

function bess(f: Form): StepStatus {
  const b = f.bess;
  const p = f.pair;
  const missing: string[] = [];
  if (b.enabled) {
    const fields: [unknown, string][] = [
      [b.id, "BESS name"],
      [b.overnight_cost_usd_per_kwh, "Overnight cost"],
      [b.fom_cost_usd_per_kw_year, "Fixed O&M"],
    ];
    for (const [v, label] of fields) if (empty(v)) missing.push(label);
    if (!(typeof b.p_nom_max_mw === "number" && b.p_nom_max_mw > 0)) missing.push("Maximum power > 0");
    if (!(typeof b.max_hours === "number" && b.max_hours > 0)) missing.push("Duration > 0");
    if (!inRange(b.soc_min_pct, 0, 100) || !inRange(b.initial_soc_pct, 0, 100) || !inRange(b.soc_max_pct, 0, 100))
      missing.push("SOC values 0–100 %");
    else if (!((b.soc_min_pct as number) <= (b.initial_soc_pct as number) && (b.initial_soc_pct as number) <= (b.soc_max_pct as number)))
      missing.push("Minimum SOC ≤ initial SOC ≤ maximum SOC");
    if (!(typeof b.charge_efficiency_pct === "number" && b.charge_efficiency_pct > 0 && b.charge_efficiency_pct <= 100))
      missing.push("Charge efficiency 0–100 %");
    if (!(typeof b.discharge_efficiency_pct === "number" && b.discharge_efficiency_pct > 0 && b.discharge_efficiency_pct <= 100))
      missing.push("Discharge efficiency 0–100 %");
    if (!(typeof b.discount_rate_pct === "number" && b.discount_rate_pct >= 0 && b.discount_rate_pct < 100)) missing.push("Discount rate 0–100 %");
    if (!(typeof b.lifetime_years === "number" && b.lifetime_years > 0)) missing.push("Economic lifetime > 0");
  }
  const dedicated = operationMode(f) === "dedicated";
  const tml = dedicated && p.tml_enabled;
  const ramp = dedicated && p.ramp_enabled;
  const active = activeGeneratorIds(f);
  // model.py: joint PLTU + BESS rules raise an error when BESS is not in the run.
  if (!b.enabled && (tml || ramp)) missing.push("Joint TML/ramp rules need BESS included in the run");
  // Dedicated BESS needs its charging-source PLTU even with the optional rules off.
  if (((b.enabled && dedicated) || tml || ramp) && !active.includes(p.generator_id)) missing.push("Paired thermal plant");
  if (tml) {
    const pMax = f.generators.find((g) => g.id.trim() === p.generator_id)?.p_max_mw;
    const mw = pairTmlMw(f);
    if (!(typeof mw === "number" && mw >= 0 && (typeof pMax !== "number" || mw <= pMax))) missing.push("Combined TML 0–Pmax MW");
  }
  if (ramp && !(typeof p.ramp_mw_per_min === "number" && p.ramp_mw_per_min >= 0)) missing.push("Combined ramp ≥ 0");
  // Exact CF targets: the engine needs an active unit, 0–100 %, and a full-horizon run.
  const cf = f.capacity_factor;
  const fixed = (cf?.fixed ?? []).filter((r) => r.enabled && active.includes(r.generator_id));
  const target = b.enabled && !!cf?.target_enabled;
  for (const r of fixed) if (!inRange(r.cf_pct, 0, 100)) missing.push(`${r.generator_id}: fixed CF 0–100 %`);
  if (target) {
    if (!active.includes(cf?.target_generator_id ?? "")) missing.push("Target CF unit");
    if (!inRange(cf?.target_pct, 0, 100)) missing.push("Target CF 0–100 %");
  }
  if ((fixed.length || target) && f.optimization_mode === "rolling_horizon_fixed_bess")
    missing.push("Exact CF targets need a full-horizon run");
  if (!b.enabled && !tml && !ramp && !fixed.length) return { state: "off", missing: [] };
  return status(missing);
}

function sensitivity(f: Form): StepStatus {
  const s = f.sensitivity;
  if (!s.enabled) return { state: "off", missing: [] };
  const names = s.scenarios.map((n) => n.trim());
  const missing: string[] = [];
  if (!names.length) missing.push("At least one scenario");
  if (names.some((n) => !n)) missing.push("Scenario names");
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) missing.push("Unique scenario names");
  if (names.some((n) => RESERVED_SCENARIO_NAMES.includes(n.toLowerCase()))) missing.push("Names Base, Parameter, Generator, Unit are reserved");
  if (names.some((n) => n.length > 40)) missing.push("Scenario names ≤ 40 characters");
  // A scenario with no override would just repeat the base case.
  const filled = names.map((_, i) =>
    Object.values(s.values).some((byScenario) => typeof byScenario?.[String(i)] === "number"),
  );
  if (filled.length && !filled.some(Boolean)) missing.push("At least one override value in the scenario matrix");
  else filled.forEach((has, i) => !has && missing.push(`${names[i] || `Scenario ${i + 1}`}: no override values`));
  return status(missing);
}

function solver(f: Form): StepStatus {
  const s = f.solver;
  const missing: string[] = [];
  if (!s.solver) missing.push("Solver");
  if (!(typeof s.load_shedding_penalty_per_mwh === "number" && s.load_shedding_penalty_per_mwh >= 0)) missing.push("Unserved-load penalty ≥ 0");
  if (!(typeof s.time_limit_seconds === "number" && s.time_limit_seconds >= 0)) missing.push("Time limit ≥ 0");
  if (!inRange(s.mip_gap, 0, 1)) missing.push("Relative MIP gap 0–100 %");
  // Solver/mode combinations the engine rejects. Quadratic costs are linearized into a
  // MILP, so every solver handles them; only the no-BESS warm start needs Gurobi.
  if (f.optimization_mode === "full_horizon_no_bess_mip_start") {
    if (s.solver && s.solver !== "gurobi") missing.push("Warm start mode needs Gurobi");
    if (!f.bess.enabled) missing.push("Warm start mode needs BESS enabled");
  }
  if (f.optimization_mode === "rolling_horizon_fixed_bess" && f.bess.enabled) {
    const max = f.bess.p_nom_max_mw;
    if (!(typeof s.fixed_bess_power_mw === "number" && s.fixed_bess_power_mw >= 0)) missing.push("Fixed BESS power");
    else if (typeof max === "number" && s.fixed_bess_power_mw > max) missing.push("Fixed BESS power ≤ BESS maximum power");
    if (!inRange(s.rolling_horizon_windows, 2, 100)) missing.push("Number of windows 2–100");
    if (!(typeof s.rolling_horizon_overlap_hours === "number" && s.rolling_horizon_overlap_hours >= 0)) missing.push("Look-ahead overlap ≥ 0");
  }
  return status(missing);
}

const CHECKS: Record<string, (f: Form) => StepStatus> = {
  "/data": loadData,
  "/pembangkit": generators,
  "/solar": solar,
  "/bess": bess,
  "/sensitivitas": sensitivity,
  "/solver": solver,
};

export function stepStatus(form: Form, href: string): StepStatus | null {
  return CHECKS[href]?.(form) ?? null;
}

// Everything still missing across all steps, e.g. to report a partial restore/import.
export function missingInputs(form: Form): string[] {
  return Object.values(CHECKS).flatMap((check) => {
    const s = check(form);
    return s.state === "todo" ? s.missing : [];
  });
}
