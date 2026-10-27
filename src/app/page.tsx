"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useAppState } from "@/components/app-state";
import { CATEGORICAL, PfChart, SERIES, type Series } from "@/components/pf-chart";
import { Card, EmptyState, Field, Notice, PageHeader, Section, Select, Stat } from "@/components/ui";
import { errorText, type ResultSet, type RunResults } from "@/lib/api";
import { loadResults, useRunList } from "@/lib/cloud";
import { fmtOrDash } from "@/lib/model";

export default function ResultsPage() {
  const { selectedRunId, setSelectedRunId, activeRun } = useAppState();
  const { entries, localError, cloudError } = useRunList(`${activeRun?.status}-${activeRun?.cloud_status}`);
  const [results, setResults] = useState<{
    id: string;
    data: RunResults | null;
    source: "local" | "cloud" | null;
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
        crumb="Results"
        title="Run results"
        description="Every number on this page comes from the model's run output (summary.csv, dispatch.csv). Before a run, values show as —."
      />
      {listError && <Notice tone="error">{listError}</Notice>}
      {current?.error && <Notice tone="error">{current.error}</Notice>}
      <Section
        title="Summary"
        description={
          current?.source ? `Read from ${current.source === "cloud" ? "Supabase" : "the local work folder"}.` : undefined
        }
        aside={
          doneRuns.length > 0 ? (
            <div className="w-72 max-w-full">
              <Select
                ariaLabel="Select run"
                value={runId ?? ""}
                options={doneRuns.map((r) => ({ value: r.run_id, label: `${r.run_id}${r.local ? "" : " · cloud"}` }))}
                onChange={(v) => setSelectedRunId(v)}
              />
            </div>
          ) : (
            <span className="text-label-13 text-gray-900">No finished runs yet</span>
          )
        }
      />
      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Optimal BESS power" value={fmtOrDash(s.bess_power_capacity_opt_mw)} unit="MW" note="bess_power_capacity_opt_mw" />
        <Stat label="Optimal BESS energy" value={fmtOrDash(s.bess_energy_capacity_opt_mwh)} unit="MWh" note="bess_energy_capacity_opt_mwh" />
        <Stat
          label="Total system cost"
          value={fmtOrDash(s.total_cost_including_gamma_per_modeled_year)}
          unit="USD/yr"
          note="Including γ, per modeled year"
        />
        <Stat label="Unserved load" value={fmtOrDash(s.load_shedding_energy_mwh)} unit="MWh" note="load_shedding_energy_mwh" />
      </section>

      {base ? (
        <>
          <DispatchChart base={base} runId={runId} />
          {current?.data?.technical_comparison?.length ? (
            <ComparisonTable
              title="Technical comparison"
              description="Per unit, as computed by the model (pln_dispatch.comparison). One column per case."
              rows={current.data.technical_comparison}
              groupBy="Asset"
            />
          ) : null}
          {current?.data?.cost_comparison?.length ? (
            <ComparisonTable
              title="Cost comparison"
              description="Annualized system costs, LCOE and BESS cost breakdown. One column per case."
              rows={current.data.cost_comparison}
            />
          ) : null}
          <ResultTable table={base.table} />
          {current?.data && current.data.sensitivity.length > 0 && <SensitivityTable data={current.data} />}
        </>
      ) : (
        <EmptyState
          title="Dispatch & result tables"
          action={
            <Link href="/solver" className="inline-flex h-8 items-center rounded-sm bg-background-100 px-3 text-button-14 shadow-border hover:bg-gray-100">
              Go to Run model
            </Link>
          }
        >
          Active power per unit, net BESS, SOC, and the input/output/cost tables appear here once a model run has finished.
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
        empty={view ? undefined : "No run results yet."}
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
          middle: `Chart: Dispatch · ${runId ?? "—"}`,
          right: "Source: dispatch.csv",
        }}
      />
    </div>
  );
}

// Comparison tables from the backend: Item, Unit and one pre-formatted column per case
// (Base, then each sensitivity scenario); the technical table is grouped by Asset.
function ComparisonTable({
  title,
  description,
  rows,
  groupBy,
}: {
  title: string;
  description: string;
  rows: Record<string, unknown>[];
  groupBy?: string;
}) {
  const fixed = new Set(["Asset", "Item", "Unit"]);
  const cases = Object.keys(rows[0]).filter((k) => !fixed.has(k));
  const groups = groupBy
    ? [...new Set(rows.map((r) => String(r[groupBy] ?? "")))].map((g) => ({ name: g, rows: rows.filter((r) => String(r[groupBy] ?? "") === g) }))
    : [{ name: "", rows }];
  return (
    <Card title={title} description={description} bodyClassName="p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-label-13">
          <thead className="bg-background-200 text-gray-900">
            <tr>
              <th className="px-5 py-2 text-left font-medium">Item</th>
              <th className="px-5 py-2 text-left font-medium">Unit</th>
              {cases.map((c) => (
                <th key={c} className="px-5 py-2 text-right font-medium text-gray-1000">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.name}>
                {g.name && (
                  <tr className="border-t border-gray-alpha-400 bg-background-200">
                    <th colSpan={2 + cases.length} className="px-5 py-1.5 text-left text-heading-14 text-gray-1000">
                      {g.name}
                    </th>
                  </tr>
                )}
                {g.rows.map((r, i) => (
                  <tr key={i} className="border-t border-gray-alpha-400">
                    <td className="px-5 py-2">{String(r.Item ?? "")}</td>
                    <td className="px-5 py-2 text-gray-900">{String(r.Unit ?? "")}</td>
                    {cases.map((c) => (
                      <td key={c} className="px-5 py-2 text-right tabular-nums">
                        {r[c] === null || r[c] === undefined || r[c] === "" ? "—" : String(r[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ResultTable({ table }: { table: ResultSet["table"] }) {
  const groups = ["Run", "Input", "Output", "Cost"].map((c) => ({ c, rows: table.filter((r) => r.Category === c) }));
  return (
    <Card title="Optimization results" description="build_user_friendly_result_table() from the model" bodyClassName="p-0">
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
    <Card title="Sensitivity results" description="summary.csv per scenario (sensitivity_runs/)" bodyClassName="p-0">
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
