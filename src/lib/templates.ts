"use client";

import { useEffect, useState } from "react";
import { api, errorText, type Templates } from "@/lib/api";
import { EMPTY_FORM, EMPTY_GENERATOR, type CurvePoint, type Form, type GeneratorRow, type Num } from "@/lib/model";

let cache: Promise<Templates> | null = null;

export function useTemplates() {
  const [data, setData] = useState<Templates | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    cache ??= api.templates();
    cache.then(setData).catch((e) => {
      cache = null;
      setError(errorText(e));
    });
  }, []);
  return { data, error };
}

const num = (v: unknown): Num => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const scaled = (v: unknown, factor: number): Num => {
  const n = num(v);
  return n === null ? null : n * factor;
};
const bool = (v: unknown) => ["true", "1", "yes", "y"].includes(String(v).trim().toLowerCase());

// config/settings.toml → load, solver and pairing fields (app.py reads the same keys).
export function applySettings(form: Form, t: Templates): Form {
  if (t.default_form) return structuredClone(t.default_form);
  const { files, load, model } = t.settings.values;
  return {
    ...form,
    load: {
      ...form.load,
      source: "project",
      project_path: String(files.load ?? ""),
      delimiter: String(load.delimiter ?? ""),
      timestamp_column: num(load.timestamp_column),
      load_column: num(load.load_column),
      interval_minutes: num(load.interval_minutes),
      start: String(load.start ?? ""),
      duration_hours: String(load.duration_hours ?? ""),
    },
    solver: {
      ...form.solver,
      solver: (["gurobi", "scip", "highs"].includes(String(model.solver)) ? String(model.solver) : "") as Form["solver"]["solver"],
      load_shedding_penalty_per_mwh: num(model.load_shedding_penalty_per_mwh),
      time_limit_seconds: num(model.time_limit_seconds),
      mip_gap: num(model.mip_gap),
    },
    pair: {
      ...form.pair,
      tml_enabled: bool(model.paired_tml_constraint_enabled),
      ramp_enabled: bool(model.paired_ramp_constraint_enabled),
      ramp_mw_per_min: num(model.paired_ramp_up_mw_per_min ?? model.paired_ramp_down_mw_per_min),
    },
    sources: { ...form.sources, settings: t.settings.path },
  };
}

// Undo applySettings: the same fields go back to empty.
export function clearSettings(form: Form): Form {
  const e = EMPTY_FORM;
  return {
    ...form,
    load: {
      ...form.load,
      source: e.load.source,
      project_path: e.load.project_path,
      delimiter: e.load.delimiter,
      timestamp_column: e.load.timestamp_column,
      load_column: e.load.load_column,
      interval_minutes: e.load.interval_minutes,
      start: e.load.start,
      duration_hours: e.load.duration_hours,
    },
    solver: {
      ...form.solver,
      solver: e.solver.solver,
      load_shedding_penalty_per_mwh: e.solver.load_shedding_penalty_per_mwh,
      time_limit_seconds: e.solver.time_limit_seconds,
      mip_gap: e.solver.mip_gap,
    },
    pair: {
      ...form.pair,
      tml_enabled: e.pair.tml_enabled,
      ramp_enabled: e.pair.ramp_enabled,
      ramp_mw_per_min: e.pair.ramp_mw_per_min,
    },
    sources: { ...form.sources, settings: undefined },
  };
}

export function applyGenerators(form: Form, template: Templates["generators"][number]): Form {
  const rows: GeneratorRow[] = template.rows.map((r) => ({
    ...EMPTY_GENERATOR,
    id: String(r.id ?? ""),
    active: r.active === undefined || r.active === null ? true : bool(r.active),
    initial_status: (["Optimize", "On", "Off"].includes(String(r.initial_status))
      ? String(r.initial_status)
      : "") as GeneratorRow["initial_status"],
    p_min_mw: num(r.p_min_mw) ?? (num(r.p_min_pct) !== null && num(r.p_max_mw) !== null ? ((num(r.p_min_pct) as number) * (num(r.p_max_mw) as number)) / 100 : null),
    p_max_mw: num(r.p_max_mw),
    ramp_up_mw_per_min: num(r.ramp_up_mw_per_min),
    ramp_down_mw_per_min: num(r.ramp_down_mw_per_min),
    min_up_time_hours: num(r.min_up_time_hours),
    min_down_time_hours: num(r.min_down_time_hours),
    cost_type: (["quadratic", "piecewise"].includes(String(r.cost_type)) ? String(r.cost_type) : "") as GeneratorRow["cost_type"],
    cost_coefficient_source: (["manual", "fit_from_points", "input_points"].includes(String(r.cost_coefficient_source))
      ? String(r.cost_coefficient_source) : r.cost_type === "piecewise" ? "input_points" : "manual") as GeneratorRow["cost_coefficient_source"],
    capacity_factor_min_pct: num(r.capacity_factor_min_pct),
    capacity_factor_max_pct: num(r.capacity_factor_max_pct),
    alpha_cost_per_mw2h: num(r.alpha_cost_per_mw2h),
    beta_cost_per_mwh: num(r.beta_cost_per_mwh),
    gamma_cost_per_h: num(r.gamma_cost_per_h),
  }));
  return { ...form, generators: rows, sources: { ...form.sources, generators: template.path } };
}

export function applyCurves(form: Form, t: Templates): Form {
  const points: CurvePoint[] = t.curves.rows.map((r) => ({
    generator_id: String(r.generator_id ?? ""),
    loading_mw: num(r.loading_mw),
    marginal_cost_usd_per_mwh: num(r.marginal_cost_usd_per_mwh),
  }));
  return { ...form, cost_curves: points, sources: { ...form.sources, curves: t.curves.path } };
}

