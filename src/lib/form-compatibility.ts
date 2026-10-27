import defaults from "./project-defaults.json";
import { EMPTY_FORM, type Form, type GeneratorRow } from "./model";

export function migrateForm(saved: Partial<Form> | null): Form {
  if (!saved) return structuredClone(defaults) as Form;
  return {
    ...EMPTY_FORM, ...saved, schema_version: 2, model_version: "share_03",
    load: { ...EMPTY_FORM.load, ...saved.load },
    solar_pv: { ...EMPTY_FORM.solar_pv, ...saved.solar_pv },
    bess: { ...EMPTY_FORM.bess, ...saved.bess },
    pair: { ...EMPTY_FORM.pair, ...saved.pair },
    sensitivity: { ...EMPTY_FORM.sensitivity, ...saved.sensitivity },
    solver: { ...EMPTY_FORM.solver, piecewise_segments: 15, ...saved.solver },
    generators: (saved.generators ?? []).map<GeneratorRow>((g) => ({
      ...g,
      cost_coefficient_source: g.cost_coefficient_source ?? (g.cost_type === "piecewise" ? "input_points" : "manual"),
    })),
  };
}

/** Existing coefficient fields remain editable; explicit edits switch to manual costs. */
export function updateForm(previous: Form, next: Form): Form {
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
