/*
 * Dashboard form state mirroring the PyPSA model's inputs one-to-one
 * (see 04_Dashboard/docs/model_inputs.md). Field names are the model's own
 * parameter names. Every value starts empty: it is entered by the user or
 * loaded from one of the model's original data files.
 */

export type Num = number | null;

export const OPTIMIZATION_MODES = [
  { value: "full_horizon_bess_sizing", label: "Full horizon · optimize BESS size" },
  { value: "rolling_horizon_fixed_bess", label: "Rolling horizon · fixed BESS size" },
  { value: "full_horizon_no_bess_mip_start", label: "Full horizon · no-BESS warm start first" },
] as const;
export type OptimizationMode = (typeof OPTIMIZATION_MODES)[number]["value"];

export type GeneratorRow = {
  cost_coefficient_source?: "manual" | "fit_from_points" | "input_points";
  id: string;
  active: boolean;
  initial_status: "" | "Optimize" | "On" | "Off";
  // TML (technical minimum load) in MW while ON, as the model enters it.
  p_min_mw: Num;
  // Older forms entered Pmin as % of Pmax; kept only to migrate them.
  p_min_pct?: Num;
  p_max_mw: Num;
  ramp_up_mw_per_min: Num;
  ramp_down_mw_per_min: Num;
  min_up_time_hours: Num;
  min_down_time_hours: Num;
  cost_type: "" | "quadratic" | "piecewise";
  capacity_factor_min_pct: Num;
  capacity_factor_max_pct: Num;
  alpha_cost_per_mw2h: Num;
  beta_cost_per_mwh: Num;
  gamma_cost_per_h: Num;
};

export type CurvePoint = { generator_id: string; loading_mw: Num; marginal_cost_usd_per_mwh: Num };

export type BessOperationMode = "dedicated" | "standalone";
export type FixedCfRow = { generator_id: string; enabled: boolean; cf_pct: Num };
export const EMPTY_CAPACITY_FACTOR: NonNullable<Form["capacity_factor"]> = {
  fixed: [],
  target_enabled: false,
  target_generator_id: "",
  target_pct: null,
};

export type Form = {
  schema_version?: number;
  model_version?: string;
  annualization_factor?: number | null;
  optimization_mode: "" | OptimizationMode;
  load: {
    source: "" | "project" | "upload";
    project_path: string;
    // Cloud dataset id (UUID) + SHA-256 of its bytes; older forms hold a local "<hex>.csv" id.
    upload_id: string;
    upload_name: string;
    upload_sha256?: string;
    delimiter: string;
    timestamp_column: Num;
    load_column: Num;
    interval_minutes: Num;
    profile_mode: "" | "chronological" | "daily_percentile" | "daily_binned_mode";
    profile_percentile: Num;
    /** Binned daily mode: equal-width load bins per clock time (1–1000). */
    profile_bins?: Num;
    start: string;
    duration_hours: string;
  };
  generators: GeneratorRow[];
  cost_curves: CurvePoint[];
  solar_pv: {
    enabled: boolean;
    allow_curtailment: boolean;
    id: string;
    p_nom_mw: Num;
    marginal_cost_usd_per_mwh: Num;
    availability_column: Num;
    profile_percentile: Num;
  };
  bess: {
    enabled: boolean;
    id: string;
    p_nom_max_mw: Num;
    max_hours: Num;
    soc_min_pct: Num;
    initial_soc_pct: Num;
    soc_max_pct: Num;
    cyclic_state_of_charge: boolean;
    charge_efficiency_pct: Num;
    discharge_efficiency_pct: Num;
    overnight_cost_usd_per_kwh: Num;
    fom_cost_usd_per_kw_year: Num;
    discount_rate_pct: Num;
    lifetime_years: Num;
  };
  pair: {
    // Dedicated: BESS charges only from the paired PLTU and the pair's net export ≤ that PLTU's Pmax.
    // Standalone: charges from any generator; no PLTU-specific TML/ramp rules.
    operation_mode?: BessOperationMode;
    generator_id: string;
    tml_enabled: boolean;
    tml_minimum_mw?: Num;
    // Older forms stored the combined TML as % of the PLTU's Pmax.
    tml_minimum_pct: Num;
    ramp_enabled: boolean;
    ramp_mw_per_min: Num;
  };
  // Exact capacity factors (model 3.2 / target CF). Full-horizon runs only.
  capacity_factor?: {
    fixed: FixedCfRow[];
    target_enabled: boolean;
    target_generator_id: string;
    target_pct: Num;
  };
  sensitivity: {
    enabled: boolean;
    scenarios: string[];
    values: Record<string, Record<string, Num>>; // row key → scenario column index → value
  };
  solver: {
    piecewise_segments?: Num;
    fixed_bess_energy_mwh?: Num;
    solver: "" | "gurobi" | "scip" | "highs";
    load_shedding_penalty_per_mwh: Num;
    time_limit_seconds: Num;
    mip_gap: Num;
    no_bess_seed_time_limit_seconds: Num;
    fixed_bess_power_mw: Num;
    rolling_horizon_windows: Num;
    rolling_horizon_overlap_hours: Num;
  };
  // Which original model file each section was loaded from.
  sources: Partial<Record<"settings" | "generators" | "curves" | "bess", string>>;
};

