import defaults from "./project-defaults.json";
import { COMBINED_TML_PARAMETER, EMPTY_CAPACITY_FACTOR, EMPTY_FORM, OPTIMIZATION_MODE, type Form, type GeneratorRow } from "./model";

export function migrateForm(saved: Partial<Form> | null): Form {
  if (!saved) return structuredClone(defaults) as Form;
  const pair = { ...EMPTY_FORM.pair, ...saved.pair };
  const sensitivity = { ...EMPTY_FORM.sensitivity, ...saved.sensitivity };
  // Forms saved before the model took the combined TML in MW hold it as % of the paired PLTU's Pmax.
  if (saved.pair && saved.pair.tml_minimum_mw === undefined) {
    const pMax = saved.generators?.find((g) => g.id.trim() === pair.generator_id)?.p_max_mw;
    const toMw = (v: unknown) => (typeof v === "number" && typeof pMax === "number" ? (v * pMax) / 100 : null);
    pair.tml_minimum_mw = toMw(pair.tml_minimum_pct);
    const key = `${COMBINED_TML_PARAMETER}|${pair.generator_id}`;
    const old = sensitivity.values?.[key];
    if (old) {
      sensitivity.values = {
        ...sensitivity.values,
        [key]: Object.fromEntries(Object.entries(old).map(([i, v]) => [i, toMw(v)])),
      };
    }
  }
  // Pmin sensitivity values were % of Pmax before TML moved to MW.
  for (const g of saved.generators ?? []) {
    const key = `Generator minimum load (Pmin)|${g.id.trim()}`;
    const old = sensitivity.values?.[key];
    if (old && typeof g.p_min_mw !== "number" && typeof g.p_max_mw === "number") {
      const pMax = g.p_max_mw;
      sensitivity.values = {
        ...sensitivity.values,
        [key]: Object.fromEntries(Object.entries(old).map(([i, v]) => [i, typeof v === "number" ? (v * pMax) / 100 : null])),
      };
    }
  }
  return {
    ...EMPTY_FORM, ...saved, schema_version: 2, model_version: "share_03",
    // Only BESS capacity optimization is offered; older forms may hold another mode.
    optimization_mode: OPTIMIZATION_MODE,
    load: { ...EMPTY_FORM.load, ...saved.load },
    solar_pv: { ...EMPTY_FORM.solar_pv, ...saved.solar_pv },
    bess: { ...EMPTY_FORM.bess, ...saved.bess },
    pair,
    // Older forms had no exact-CF inputs, which the model treats as "none".
    capacity_factor: { ...EMPTY_CAPACITY_FACTOR, ...saved.capacity_factor },
    sensitivity,
    solver: { ...EMPTY_FORM.solver, piecewise_segments: 15, ...saved.solver },
    generators: (saved.generators ?? []).map<GeneratorRow>((g) => ({
      ...g,
      // Forms saved before TML moved to MW hold Pmin as % of Pmax.
      p_min_mw:
        typeof g.p_min_mw === "number"
          ? g.p_min_mw
          : typeof g.p_min_pct === "number" && typeof g.p_max_mw === "number"
            ? (g.p_min_pct * g.p_max_mw) / 100
            : null,
      cost_coefficient_source: g.cost_coefficient_source ?? (g.cost_type === "piecewise" ? "input_points" : "manual"),
    })),
  };
}

/** Existing coefficient fields remain editable; explicit edits switch to manual costs. */
export function updateForm(previous: Form, next: Form): Form {
  if (next.optimization_mode !== OPTIMIZATION_MODE) next = { ...next, optimization_mode: OPTIMIZATION_MODE };
  if (previous.generators === next.generators) return next;
  return {
    ...next,
    generators: next.generators.map<GeneratorRow>((g, i) => {
      const old = previous.generators[i];
      if (!old || old.id !== g.id || next.sources.generators !== previous.sources.generators) return g;
      // The cost method was chosen explicitly (e.g. "Fit to MC points"): keep it.
      if (g.cost_coefficient_source !== old.cost_coefficient_source) return g;
      const coefficients: (keyof GeneratorRow)[] = ["alpha_cost_per_mw2h", "beta_cost_per_mwh", "gamma_cost_per_h"];
      if (g.cost_type !== old.cost_type) {
        return { ...g, cost_coefficient_source: g.cost_type === "piecewise" ? "input_points" : "manual" };
      }
      if (coefficients.some((key) => old[key] !== g[key])) return { ...g, cost_coefficient_source: "manual" };
      return g;
    }),
  };
}
