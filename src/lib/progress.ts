// Completeness of each input step, shown in the sidebar.
// "done" = everything the model needs is filled, "todo" = something is missing,
// "off" = an optional section that is switched off.

import { activeGeneratorIds, type Form } from "@/lib/model";

export type StepStatus = { state: "done" | "todo" | "off"; missing: string[] };

const empty = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

function status(missing: string[]): StepStatus {
  return { state: missing.length ? "todo" : "done", missing };
}

function loadData(f: Form): StepStatus {
  const l = f.load;
  const missing: string[] = [];
  if (!f.optimization_mode) missing.push("Simulation method");
  if (!l.source || (l.source === "project" ? empty(l.project_path) : empty(l.upload_id))) missing.push("Load file");
  if (empty(l.delimiter)) missing.push("Column separator");
  if (!l.profile_mode) missing.push("Profile type");
  if (empty(l.timestamp_column)) missing.push("Time column");
  if (empty(l.load_column)) missing.push("Load column");
  if (empty(l.interval_minutes)) missing.push("Data interval");
  if (l.profile_mode === "daily_percentile" && empty(l.profile_percentile)) missing.push("Load percentile");
  return status(missing);
}

function generators(f: Form): StepStatus {
  const units = f.generators.filter((g) => g.active && g.id.trim());
  if (!units.length) return status(["At least one active unit"]);
  const missing: string[] = [];
  for (const g of units) {
    const gaps: string[] = [];
    if (!g.initial_status) gaps.push("initial status");
    if (empty(g.p_max_mw)) gaps.push("Pmax");
    if (empty(g.p_min_pct)) gaps.push("Pmin");
    if (!g.cost_type) gaps.push("cost type");
    const fromPoints = g.cost_type === "piecewise" || (g.cost_coefficient_source && g.cost_coefficient_source !== "manual");
    if (g.cost_type && fromPoints) {
      const points = f.cost_curves.filter(
        (p) => p.generator_id.trim() === g.id.trim() && !empty(p.loading_mw) && !empty(p.marginal_cost_usd_per_mwh),
      );
      if (points.length < 2) gaps.push("≥ 2 marginal cost points");
    } else if (g.cost_type === "quadratic") {
      if (empty(g.alpha_cost_per_mw2h) || empty(g.beta_cost_per_mwh) || empty(g.gamma_cost_per_h)) gaps.push("α, β, γ");
    }
    if (gaps.length) missing.push(`${g.id}: ${gaps.join(", ")}`);
  }
  return status(missing);
}

function solar(f: Form): StepStatus {
  const s = f.solar_pv;
  if (!s.enabled) return { state: "off", missing: [] };
  const missing: string[] = [];
  if (empty(s.id)) missing.push("PV unit name");
  if (empty(s.p_nom_mw)) missing.push("Installed capacity");
  if (empty(s.marginal_cost_usd_per_mwh)) missing.push("Marginal cost");
  if (empty(s.availability_column)) missing.push("Availability column");
  if (f.load.profile_mode === "daily_percentile" && empty(s.profile_percentile)) missing.push("PV percentile");
  return status(missing);
}

function bess(f: Form): StepStatus {
  const b = f.bess;
  const p = f.pair;
  const missing: string[] = [];
  if (b.enabled) {
    const fields: [unknown, string][] = [
      [b.id, "BESS name"],
      [b.p_nom_max_mw, "Maximum power"],
      [b.max_hours, "Duration"],
      [b.soc_min_pct, "Minimum SOC"],
      [b.initial_soc_pct, "Initial SOC"],
      [b.soc_max_pct, "Maximum SOC"],
      [b.charge_efficiency_pct, "Charge efficiency"],
      [b.discharge_efficiency_pct, "Discharge efficiency"],
      [b.overnight_cost_usd_per_kwh, "Overnight cost"],
      [b.fom_cost_usd_per_kw_year, "Fixed O&M"],
      [b.discount_rate_pct, "Discount rate"],
      [b.lifetime_years, "Economic lifetime"],
    ];
    for (const [v, label] of fields) if (empty(v)) missing.push(label);
  }
  if ((p.tml_enabled || p.ramp_enabled) && !activeGeneratorIds(f).includes(p.generator_id)) missing.push("Paired PLTU");
  if (p.tml_enabled && empty(p.tml_minimum_pct)) missing.push("Combined TML");
  if (p.ramp_enabled && empty(p.ramp_mw_per_min)) missing.push("Combined ramp");
  if (!b.enabled && !p.tml_enabled && !p.ramp_enabled) return { state: "off", missing: [] };
  return status(missing);
}

function sensitivity(f: Form): StepStatus {
  const s = f.sensitivity;
  if (!s.enabled) return { state: "off", missing: [] };
  const names = s.scenarios.map((n) => n.trim());
  const missing: string[] = [];
  if (!names.length) missing.push("At least one scenario");
  if (names.some((n) => !n)) missing.push("Scenario names");
  return status(missing);
}

function solver(f: Form): StepStatus {
  const s = f.solver;
  const missing: string[] = [];
  if (!s.solver) missing.push("Solver");
  if (empty(s.load_shedding_penalty_per_mwh)) missing.push("Unserved-load penalty");
  if (empty(s.time_limit_seconds)) missing.push("Time limit");
  if (empty(s.mip_gap)) missing.push("Relative MIP gap");
  if (f.optimization_mode === "rolling_horizon_fixed_bess") {
    if (empty(s.fixed_bess_power_mw)) missing.push("Fixed BESS power");
    if (empty(s.rolling_horizon_windows)) missing.push("Number of windows");
    if (empty(s.rolling_horizon_overlap_hours)) missing.push("Look-ahead overlap");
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