export const EMPTY_GENERATOR: GeneratorRow = {
  id: "",
  active: true,
  initial_status: "",
  p_min_mw: null,
  p_max_mw: null,
  ramp_up_mw_per_min: null,
  ramp_down_mw_per_min: null,
  min_up_time_hours: null,
  min_down_time_hours: null,
  cost_type: "",
  capacity_factor_min_pct: null,
  capacity_factor_max_pct: null,
  alpha_cost_per_mw2h: null,
  beta_cost_per_mwh: null,
  gamma_cost_per_h: null,
};

export const EMPTY_FORM: Form = {
  optimization_mode: "",
  load: {
    source: "",
    project_path: "",
    upload_id: "",
    upload_name: "",
    delimiter: "",
    timestamp_column: null,
    load_column: null,
    interval_minutes: null,
    profile_mode: "",
    profile_percentile: null,
    profile_bins: null,
    start: "",
    duration_hours: "",
  },
  generators: [],
  cost_curves: [],
  solar_pv: {
    enabled: false,
    allow_curtailment: false,
    id: "",
    p_nom_mw: null,
    marginal_cost_usd_per_mwh: null,
    availability_column: null,
    profile_percentile: null,
  },
  bess: {
    enabled: false,
    id: "",
    p_nom_max_mw: null,
    max_hours: null,
    soc_min_pct: null,
    initial_soc_pct: null,
    soc_max_pct: null,
    cyclic_state_of_charge: false,
    charge_efficiency_pct: null,
    discharge_efficiency_pct: null,
    overnight_cost_usd_per_kwh: null,
    fom_cost_usd_per_kw_year: null,
    discount_rate_pct: null,
    lifetime_years: null,
  },
  pair: {
    operation_mode: "dedicated",
    generator_id: "",
    tml_enabled: false,
    tml_minimum_mw: null,
    tml_minimum_pct: null,
    ramp_enabled: false,
    ramp_mw_per_min: null,
  },
  capacity_factor: EMPTY_CAPACITY_FACTOR,
  sensitivity: { enabled: false, scenarios: [], values: {} },
  solver: {
    solver: "",
    load_shedding_penalty_per_mwh: null,
    time_limit_seconds: null,
    mip_gap: null,
    no_bess_seed_time_limit_seconds: null,
    fixed_bess_power_mw: null,
    rolling_horizon_windows: null,
    rolling_horizon_overlap_hours: null,
  },
  sources: {},
};

// app.py lines 84-87: "Other Generators" is excluded from PLTU pairing and Pmin/CF sensitivity rows.
export const isOtherGenerators = (id: string) =>
  ["smp", "subsystem smp", "other generators"].includes(id.trim().toLowerCase());

export const activeGeneratorIds = (form: Form) => [
  ...new Set(form.generators.filter((g) => g.active && g.id.trim()).map((g) => g.id.trim())),
];

export const COMBINED_TML_PARAMETER = "Combined PLTU + BESS technical minimum load (TML)";
export const EAF_PARAMETER = "Generator EAF (%)";
export const TARGET_CF_PARAMETER = "Generator target CF (%)";

export const operationMode = (form: Form): BessOperationMode => form.pair.operation_mode ?? "dedicated";

/** Combined PLTU + BESS TML in MW; older forms hold it as % of the paired PLTU's Pmax. */
export function pairTmlMw(form: Form): Num {
  const p = form.pair;
  if (typeof p.tml_minimum_mw === "number") return p.tml_minimum_mw;
  const pMax = form.generators.find((g) => g.id.trim() === p.generator_id)?.p_max_mw;
  return typeof p.tml_minimum_pct === "number" && typeof pMax === "number" ? (p.tml_minimum_pct * pMax) / 100 : null;
}

export type SensitivityRow = { key: string; Parameter: string; Generator: string; Base: Num; Unit: string };