// ------------------------------------------------------------------ CSV import
// External CSVs in the model files' layouts, read in the browser (no model computer needed).
// ',', ';' or tab separators; decimal commas when ',' is not the separator.

type Csv = { header: string[]; rows: string[][]; number: (v: string | undefined) => number | null };

function readCsv(text: string): Csv {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new Error("The file needs a header row and at least one data row.");
  const sep = [";", "\t", ","].reduce((best, s) => (lines[0].split(s).length > lines[0].split(best).length ? s : best), ",");
  const unquote = (v: string | undefined) => (v ?? "").trim().replace(/^"|"$/g, "");
  return {
    header: lines[0].split(sep).map((h) => unquote(h).toLowerCase()),
    rows: lines.slice(1).map((line) => line.split(sep).map(unquote)),
    number: (v) => {
      const t = unquote(v);
      // "84,19" or "1.250,5"
      const n = Number(sep !== "," && t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
      return t !== "" && Number.isFinite(n) ? n : null;
    },
  };
}

function badRows(rows: number[], what: string): Error {
  const list = rows.slice(0, 5).join(", ") + (rows.length > 5 ? ` and ${rows.length - 5} more` : "");
  return new Error(`Row ${list}: ${what}`);
}

/**
 * Marginal cost points (generator_id, loading_mw, marginal_cost_usd_per_mwh). Columns are
 * matched by name, or taken in that order when the names are unknown.
 */
export function parseCurvesCsv(text: string): CurvePoint[] {
  const { header, rows, number } = readCsv(text);
  const find = (pattern: RegExp, fallback: number) => {
    const i = header.findIndex((h) => pattern.test(h));
    return i >= 0 ? i : fallback;
  };
  const idCol = find(/generator|unit|^id$|name/, 0);
  const costCol = find(/cost|price|usd|\bmc\b/, 2);
  const loadCol = header.findIndex((h, i) => i !== costCol && /loading|load|mw|output/.test(h));
  const loadingCol = loadCol >= 0 ? loadCol : 1;
  const points: CurvePoint[] = [];
  const bad: number[] = [];
  rows.forEach((cells, i) => {
    const id = cells[idCol] ?? "";
    const loading = number(cells[loadingCol]);
    const cost = number(cells[costCol]);
    if (!id || loading === null || cost === null) bad.push(i + 2);
    else points.push({ generator_id: id, loading_mw: loading, marginal_cost_usd_per_mwh: cost });
  });
  if (bad.length) throw badRows(bad, "needs a unit name, a loading (MW) and a marginal cost ($/MWh).");
  return points;
}

/**
 * Generator rows in the layout of the model's generators.csv, as a template for
 * applyGenerators. Missing columns get the same defaults as the model
 * (model_helpers._generator_frame): active, Optimize, 24 h min up/down, quadratic manual
 * costs; Pmin % is derived from p_min_mw, capacity factors from fractions.
 */
export function parseGeneratorsCsv(text: string, name: string): Templates["generators"][number] {
  const { header, rows, number } = readCsv(text);
  if (!header.includes("id") || !header.includes("p_max_mw")) {
    throw new Error("Use the columns of the model's generators.csv: at least id and p_max_mw.");
  }
  const bad: number[] = [];
  const records = rows.map((cells, i) => {
    const r: Record<string, unknown> = {
      active: true, initial_status: "Optimize", min_up_time_hours: 24, min_down_time_hours: 24,
      cost_type: "quadratic", cost_coefficient_source: "manual",
    };
    header.forEach((h, c) => {
      const raw = cells[c] ?? "";
      if (raw !== "") r[h] = number(raw) ?? raw;
    });
    const pMax = number(String(r.p_max_mw ?? ""));
    if (!r.id || pMax === null || pMax <= 0) bad.push(i + 2);
    if (r.p_min_mw === undefined && typeof r.p_min_pct === "number" && pMax) r.p_min_mw = (r.p_min_pct * pMax) / 100;
    for (const key of ["capacity_factor_min", "capacity_factor_max"]) {
      if (r[`${key}_pct`] === undefined && typeof r[key] === "number") r[`${key}_pct`] = (r[key] as number) * 100;
    }
    return r;
  });
  if (bad.length) throw badRows(bad, "needs an id and a P max above 0 MW.");
  return { path: name, rows: records };
}

// Same unit conversions as the BESS inputs on app.py lines 1450-1510.
export function applyBess(form: Form, template: Templates["bess"][number]): Form {
  const r = template.row;
  return {
    ...form,
    bess: {
      ...form.bess,
      id: String(r.id ?? ""),
      p_nom_max_mw: num(r.p_nom_max_mw),
      max_hours: num(r.max_hours),
      soc_min_pct: scaled(r.soc_min_pu, 100),
      initial_soc_pct: scaled(r.initial_soc_pu, 100),
      soc_max_pct: scaled(r.soc_max_pu, 100),
      cyclic_state_of_charge: bool(r.cyclic_state_of_charge),
      charge_efficiency_pct: scaled(r.charge_efficiency, 100),
      discharge_efficiency_pct: scaled(r.discharge_efficiency, 100),
      overnight_cost_usd_per_kwh: scaled(r.overnight_cost_per_mwh, 1 / 1000),
      fom_cost_usd_per_kw_year: scaled(r.fom_cost_per_mw_year, 1 / 1000),
      discount_rate_pct: scaled(r.discount_rate, 100),
      lifetime_years: num(r.lifetime_years),
    },
    sources: { ...form.sources, bess: template.path },
  };
}
