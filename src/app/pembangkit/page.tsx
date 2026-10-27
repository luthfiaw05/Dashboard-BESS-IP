"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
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
  Select,
  SourceBadge,
  SubLabel,
} from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { EMPTY_GENERATOR, fmt, type CurvePoint, type GeneratorRow, type Num } from "@/lib/model";
import { applyCurves, applyGenerators, useTemplates } from "@/lib/templates";

const cell =
  "h-8 w-full min-w-[84px] rounded-sm bg-transparent px-2 text-label-13 tabular-nums outline-none hover:bg-gray-100 focus-visible:bg-background-100 focus-visible:shadow-focus";

export default function GeneratorsPage() {
  const { form, update } = useAppState();
  const { data: templates, error } = useTemplates();
  const [templatePath, setTemplatePath] = useState("");

  const setRow = (i: number, patch: Partial<GeneratorRow>) =>
    update((f) => ({ ...f, generators: f.generators.map((g, j) => (j === i ? { ...g, ...patch } : g)) }));
  const setPoint = (i: number, patch: Partial<CurvePoint>) =>
    update((f) => ({ ...f, cost_curves: f.cost_curves.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const addUnit = () => update((f) => ({ ...f, generators: [...f.generators, { ...EMPTY_GENERATOR }] }));

  return (
    <>
      <PageHeader
        crumb="Pembangkit"
        title="Pembangkit & biaya"
        description="Batas operasi setiap unit dan biaya pembangkitannya: C(P) = α·P² + β·P + γ per jam."
        actions={
          <>
            <div className="w-64 max-w-full">
              <Select
                ariaLabel="Template pembangkit dari file model"
                placeholder="Template dari file model…"
                value={templatePath}
                options={(templates?.generators ?? []).map((t) => ({ value: t.path, label: t.path }))}
                onChange={setTemplatePath}
              />
            </div>
            <Button
              disabled={!templatePath || !templates}
              onClick={() => {
                const t = templates?.generators.find((g) => g.path === templatePath);
                if (t) update((f) => applyGenerators(f, t));
              }}
            >
              Muat template
            </Button>
          </>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <Section
        title="Parameter pembangkit"
        description="Ramp kosong = tanpa batas ramp. Min ON/OFF kosong diisi 24 jam oleh model."
        aside={
          <div className="flex items-center gap-3">
            <SourceBadge path={form.sources.generators} />
            <Button size="sm" onClick={addUnit}>
              <Plus size={14} aria-hidden />
              Tambah unit
            </Button>
          </div>
        }
      />

      {form.generators.length === 0 ? (
        <EmptyState title="Belum ada unit pembangkit">Muat template dari file model di kanan atas, atau tambah unit secara manual.</EmptyState>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {form.generators.map((g, i) => (
            <GeneratorCard
              key={i}
              g={g}
              points={form.cost_curves}
              onChange={(patch) => setRow(i, patch)}
              onRemove={() => update((f) => ({ ...f, generators: f.generators.filter((_, j) => j !== i) }))}
            />
          ))}
        </div>
      )}

      <Card
        title="Titik biaya marginal"
        description="Dipakai unit dengan jenis biaya 'Kurva MC'. Model mengubah titik-titik ini menjadi koefisien kuadratik (γ = 0)."
        aside={
          <div className="flex flex-wrap items-center gap-3">
            <SourceBadge path={form.sources.curves} />
            <Button size="sm" disabled={!templates} onClick={() => templates && update((f) => applyCurves(f, templates))}>
              Muat dari file model
            </Button>
            <Button
              size="sm"
              variant="tertiary"
              onClick={() =>
                update((f) => ({ ...f, cost_curves: [...f.cost_curves, { generator_id: "", loading_mw: null, marginal_cost_usd_per_mwh: null }] }))
              }
            >
              <Plus size={14} aria-hidden />
              Tambah titik
            </Button>
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-label-13">
            <thead className="bg-background-200 text-gray-900">
              <tr>
                {[
                  ["Nama unit", "generator_id", ""],
                  ["Pembebanan", "loading_mw", "MW"],
                  ["Biaya marginal", "marginal_cost_usd_per_mwh", "$/MWh"],
                ].map(([label, key, unit]) => (
                  <th key={key} className="px-4 py-2 text-left font-medium" title={key}>
                    {label}
                    {unit && <span className="ml-1 font-normal text-gray-700">{unit}</span>}
                  </th>
                ))}
                <th aria-label="Hapus" />
              </tr>
            </thead>
            <tbody>
              {form.cost_curves.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-copy-13 text-gray-900">
                    Belum ada titik biaya marginal.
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
                    <IconRemove label="Hapus titik" onClick={() => update((f) => ({ ...f, cost_curves: f.cost_curves.filter((_, j) => j !== i) }))} />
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

function GeneratorCard({
  g,
  points,
  onChange,
  onRemove,
}: {
  g: GeneratorRow;
  points: CurvePoint[];
  onChange: (patch: Partial<GeneratorRow>) => void;
  onRemove: () => void;
}) {
  const off = !g.active;
  const num = (label: string, key: keyof GeneratorRow, unit: string, min?: number) => (
    <Field label={label} param={key} unit={unit}>
      <NumInput value={g[key] as Num} min={min} onChange={(v) => onChange({ [key]: v })} />
    </Field>
  );

  return (
    <section className="overflow-hidden rounded-md border border-gray-alpha-400 bg-background-100">
      <div className="flex items-center gap-3 border-b border-gray-alpha-400 px-5 py-3">
        <input
          aria-label="Nama unit"
          title="id"
          placeholder="Nama unit"
          className="h-8 min-w-0 flex-1 rounded-sm bg-transparent px-2 -ml-2 text-heading-16 outline-none placeholder:font-normal placeholder:text-gray-700 hover:bg-gray-100 focus-visible:bg-background-100 focus-visible:shadow-focus"
          value={g.id}
          onChange={(e) => onChange({ id: e.target.value })}
        />
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-label-13" title="active">
          <input type="checkbox" className="size-4 accent-blue-700" checked={g.active} onChange={(e) => onChange({ active: e.target.checked })} />
          Aktif
        </label>
        <IconRemove label={`Hapus ${g.id || "unit"}`} onClick={onRemove} />
      </div>
      <div className={`grid sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
        <div className="flex flex-col gap-4 p-5 sm:border-r sm:border-gray-alpha-400">
          <SubLabel>Teknis</SubLabel>
          <Field label="Status awal" param="initial_status">
            <Segmented
              full
              ariaLabel="Status awal"
              value={g.initial_status}
              options={[
                { value: "Optimize", label: "Bebas", title: "Dioptimasi model" },
                { value: "On", label: "ON" },
                { value: "Off", label: "OFF" },
              ]}
              onChange={(v) => onChange({ initial_status: v })}
            />
          </Field>
          {num("Pmax", "p_max_mw", "MW", 0)}
          {num("Pmin", "p_min_pct", "% Pmax", 0)}
          <div className="grid grid-cols-2 gap-3">
            {num("Ramp naik", "ramp_up_mw_per_min", "MW/m", 0)}
            {num("Ramp turun", "ramp_down_mw_per_min", "MW/m", 0)}
            {num("Min ON", "min_up_time_hours", "jam", 0)}
            {num("Min OFF", "min_down_time_hours", "jam", 0)}
          </div>
        </div>
        <div className="flex flex-col gap-4 border-t border-gray-alpha-400 p-5 sm:border-t-0">
          <SubLabel>Komersial</SubLabel>
          <Field label="Jenis biaya" param="cost_type">
            <Segmented
              full
              ariaLabel="Jenis biaya"
              value={g.cost_type}
              options={[
                { value: "quadratic", label: "Kuadratik", title: "Isi α, β, γ manual" },
                { value: "piecewise", label: "Kurva MC", title: "Dihitung dari titik biaya marginal" },
              ]}
              onChange={(v) => onChange({ cost_type: v })}
            />
          </Field>
          {g.cost_type === "piecewise" ? (
            <FittedCoefficients id={g.id.trim()} points={points} />
          ) : (
            <>
              <Field label="α · kuadratik" unit="$/MW²h" param="alpha_cost_per_mw2h">
                <NumInput value={g.alpha_cost_per_mw2h} min={0} disabled={!g.cost_type} onChange={(v) => onChange({ alpha_cost_per_mw2h: v })} />
              </Field>
              <Field label="β · linear" unit="$/MWh" param="beta_cost_per_mwh">
                <NumInput value={g.beta_cost_per_mwh} disabled={!g.cost_type} onChange={(v) => onChange({ beta_cost_per_mwh: v })} />
              </Field>
              <Field label="γ · tetap saat ON" unit="$/h" param="gamma_cost_per_h">
                <NumInput value={g.gamma_cost_per_h} disabled={!g.cost_type} onChange={(v) => onChange({ gamma_cost_per_h: v })} />
              </Field>
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            {num("CF min", "capacity_factor_min_pct", "%", 0)}
            {num("CF maks", "capacity_factor_max_pct", "%", 0)}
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
    ["α · kuadratik", "$/MW²h", "alpha"],
    ["β · linear", "$/MWh", "beta"],
    ["γ · tetap saat ON", "$/h", "gamma"],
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
          ? `Belum ada titik biaya marginal untuk ${id || "unit ini"}.`
          : current && state.error
            ? state.error
            : fit && fit.alpha < 0
              ? `α negatif (${fmt(fit.alpha)}) membutuhkan optimizer non-konveks Gurobi.`
              : `Dihitung model dari ${own.length} titik biaya marginal.`}
      </p>
    </>
  );
}