// Same rows and order as the model's app.py "Sensitivity analysis" matrix.
export function sensitivityRows(form: Form): SensitivityRow[] {
  const rows: SensitivityRow[] = [];
  const add = (Parameter: string, Generator: string, Base: Num, Unit: string) =>
    rows.push({ key: `${Parameter}|${Generator}`, Parameter, Generator, Base, Unit });
  const units = activeGeneratorIds(form).filter((id) => !isOtherGenerators(id));
  const row = (id: string) => form.generators.find((g) => g.id.trim() === id);
  const dedicated = operationMode(form) === "dedicated";
  const pairId = dedicated ? form.pair.generator_id : "";
  const cf = form.capacity_factor ?? EMPTY_CAPACITY_FACTOR;
  const fixedCf = (id: string) => cf.fixed.find((r) => r.enabled && r.generator_id === id)?.cf_pct ?? null;
  const targetOn = form.bess.enabled && cf.target_enabled;

  if (pairId) add(COMBINED_TML_PARAMETER, pairId, form.pair.tml_enabled ? pairTmlMw(form) : null, "MW");
  for (const id of units) add("Generator minimum load (Pmin)", id, row(id)?.p_min_mw ?? null, "MW");
  if (pairId)
    add(
      "Combined PLTU + BESS ramp (MW/min; up = down)",
      pairId,
      form.pair.ramp_enabled ? form.pair.ramp_mw_per_min : null,
      "MW/min",
    );
  for (const id of units)
    add("Generator minimum capacity factor (%)", id, row(id)?.capacity_factor_min_pct ?? null, "%");
  for (const id of activeGeneratorIds(form))
    add(TARGET_CF_PARAMETER, id, targetOn && cf.target_generator_id === id ? cf.target_pct : fixedCf(id), "%");
  for (const id of units) add(EAF_PARAMETER, id, row(id)?.capacity_factor_max_pct ?? null, "%");
  if (form.bess.enabled) {
    add("BESS maximum power (MW)", "", form.bess.p_nom_max_mw, "MW");
    add("BESS overnight cost ($/kWh)", "", form.bess.overnight_cost_usd_per_kwh, "$/kWh");
  }
  const other = activeGeneratorIds(form).find(isOtherGenerators);
  if (other) {
    const points = form.cost_curves
      .filter((p) => p.generator_id.trim().toLowerCase() === other.toLowerCase() && p.loading_mw !== null)
      .sort((a, b) => (a.loading_mw ?? 0) - (b.loading_mw ?? 0));
    const base = points.length
      ? points[points.length - 1].marginal_cost_usd_per_mwh
      : (row(other)?.beta_cost_per_mwh ?? null);
    add("Other Generators price ($/MWh)", other, base, "$/MWh");
  }
  return rows;
}

/** Both daily modes (percentile, binned) model one representative 24-hour day. */
export function isDailyProfile(mode: string | null | undefined): boolean {
  return mode === "daily_percentile" || mode === "daily_binned_mode";
}

// Annualization factor shown by app.py lines 1854-1880.
// 365 × 24 ÷ simulated hours (1 when the duration is blank), as the engine computes it.
export function autoAnnualizationFactor(form: Form): number | null {
  const text = isDailyProfile(form.load.profile_mode) ? "24" : form.load.duration_hours.trim();
  if (!text) return 1;
  const v = Number(text);
  return Number.isFinite(v) && v > 0 ? (365 * 24) / v : null;
}

// A value set by the user (or restored from settings/a run) overrides the automatic one.
export function annualizationFactor(form: Form): number | null {
  const manual = form.annualization_factor;
  return typeof manual === "number" && Number.isFinite(manual) && manual > 0 ? manual : autoAnnualizationFactor(form);
}

export function toPayload(form: Form) {
  const rows = sensitivityRows(form);
  return {
    schema_version: 2,
    model_version: "share_03",
    annualization_factor: annualizationFactor(form),
    optimization_mode: form.optimization_mode,
    // Empty delimiter = the backend detects it from the load file.
    load: { ...form.load, delimiter: "" },
    generators: form.generators,
    cost_curves: form.cost_curves,
    solar_pv: form.solar_pv,
    bess: form.bess,
    pair: { ...form.pair, operation_mode: operationMode(form), tml_minimum_mw: pairTmlMw(form) },
    capacity_factor: form.capacity_factor ?? EMPTY_CAPACITY_FACTOR,
    sensitivity: {
      enabled: form.sensitivity.enabled,
      scenarios: form.sensitivity.scenarios,
      matrix: rows.map((r) => ({
        Parameter: r.Parameter,
        Generator: r.Generator,
        Base: r.Base,
        Unit: r.Unit,
        ...Object.fromEntries(
          form.sensitivity.scenarios.map((s, i) => [s.trim(), form.sensitivity.values[r.key]?.[String(i)] ?? null]),
        ),
      })),
    },
    // Fixed energy is always power × BESS duration in the engine; null lets it derive that
    // instead of rejecting a stale or hand-typed value.
    solver: { ...form.solver, piecewise_segments: form.solver.piecewise_segments ?? 15, fixed_bess_energy_mwh: null },
    // Preserve the restore-from-history feature being developed alongside this update.
    dashboard_form: form,
  };
}

// signDisplay "negative" keeps solver residuals such as -1e-9 from showing as "-0".
// en-US (1,234.56) everywhere, matching the model's comparison tables.
const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "negative" });

// Stored timestamps carry their offset (UTC in Supabase, +07:00 locally); show them in WIB.
const wib = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
export const fmtDateTime = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${wib.format(d).replace(",", "")} WIB`;
};
export const fmt = (x: number) => nf.format(x);
export const fmtOrDash = (x: unknown) => {
  const n = typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x) : NaN;
  return Number.isFinite(n) ? fmt(n) : "—";
};
