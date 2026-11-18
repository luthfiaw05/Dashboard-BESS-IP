"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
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
        crumb="Generators"
        title="Generators & costs"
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
        <div className="grid gap-6 xl:grid-cols-2">
          {form.generators.map((g, i) => (
            <GeneratorCard
              key={i}
              g={g}
              points={form.cost_curves}
              segments={form.solver.piecewise_segments ?? 15}
              onChange={(patch) => setRow(i, patch)}
              onRemove={() => update((f) => ({ ...f, generators: f.generators.filter((_, j) => j !== i) }))}
            />
          ))}
        </div>
      )}

      <Card
        title="Marginal cost points"
        description="Cost points used by units with the Fitted or Piecewise cost method."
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
}: {
  g: GeneratorRow;
  points: CurvePoint[];
  segments: number;
  onChange: (patch: Partial<GeneratorRow>) => void;
  onRemove: () => void;
}) {
  const off = !g.active;
  const method = costMethod(g);
  const num = (label: string, key: keyof GeneratorRow, unit: string, min?: number) => (
    <Field label={label} param={key} unit={unit}>
      <NumInput value={g[key] as Num} min={min} onChange={(v) => onChange({ [key]: v })} />
    </Field>
  );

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
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-label-13" title="active">
          <input type="checkbox" className="size-4 accent-blue-700" checked={g.active} onChange={(e) => onChange({ active: e.target.checked })} />
          Active
        </label>
        <IconRemove label={`Delete ${g.id || "unit"}`} onClick={onRemove} />
      </div>
      <div className={`grid sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
        <div className="flex flex-col gap-4 p-5 sm:border-r sm:border-gray-alpha-400">
          <SubLabel>Technical</SubLabel>
          <Field label="Initial status" param="initial_status">
            <Segmented
              full
              ariaLabel="Initial status"
              value={g.initial_status}
              options={[
                { value: "Optimize", label: "Free", title: "Optimized by model" },
                { value: "On", label: "ON" },
                { value: "Off", label: "OFF" },
              ]}
              onChange={(v) => onChange({ initial_status: v })}
            />
          </Field>
          {num("DMN · maximum output", "p_max_mw", "MW", 0)}
          <Field
            label="TML · minimum output while ON"
            param="p_min_mw"
            unit="MW"
            help={
              typeof g.p_min_mw === "number" && typeof g.p_max_mw === "number" && g.p_max_mw > 0
                ? `${fmt((100 * g.p_min_mw) / g.p_max_mw)} % of DMN`
                : undefined
            }
          >
            <NumInput value={g.p_min_mw} min={0} max={g.p_max_mw ?? undefined} onChange={(v) => onChange({ p_min_mw: v })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {num("Ramp up", "ramp_up_mw_per_min", "MW/m", 0)}
            {num("Ramp down", "ramp_down_mw_per_min", "MW/m", 0)}
            {num("Min UP", "min_up_time_hours", "hours", 0)}
            {num("Min DOWN", "min_down_time_hours", "hours", 0)}
          </div>
        </div>
        <div className="flex flex-col gap-4 border-t border-gray-alpha-400 p-5 sm:border-t-0">
          <SubLabel>Commercial</SubLabel>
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
          {method === "points" ? (
            <PiecewisePoints id={g.id.trim()} points={points} />
          ) : method === "fit" ? (
            <FittedCoefficients id={g.id.trim()} points={points} />
          ) : (
            <>
              <Field label="α · quadratic" unit="$/MW²h" param="alpha_cost_per_mw2h">
                <NumInput value={g.alpha_cost_per_mw2h} disabled={!g.cost_type} onChange={(v) => onChange({ alpha_cost_per_mw2h: v })} />
              </Field>
              <Field label="β · linear" unit="$/MWh" param="beta_cost_per_mwh">
                <NumInput value={g.beta_cost_per_mwh} disabled={!g.cost_type} onChange={(v) => onChange({ beta_cost_per_mwh: v })} />
              </Field>
              <Field label="γ · no-load cost" unit="$/h" param="gamma_cost_per_h">
                <NumInput value={g.gamma_cost_per_h} disabled={!g.cost_type} onChange={(v) => onChange({ gamma_cost_per_h: v })} />
              </Field>
            </>
          )}
          {method !== "points" && method !== "" && (
            <p className="-mt-1 text-label-12 text-gray-900">The model linearizes this quadratic cost into {segments} segments.</p>
          )}
          {/* items-end: the inputs line up even when a label wraps to two lines. */}
          <div className="grid grid-cols-2 items-end gap-3">
            {num("Capacity factor (min)", "capacity_factor_min_pct", "%", 0)}
            {num("EAF (max)", "capacity_factor_max_pct", "%", 0)}
          </div>
        </div>
      </div>
    </section>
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

// Coefficients computed by the model's fit_quadratic_coefficients_from_marginal_cost().
function FittedCoefficients({ id, points }: { id: string; points: CurvePoint[] }) {
  const own = points
    .filter((p) => p.generator_id.trim() === id && p.loading_mw !== null && p.marginal_cost_usd_per_mwh !== null)
    .map((p) => ({ loading_mw: p.loading_mw as number, marginal_cost_usd_per_mwh: p.marginal_cost_usd_per_mwh as number }));
  const key = JSON.stringify(own);
  const [state, setState] = useState<{ key: string; fit: { alpha: number; beta: number; gamma: number } | null; error: string | null }>({
    key: "",
    fit: null,
    error: null,
  });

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

  const current = state.key === key;
  const fit = current ? state.fit : null;
  const rows = [
    ["α · quadratic", "$/MW²h", "alpha"],
    ["β · linear", "$/MWh", "beta"],
    ["γ · no-load cost", "$/h", "gamma"],
  ] as const;
  return (
    <>
      {rows.map(([label, unit, k]) => (
        <Field key={k} label={label} unit={unit}>
          <span className="flex h-8 w-full items-center bg-background-200 px-2.5 text-label-13 tabular-nums text-gray-1000">
            {fit ? Number(fit[k].toPrecision(6)).toString() : "—"}
          </span>
        </Field>
      ))}
      <p className="-mt-1 text-label-12 text-gray-900">
        {own.length === 0
          ? `No marginal cost points yet for ${id || "this unit"}.`
          : current && state.error
            ? state.error
            : `Fitted by model from ${own.length} marginal cost point${own.length > 1 ? "s" : ""}; manual α, β, γ are ignored.`}
      </p>
    </>
  );
}

// Piecewise method: the engine uses this unit's marginal cost points as they are.
function PiecewisePoints({ id, points }: { id: string; points: CurvePoint[] }) {
  const own = points
    .filter((p) => p.generator_id.trim() === id && p.loading_mw !== null && p.marginal_cost_usd_per_mwh !== null)
    .sort((a, b) => (a.loading_mw as number) - (b.loading_mw as number));
  const loads = own.map((p) => p.loading_mw as number);
  const costs = own.map((p) => p.marginal_cost_usd_per_mwh as number);
  const facts = [
    ["Marginal cost points", own.length ? String(own.length) : "—"],
    ["Loading range", own.length ? `${fmt(Math.min(...loads))} – ${fmt(Math.max(...loads))} MW` : "—"],
    ["Marginal cost range", own.length ? `${fmt(Math.min(...costs))} – ${fmt(Math.max(...costs))} $/MWh` : "—"],
  ];
  return (
    <>
      <dl className="flex flex-col divide-y divide-gray-alpha-400 rounded-sm shadow-border">
        {facts.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 px-2.5 py-1.5 text-label-13">
            <dt className="text-gray-900">{label}</dt>
            <dd className="font-medium tabular-nums text-gray-1000">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-1 text-label-12 text-gray-900">
        {own.length === 0
          ? `Add marginal cost points for ${id || "this unit"} in the table below.`
          : own.length === 1
            ? "One point: the model uses it as a constant marginal cost; α, β, γ are not used."
            : "The model uses these points directly as the cost curve; α, β, γ are not used."}
      </p>
    </>
  );
}
