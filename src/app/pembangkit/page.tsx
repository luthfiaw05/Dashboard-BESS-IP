"use client";

import { useEffect, useState } from "react";
import { Gauge, Plus, Trash2, Upload } from "lucide-react";
import { useAppState } from "@/components/app-state";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Notice,
  NumInput,
  PageHeader,
  Section,
  Segmented,
  SubLabel,
  TemplatePicker,
} from "@/components/ui";
import { CostCurveChart } from "@/components/cost-curve-chart";
import { api, errorText } from "@/lib/api";
import { EMPTY_GENERATOR, fmt, type CurvePoint, type GeneratorRow, type Num } from "@/lib/model";
import { applyCurves, applyGenerators, parseCurvesCsv, parseGeneratorsCsv, useTemplates } from "@/lib/templates";

const cell =
  "h-8 w-full min-w-[84px] rounded-sm bg-transparent px-2 text-label-13 tabular-nums outline-none hover:bg-gray-100 focus-visible:bg-background-100 focus-visible:shadow-focus";

// A CSV from this computer, read in the browser (works without the model computer).
// The import replaces the current rows, like loading a model file.
function CsvImport({ onFile }: { onFile: (text: string, name: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-sm bg-background-100 px-3 text-[13px] text-button-14 shadow-border hover:bg-gray-100">
        <Upload size={14} aria-hidden />
        Import CSV
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // allow picking the same file again
            if (!file) return;
            try {
              onFile(await file.text(), file.name);
              setError(null);
            } catch (err) {
              setError(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
            }
          }}
        />
      </label>
      {error && (
        <div className="basis-full">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </>
  );
}

export default function GeneratorsPage() {
  const { form, update } = useAppState();
  const { data: templates, error } = useTemplates();

  const setRow = (i: number, patch: Partial<GeneratorRow>) =>
    update((f) => ({ ...f, generators: f.generators.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));
  const setPoint = (i: number, patch: Partial<CurvePoint>) =>
    update((f) => ({ ...f, cost_curves: f.cost_curves.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const addUnit = () => update((f) => ({ ...f, generators: [...f.generators, { ...EMPTY_GENERATOR }] }));

  return (
    <>
      <PageHeader
        crumb="Generator Data"
        title="Generator Data"
        description="Operating limits and generation cost of each unit."
      />
      {error && <Notice tone="error">{error}</Notice>}

      <Section
        title="Generator parameters"
        description="Empty ramp means no limit; empty Min UP/DOWN means 24 hours."
        source={form.sources.generators}
        aside={
          <>
            <TemplatePicker
              label="Generator template from model files"
              paths={(templates?.generators ?? []).map((t) => t.path)}
              onLoad={(path) => {
                const t = templates?.generators.find((g) => g.path === path);
                if (t) update((f) => applyGenerators(f, t));
              }}
            />
            <CsvImport
              onFile={(text, name) => {
                const t = parseGeneratorsCsv(text, name);
                update((f) => applyGenerators(f, t));
              }}
            />
            <Button size="sm" onClick={addUnit}>
              <Plus size={14} aria-hidden />
              Add unit
            </Button>
          </>
        }
      />

      {form.generators.length === 0 ? (
        <EmptyState title="No generator units yet">Load a template from the model files above, or add units manually.</EmptyState>
      ) : (
        <div className="flex flex-col gap-6">
          {form.generators.map((g, i) => (
            <GeneratorCard
              key={i}
              g={g}
              points={form.cost_curves}
              segments={form.solver.piecewise_segments ?? 15}
              onChange={(patch) => setRow(i, patch)}
              onRemove={() => update((f) => ({ ...f, generators: f.generators.filter((_, j) => j !== i) }))}
              updateCurves={(fn) => update((f) => ({ ...f, cost_curves: fn(f.cost_curves) }))}
            />
          ))}
        </div>
      )}

      <Card
        title="Marginal cost points"
        description="All units' points in one table, for import and bulk edits. Each unit card shows and edits its own points."
        source={form.sources.curves}
        aside={
          <>
            <Button size="sm" variant="accent" disabled={!templates} onClick={() => templates && update((f) => applyCurves(f, templates))}>
              Load from model file
            </Button>
            <CsvImport
              onFile={(text, name) => {
                const points = parseCurvesCsv(text);
                update((f) => ({ ...f, cost_curves: points, sources: { ...f.sources, curves: name } }));
              }}
            />
            <Button
              size="sm"
              onClick={() =>
                update((f) => ({ ...f, cost_curves: [...f.cost_curves, { generator_id: "", loading_mw: null, marginal_cost_usd_per_mwh: null }] }))
              }
            >
              <Plus size={14} aria-hidden />
              Add point
            </Button>
          </>
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-label-13">
            <thead className="bg-background-200 text-gray-900">
              <tr>
                {[
                  ["Unit name", "generator_id", ""],
                  ["Loading", "loading_mw", "MW"],
                  ["Marginal cost", "marginal_cost_usd_per_mwh", "$/MWh"],
                ].map(([label, key, unit]) => (
                  <th key={key} className="px-4 py-2 text-left font-medium" title={key}>
                    {label}
                    {unit && <span className="ml-1 font-normal text-gray-700">{unit}</span>}
                  </th>
                ))}
                <th aria-label="Delete" />
              </tr>
            </thead>
            <tbody>
              {form.cost_curves.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-copy-13 text-gray-900">
                    No marginal cost points yet.
                  </td>
                </tr>
              )}
              {form.cost_curves.map((p, i) => (
                <tr key={i} className="border-t border-gray-alpha-400">
                  <td className="px-2 py-1">
                    <input
                      aria-label="Generator ID"
                      className={cell}
                      value={p.generator_id}
                      onChange={(e) => setPoint(i, { generator_id: e.target.value })}
                    />
                  </td>
                  <td className="px-2 py-1">
                    <NumCell value={p.loading_mw} label="loading_mw" onChange={(v) => setPoint(i, { loading_mw: v })} />
                  </td>
                  <td className="px-2 py-1">
                    <NumCell
                      value={p.marginal_cost_usd_per_mwh}
                      label="marginal_cost_usd_per_mwh"
                      onChange={(v) => setPoint(i, { marginal_cost_usd_per_mwh: v })}
                    />
                  </td>
                  <td className="w-12 px-2 py-1 text-right">
                    <IconRemove label="Delete point" onClick={() => update((f) => ({ ...f, cost_curves: f.cost_curves.filter((_, j) => j !== i) }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

// The three cost formulations the engine supports (backend/model_helpers.py):
// manual α β γ, quadratic fitted to the MC points, or the MC points used directly.
type CostMethod = "manual" | "fit" | "points";
const COST_METHODS: Record<CostMethod, Pick<GeneratorRow, "cost_type" | "cost_coefficient_source">> = {
  manual: { cost_type: "quadratic", cost_coefficient_source: "manual" },
  fit: { cost_type: "quadratic", cost_coefficient_source: "fit_from_points" },
  points: { cost_type: "piecewise", cost_coefficient_source: "input_points" },
};
const costMethod = (g: GeneratorRow): CostMethod | "" =>
  !g.cost_type ? "" : g.cost_type === "piecewise" ? "points" : g.cost_coefficient_source === "fit_from_points" ? "fit" : "manual";

function GeneratorCard({
  g,
  points,
  segments,
  onChange,
  onRemove,
  updateCurves,
}: {
  g: GeneratorRow;
  points: CurvePoint[];
  segments: number;
  onChange: (patch: Partial<GeneratorRow>) => void;
  onRemove: () => void;
  updateCurves: (fn: (curves: CurvePoint[]) => CurvePoint[]) => void;
}) {
  const off = !g.active;
  const method = costMethod(g);
  const id = g.id.trim();
  const fit = useFit(method === "fit" ? id : "", points);
  const num = (label: string, key: keyof GeneratorRow, unit: string, min?: number) => (
    <Field label={label} param={key} unit={unit}>
      <NumInput value={g[key] as Num} min={min} onChange={(v) => onChange({ [key]: v })} />
    </Field>
  );

  // The cost the model will use, as marginal cost ($/MWh) against output (MW).
  const own = ownPoints(id, points);
  const quad = (a: Num, b: Num) => (typeof a === "number" && typeof b === "number" ? (p: number) => 2 * a * p + b : null);
  const curve =
    method === "points"
      ? own.length
        ? (p: number) => interpClamped(p, own)
        : null
      : method === "fit"
        ? fit.fit
          ? quad(fit.fit.alpha, fit.fit.beta)
          : null
        : method === "manual"
          ? quad(g.alpha_cost_per_mw2h, g.beta_cost_per_mwh)
          : null;

  return (
    <section className="overflow-hidden rounded-md border border-gray-alpha-400 bg-background-100">
      <div className="flex items-center gap-3 border-b border-gray-alpha-400 px-5 py-3">
        <input
          aria-label="Unit name"
          title="id"
          placeholder="Unit name"
          className="h-8 min-w-0 flex-1 rounded-sm bg-transparent px-2 -ml-2 text-heading-16 outline-none placeholder:font-normal placeholder:text-gray-700 hover:bg-gray-100 focus-visible:bg-background-100 focus-visible:shadow-focus"
          value={g.id}
          onChange={(e) => onChange({ id: e.target.value })}
        />
        <IconRemove label={`Delete ${g.id || "unit"}`} onClick={onRemove} />
      </div>
      <div className={`flex flex-col divide-y divide-gray-alpha-400 ${off ? "[&>*:not(:first-child)]:opacity-55" : ""}`}>
        <div className="flex flex-col gap-4 p-5">
          <SubLabel>Technical</SubLabel>
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Status: is the unit part of the run at all. Initial status: its state at the first time step. */}
            <Field label="Status" param="active" help={off ? "Unit is left out of the run." : undefined}>
              <Segmented
                full
                ariaLabel="Status"
                value={g.active ? "on" : "off"}
                options={[
                  { value: "on", label: "On", title: "Unit is included in the run" },
                  { value: "off", label: "Off", title: "Unit is left out of the run" },
                ]}
                onChange={(v) => onChange({ active: v === "on" })}
              />
            </Field>
            <Field label="Initial status" param="initial_status">
              <Segmented
                full
                ariaLabel="Initial status"
                value={g.initial_status}
                options={[
                  { value: "Optimize", label: "Optimized", title: "The model decides whether the unit starts ON or OFF" },
                  { value: "On", label: "On" },
                  { value: "Off", label: "Off" },
                ]}
                onChange={(v) => onChange({ initial_status: v })}
              />
            </Field>
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Field label={<>P<sub>max</sub></>} param="p_max_mw" hint="Maximum output power that can be delivered" unit="MW">
              <NumInput value={g.p_max_mw} min={0} onChange={(v) => onChange({ p_max_mw: v })} />
            </Field>
            <Field
              label={<>P<sub>min</sub></>}
              param="p_min_mw"
              hint="Minimum produced power"
              unit="MW"
              help={
                typeof g.p_min_mw === "number" && typeof g.p_max_mw === "number" && g.p_max_mw > 0
                  ? `${fmt((100 * g.p_min_mw) / g.p_max_mw)} % of Pmax`
                  : undefined
              }
            >
              <NumInput value={g.p_min_mw} min={0} max={g.p_max_mw ?? undefined} onChange={(v) => onChange({ p_min_mw: v })} />
            </Field>
            {num("Ramp up", "ramp_up_mw_per_min", "MW/m", 0)}
            {num("Ramp down", "ramp_down_mw_per_min", "MW/m", 0)}
            {num("Min UP", "min_up_time_hours", "hours", 0)}
            {num("Min DOWN", "min_down_time_hours", "hours", 0)}
          </div>
        </div>

        <div className="flex flex-col gap-4 p-5">
          <SubLabel>Commercial</SubLabel>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <Field label="Cost method" param="cost_type · cost_coefficient_source">
                <Segmented
                  full
                  ariaLabel="Cost method"
                  value={method}
                  options={[
                    { value: "manual", label: "Manual", title: "Quadratic cost with α, β, γ entered here" },
                    { value: "fit", label: "Fitted", title: "Quadratic cost; the model fits α, β, γ to the marginal cost points" },
                    { value: "points", label: "Piecewise", title: "The model uses the marginal cost points directly" },
                  ]}
                  onChange={(v) => onChange(COST_METHODS[v])}
                />
              </Field>
              {method === "manual" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="α · quadratic" unit="$/MW²h" param="alpha_cost_per_mw2h">
                    <NumInput value={g.alpha_cost_per_mw2h} onChange={(v) => onChange({ alpha_cost_per_mw2h: v })} />
                  </Field>
                  <Field label="β · linear" unit="$/MWh" param="beta_cost_per_mwh">
                    <NumInput value={g.beta_cost_per_mwh} onChange={(v) => onChange({ beta_cost_per_mwh: v })} />
                  </Field>
                  <Field label="γ · no-load cost" unit="$/h" param="gamma_cost_per_h">
                    <NumInput value={g.gamma_cost_per_h} onChange={(v) => onChange({ gamma_cost_per_h: v })} />
                  </Field>
                </div>
              )}
              {method === "fit" && <FittedCoefficients id={id} count={own.length} state={fit} />}
              {(method === "fit" || method === "points") && (
                <UnitPointsTable id={id} points={points} updateCurves={updateCurves} />
              )}
              <p className="text-label-12 text-gray-900">
                {method === "points"
                  ? own.length === 0
                    ? `Add marginal cost points for ${id || "this unit"} above.`
                    : own.length === 1
                      ? "One point: the model uses it as a constant marginal cost; α, β, γ are not used."
                      : "The model joins these points with straight lines and keeps the end values flat outside them; α, β, γ are not used."
                  : method
                    ? `The model linearizes this quadratic cost into ${segments} segments.`
                    : "Choose how this unit's generation cost is given."}
              </p>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-label-13 font-medium">Marginal cost curve</p>
              <CostCurveChart
                pMin={g.p_min_mw}
                pMax={g.p_max_mw}
                points={own.map((p) => ({ x: p.loading_mw, y: p.marginal_cost_usd_per_mwh }))}
                curve={curve}
                emptyText={
                  !method
                    ? "Choose a cost method to see the curve."
                    : method === "manual"
                      ? "Enter Pmax, α and β to see the curve."
                      : "Enter Pmax and marginal cost points to see the curve."
                }
              />
              <p className="text-label-12 text-gray-900">
                Line: cost used by the model. Dots: marginal cost points. Shaded: P<sub>min</sub>–P<sub>max</sub>.
              </p>
            </div>
          </div>
        </div>

        <OperationalLimits g={g} onChange={onChange} />

      </div>
    </section>
  );
}

// Operational: limits on the unit's average output over the run (CF min, EAF max). Easy to
// overlook, so it is a tinted panel with a status pill and a 0–100 % bar of the allowed range.
function OperationalLimits({ g, onChange }: { g: GeneratorRow; onChange: (patch: Partial<GeneratorRow>) => void }) {
  const lo = typeof g.capacity_factor_min_pct === "number" ? g.capacity_factor_min_pct : null;
  const hi = typeof g.capacity_factor_max_pct === "number" ? g.capacity_factor_max_pct : null;
  const invalid = lo !== null && hi !== null && lo > hi;
  const set = lo !== null || hi !== null;
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const from = clamp(lo ?? 0);
  const to = clamp(hi ?? 100);
  const status = invalid
    ? { text: "Min is above max", tone: "bg-red-100 text-red-900" }
    : set
      ? { text: `CF ${lo ?? 0}–${hi ?? 100} %`, tone: "bg-blue-100 text-blue-900" }
      : { text: "No limits set", tone: "bg-amber-100 text-amber-900" };

  return (
    <div className="p-5">
      <div className="flex flex-col gap-4 rounded-md bg-blue-100/60 p-4 shadow-[inset_3px_0_0_var(--color-blue-700)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-blue-700 text-background-100">
              <Gauge size={16} aria-hidden />
            </span>
            <div>
              <p className="text-label-14 font-semibold text-gray-1000">Operational limits</p>
              <p className="mt-0.5 max-w-xl text-copy-13 text-gray-900">
                How much this unit must and may produce on average over the run, as a share of P<sub>max</sub>. Leave
                empty for no limit.
              </p>
            </div>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-label-12 font-medium tabular-nums ${status.tone}`}>{status.text}</span>
        </div>

        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
          <Field
            label="Capacity factor (min)"
            param="capacity_factor_min_pct"
            hint="Lowest average output over the run: the unit must produce at least this share of Pmax"
            unit="%"
          >
            <NumInput value={g.capacity_factor_min_pct} min={0} max={100} onChange={(v) => onChange({ capacity_factor_min_pct: v })} />
          </Field>
          <Field
            label="EAF (max)"
            param="capacity_factor_max_pct"
            hint="Equivalent availability factor: highest average output over the run, after outages and derating"
            unit="%"
          >
            <NumInput value={g.capacity_factor_max_pct} min={0} max={100} onChange={(v) => onChange({ capacity_factor_max_pct: v })} />
          </Field>
          {/* Allowed CF range on a 0–100 % scale. */}
          <div className="flex flex-col gap-1.5 pb-1" aria-hidden>
            <div className="relative h-2.5 rounded-full bg-gray-alpha-200">
              {!invalid && (
                <div
                  className="absolute inset-y-0 rounded-full bg-blue-700 transition-[left,width] duration-300"
                  style={{ left: `${from}%`, width: `${Math.max(0, to - from)}%`, opacity: set ? 1 : 0.25 }}
                />
              )}
            </div>
            <div className="flex justify-between text-label-12 text-gray-900 tabular-nums">
              <span>0 %</span>
              <span>Allowed capacity factor</span>
              <span>100 %</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function IconRemove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-sm text-gray-900 hover:bg-red-100 hover:text-red-900"
    >
      <Trash2 size={15} aria-hidden />
    </button>
  );
}

function NumCell({ value, onChange, label }: { value: Num; onChange: (v: Num) => void; label: string }) {
  return (
    <input
      type="number"
      step="any"
      aria-label={label}
      className={cell}
      value={value ?? ""}
      placeholder="—"
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    />
  );
}

type OwnPoint = { loading_mw: number; marginal_cost_usd_per_mwh: number };

// This unit's complete marginal cost points, sorted by loading.
function ownPoints(id: string, points: CurvePoint[]): OwnPoint[] {
  return points
    .filter((p) => id && p.generator_id.trim() === id && typeof p.loading_mw === "number" && typeof p.marginal_cost_usd_per_mwh === "number")
    .map((p) => ({ loading_mw: p.loading_mw as number, marginal_cost_usd_per_mwh: p.marginal_cost_usd_per_mwh as number }))
    .sort((a, b) => a.loading_mw - b.loading_mw);
}

// Same as the engine (costs.py, np.interp): straight lines between points, end values held flat.
function interpClamped(p: number, own: OwnPoint[]) {
  if (p <= own[0].loading_mw) return own[0].marginal_cost_usd_per_mwh;
  for (let i = 1; i < own.length; i++) {
    const a = own[i - 1];
    const b = own[i];
    if (p <= b.loading_mw) {
      const span = b.loading_mw - a.loading_mw;
      return span > 0 ? a.marginal_cost_usd_per_mwh + ((p - a.loading_mw) / span) * (b.marginal_cost_usd_per_mwh - a.marginal_cost_usd_per_mwh) : b.marginal_cost_usd_per_mwh;
    }
  }
  return own[own.length - 1].marginal_cost_usd_per_mwh;
}

// Editable marginal cost points of one unit (rows of the shared table below, filtered by unit name).
function UnitPointsTable({
  id,
  points,
  updateCurves,
}: {
  id: string;
  points: CurvePoint[];
  updateCurves: (fn: (curves: CurvePoint[]) => CurvePoint[]) => void;
}) {
  const rows = points.map((p, i) => ({ p, i })).filter(({ p }) => id && p.generator_id.trim() === id);
  const set = (i: number, patch: Partial<CurvePoint>) => updateCurves((c) => c.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-label-13 font-medium">Marginal cost points</p>
        <Button
          size="sm"
          disabled={!id}
          onClick={() => updateCurves((c) => [...c, { generator_id: id, loading_mw: null, marginal_cost_usd_per_mwh: null }])}
        >
          <Plus size={14} aria-hidden />
          Add point
        </Button>
      </div>
      <div className="max-h-64 overflow-y-auto rounded-sm shadow-border">
        <table className="w-full text-label-13">
          <thead className="sticky top-0 bg-background-200 text-gray-900">
            <tr>
              <th className="px-3 py-1.5 text-left font-medium" title="loading_mw">
                Output <span className="font-normal text-gray-700">MW</span>
              </th>
              <th className="px-3 py-1.5 text-left font-medium" title="marginal_cost_usd_per_mwh">
                Marginal cost <span className="font-normal text-gray-700">$/MWh</span>
              </th>
              <th aria-label="Delete" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-4 text-center text-copy-13 text-gray-900">
                  {id ? "No points for this unit yet." : "Name the unit first."}
                </td>
              </tr>
            )}
            {rows.map(({ p, i }) => (
              <tr key={i} className="border-t border-gray-alpha-400">
                <td className="px-1 py-0.5">
                  <NumCell value={p.loading_mw} label="loading_mw" onChange={(v) => set(i, { loading_mw: v })} />
                </td>
                <td className="px-1 py-0.5">
                  <NumCell value={p.marginal_cost_usd_per_mwh} label="marginal_cost_usd_per_mwh" onChange={(v) => set(i, { marginal_cost_usd_per_mwh: v })} />
                </td>
                <td className="w-10 px-1 py-0.5 text-right">
                  <IconRemove label="Delete point" onClick={() => updateCurves((c) => c.filter((_, j) => j !== i))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type FitState = { fit: { alpha: number; beta: number; gamma: number } | null; error: string | null };

// Coefficients computed by the model's fit_quadratic_coefficients_from_marginal_cost().
function useFit(id: string, points: CurvePoint[]): FitState {
  const key = JSON.stringify(ownPoints(id, points));
  const [state, setState] = useState<FitState & { key: string }>({ key: "", fit: null, error: null });
  useEffect(() => {
    if (!id || key === "[]") return;
    let cancelled = false;
    api
      .fit(JSON.parse(key))
      .then((fit) => !cancelled && setState({ key, fit, error: null }))
      .catch((e) => !cancelled && setState({ key, fit: null, error: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [id, key]);
  return state.key === key ? state : { fit: null, error: null };
}

function FittedCoefficients({ id, count, state }: { id: string; count: number; state: FitState }) {
  const rows = [
    ["α · quadratic", "$/MW²h", "alpha"],
    ["β · linear", "$/MWh", "beta"],
    ["γ · no-load cost", "$/h", "gamma"],
  ] as const;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        {rows.map(([label, unit, k]) => (
          <Field key={k} label={label} unit={unit}>
            <span className="flex h-8 w-full items-center bg-background-200 px-2.5 text-label-13 tabular-nums text-gray-1000">
              {state.fit ? Number(state.fit[k].toPrecision(6)).toString() : "—"}
            </span>
          </Field>
        ))}
      </div>
      <p className="-mt-1 text-label-12 text-gray-900">
        {count === 0
          ? `No marginal cost points yet for ${id || "this unit"}.`
          : state.error
            ? state.error
            : `Fitted by model from ${count} marginal cost point${count > 1 ? "s" : ""}; manual α, β, γ are ignored.`}
      </p>
    </>
  );
}
