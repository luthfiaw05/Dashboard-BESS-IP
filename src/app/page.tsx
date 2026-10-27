"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAppState } from "@/components/app-state";
import { CATEGORICAL, PfChart, SERIES, type Series } from "@/components/pf-chart";
import { Card, EmptyState, Field, Notice, PageHeader, Section, Select, Stat } from "@/components/ui";
import { errorText, type ResultSet, type RunResults } from "@/lib/api";
import { loadResults, useRunList } from "@/lib/cloud";
import { fmtOrDash } from "@/lib/model";

export default function ResultsPage() {
  const { selectedRunId, setSelectedRunId, activeRun, cloudSave } = useAppState();
  const { entries, localError, cloudError } = useRunList(`${activeRun?.status}-${cloudSave?.status}`);
  const [results, setResults] = useState<{
    id: string;
    data: RunResults | null;
    source: "lokal" | "cloud" | null;
    error: string | null;
  } | null>(null);

  const doneRuns = (entries ?? []).filter((r) => r.status === "done");
  const runId = selectedRunId ?? doneRuns[0]?.run_id ?? null;

  useEffect(() => {
    if (!runId) return;
    let cancelled = false;
    loadResults(runId)
      .then(({ data, source }) => !cancelled && setResults({ id: runId, data, source, error: null }))
      .catch((e) => !cancelled && setResults({ id: runId, data: null, source: null, error: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [runId]);

  const listError = localError ?? cloudError;
  const current = results && results.id === runId ? results : null;
  const base = current?.data?.base ?? null;
  const s = base?.summary ?? {};

  return (
    <>
      <PageHeader
        crumb="Hasil"
        run={false}
        title="Hasil run"
        description="Semua angka di halaman ini dibaca dari file output run model (summary.csv, dispatch.csv). Sebelum ada run, nilai ditampilkan sebagai —."
        actions={
          doneRuns.length > 0 && (
            <div className="w-72 max-w-full">
              <Select
                ariaLabel="Pilih run"
                value={runId ?? ""}
                options={doneRuns.map((r) => ({ value: r.run_id, label: `${r.run_id}${r.local ? "" : " · cloud"}` }))}
                onChange={(v) => setSelectedRunId(v)}
              />
            </div>
          )
        }
      />
      {listError && <Notice tone="error">{listError}</Notice>}
      {current?.error && <Notice tone="error">{current.error}</Notice>}
      <Section
        title="Ringkasan"
        aside={
          <span className="text-label-13 text-gray-900">
            Run aktif: {runId ? <code className="text-blue-900">{runId}</code> : "—"}
            {current?.source && <> · dibaca dari {current.source === "cloud" ? "Supabase" : "folder runs lokal"}</>}
          </span>
        }
      />
      <section aria-label="Ringkasan" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Daya BESS optimal" value={fmtOrDash(s.bess_power_capacity_opt_mw)} unit="MW" note="bess_power_capacity_opt_mw" />
        <Stat label="Energi BESS optimal" value={fmtOrDash(s.bess_energy_capacity_opt_mwh)} unit="MWh" note="bess_energy_capacity_opt_mwh" />
        <Stat
          label="Biaya total sistem"
          value={fmtOrDash(s.total_cost_including_gamma_per_modeled_year)}
          unit="USD/th"
          note="Termasuk γ, per tahun model"
        />
        <Stat label="Beban tak terlayani" value={fmtOrDash(s.load_shedding_energy_mwh)} unit="MWh" note="load_shedding_energy_mwh" />
      </section>

      {base ? (
        <>
          <DispatchChart base={base} runId={runId} />
          <ResultTable table={base.table} />
          {current?.data && current.data.sensitivity.length > 0 && <SensitivityTable data={current.data} />}
        </>
      ) : (
        <EmptyState
          title="Dispatch & tabel hasil"
          action={
            <Link href="/solver" className="inline-flex h-8 items-center rounded-sm bg-background-100 px-3 text-button-14 shadow-border hover:bg-gray-100">
              Ke halaman Jalankan model
            </Link>
          }
        >
          Grafik daya aktif per unit, net BESS, SOC, dan tabel input/output/biaya tampil di sini setelah run model selesai.
        </EmptyState>
      )}
    </>
  );
}

function DispatchChart({ base, runId }: { base: ResultSet | null; runId: string | null }) {
  const days = useMemo(() => [...new Set(base?.dispatch.timestamp.map((t) => t.slice(0, 10)) ?? [])], [base]);
  const [window, setWindow] = useState<string>("");
  const selected = days.includes(window) ? window : (days[0] ?? "");
  const showAll = window === "all";

  const view = useMemo(() => {
    if (!base) return null;
    const ts = base.dispatch.timestamp;
    const idx = ts.map((t, i) => i).filter((i) => showAll || ts[i].startsWith(selected));
    if (!idx.length) return null;
    const t0 = new Date(ts[idx[0]].replace(" ", "T")).getTime();
    const x = idx.map((i) => (new Date(ts[i].replace(" ", "T")).getTime() - t0) / 3_600_000);
    const col = (name: string) => idx.map((i) => base.dispatch.columns[name]?.[i] ?? 0);
    const params = base.run_parameters as { generators?: { id: string }[]; solar_pv?: { id: string } | null };
    const ids = [...(params.generators ?? []).map((g) => g.id), ...(params.solar_pv ? [params.solar_pv.id] : [])];
    const power: Series[] = [{ key: "load", label: "load_mw", color: SERIES.ink, values: col("load_mw"), dashed: true }];
    ids.forEach((id, i) => {
      if (base.dispatch.columns[`${id}_mw`]) power.push({ key: id, label: `${id}_mw`, color: CATEGORICAL[i % 8], values: col(`${id}_mw`) });
    });
    const hasBess = (base.dispatch.columns.bess_charge_mw ?? []).some((v) => v) || (base.dispatch.columns.bess_discharge_mw ?? []).some((v) => v);
    if (hasBess) {
      const dis = col("bess_discharge_mw");
      const ch = col("bess_charge_mw");
      power.push({ key: "bess", label: "bess_discharge_mw − bess_charge_mw", color: CATEGORICAL[ids.length % 8], values: dis.map((d, i) => d - ch[i]) });
    }
    if (col("load_shedding_mw").some((v) => v > 1e-8))
      power.push({ key: "shed", label: "load_shedding_mw", color: CATEGORICAL[(ids.length + 1) % 8], values: col("load_shedding_mw") });
    return { x, power, soc: col("bess_soc_mwh"), hasBess, start: ts[idx[0]], end: ts[idx[idx.length - 1]] };
  }, [base, selected, showAll]);

  return (
    <div className="flex flex-col gap-3">
      {days.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <Field label="Dispatch day">
              <Select
                value={showAll ? "all" : selected}
                options={[{ value: "all", label: "Seluruh horizon" }, ...days.map((d) => ({ value: d, label: d }))]}
                onChange={setWindow}
              />
            </Field>
          </div>
        </div>
      )}
      <PfChart
        title="Dispatch"
        description={view ? `${view.start} – ${view.end} · dispatch.csv` : "dispatch.csv"}
        x={view?.x ?? []}
        xLabel="t"
        xUnit="h"
        plotHeight={300}
        empty={view ? undefined : "Belum ada hasil run."}
        plots={[
          {
            title: "Active power",
            unit: "MW",
            series: view?.power ?? [{ key: "load", label: "load_mw", color: SERIES.ink, values: [], dashed: true }],
          },
          ...(view === null || view.hasBess
            ? [
                {
                  title: "BESS state of charge",
                  unit: "MWh",
                  yMin: 0,
                  series: [{ key: "soc", label: "bess_soc_mwh", color: CATEGORICAL[2], values: view?.soc ?? [] }],
                },
              ]
            : []),
        ]}
        titleBlock={{
          left: "BESS IP · PLN Indonesia Power × UP2M",
          middle: `Grafik: Dispatch · ${runId ?? "—"}`,
          right: "Sumber: dispatch.csv",
        }}
      />
    </div>
  );
}

function ResultTable({ table }: { table: ResultSet["table"] }) {
  const groups = ["Run", "Input", "Output", "Cost"].map((c) => ({ c, rows: table.filter((r) => r.Category === c) }));
  return (
    <Card title="Optimization results" description="build_user_friendly_result_table() dari model" bodyClassName="p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-label-13">
          <tbody>
            {groups.map(({ c, rows }) =>
              rows.length ? (
                <GroupRows key={c} title={c} rows={rows} />
              ) : null,
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function GroupRows({ title, rows }: { title: string; rows: ResultSet["table"] }) {
  return (
    <>
      <tr className="bg-background-200">
        <th colSpan={3} className="px-5 py-2 text-left text-heading-14 text-gray-900">
          {title}
        </th>
      </tr>
      {rows.map((r, i) => (
        <tr key={i} className="border-t border-gray-alpha-400">
          <td className="px-5 py-2">{r.Item}</td>
          <td className="px-5 py-2 text-right tabular-nums">{r.Value}</td>
          <td className="w-40 px-5 py-2 text-gray-900">{r.Unit}</td>
        </tr>
      ))}
    </>
  );
}

const SENS_METRICS: [string, string, string][] = [
  ["bess_power_capacity_opt_mw", "BESS power capacity (opt)", "MW"],
  ["bess_energy_capacity_opt_mwh", "BESS energy capacity (opt)", "MWh"],
  ["generator_energy_cost_per_modeled_year", "Generator energy cost", "USD"],
  ["total_cost_including_gamma_per_modeled_year", "Total cost incl. gamma", "USD"],
  ["load_shedding_energy_mwh", "Unserved load", "MWh"],
  ["termination_condition", "Termination condition", ""],
];

function SensitivityTable({ data }: { data: RunResults }) {
  const cols = [{ name: "Base", summary: data.base.summary, error: null as string | null }].concat(
    data.sensitivity.map((s) => ({
      name: String(s.meta.name),
      summary: s.results?.summary ?? {},
      error: s.results ? null : String(s.meta.error ?? s.meta.termination ?? "failed"),
    })),
  );
  return (
    <Card title="Sensitivity results" description="summary.csv per skenario (sensitivity_runs/)" bodyClassName="p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-label-13">
          <thead className="bg-background-200 text-gray-900">
            <tr>
              <th className="px-5 py-2 text-left font-medium">Metric</th>
              {cols.map((c) => (
                <th key={c.name} className="px-5 py-2 text-right font-medium text-gray-1000">
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SENS_METRICS.map(([key, label, unit]) => (
              <tr key={key} className="border-t border-gray-alpha-400">
                <td className="px-5 py-2">
                  {label}
                  {unit && <span className="text-gray-900"> [{unit}]</span>}
                  <code className="block text-[10px] text-gray-900">{key}</code>
                </td>
                {cols.map((c) => (
                  <td key={c.name} className="px-5 py-2 text-right tabular-nums">
                    {c.error ? <span className="text-red-900">{c.error}</span> : key === "termination_condition" ? String(c.summary[key] ?? "—") : fmtOrDash(c.summary[key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
