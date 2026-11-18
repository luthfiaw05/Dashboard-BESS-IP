"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { DispatchMixChart, typicalDayLabel } from "@/components/dispatch-mix-chart";
import { Card, EmptyState, Notice, PageHeader, Section, Select, Stat } from "@/components/ui";
import { errorText, type ResultSet, type RunResults } from "@/lib/api";
import { loadResults, useRunList } from "@/lib/cloud";
import { fmtOrDash } from "@/lib/model";

export default function ResultsPage() {
  const { selectedRunId, setSelectedRunId, queuedRun } = useAppState();
  const { entries, localError, cloudError } = useRunList(`${queuedRun?.id}-${queuedRun?.status}`);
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
        description="Outputs of the selected run."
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
          <DispatchMixChart
            runId={runId}
            scenarios={[
              { name: "Base", result: base },
              ...(current?.data?.sensitivity ?? [])
                .filter((s) => s.results)
                .map((s) => ({ name: String(s.meta.name), result: s.results as ResultSet })),
            ]}
          />
          {current?.data?.technical_comparison?.length ? (
            <ComparisonTable
              title="Technical comparison"
              description="Per unit, one column per case."
              rows={current.data.technical_comparison}
              groupBy="Asset"
              runId={runId}
            />
          ) : null}
          {current?.data?.cost_comparison?.length ? (
            <ComparisonTable
              title="Cost comparison"
              description="Annual costs, LCOE and BESS costs, one column per case."
              rows={current.data.cost_comparison}
              runId={runId}
            />
          ) : null}
          <ResultTable table={base.table} typical={typicalDayLabel(base)} />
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

// Comparison tables from the backend: Item, Unit and one pre-formatted column per case
// (Base, then each sensitivity scenario); the technical table is grouped by Asset.
function ComparisonTable({
  title,
  description,
  rows,
  groupBy,
  runId,
}: {
  title: string;
  description: string;
  rows: Record<string, unknown>[];
  groupBy?: string;
  runId?: string | null;
}) {
  const fixed = new Set(["Asset", "Item", "Unit"]);
  const cases = Object.keys(rows[0]).filter((k) => !fixed.has(k));
  const groups = groupBy
    ? [...new Set(rows.map((r) => String(r[groupBy] ?? "")))].map((g) => ({ name: g, rows: rows.filter((r) => String(r[groupBy] ?? "") === g) }))
    : [{ name: "", rows }];
  // Same rows and columns as the table (asset column first when grouped), values as the model wrote them.
  const exportCsv = () => {
    const q = (v: unknown) => (v === null || v === undefined ? "" : `"${String(v).replace(/"/g, '""')}"`);
    const head = [...(groupBy ? [groupBy] : []), "Item", "Unit", ...cases];
    const lines = [head.map(q).join(",")];
    for (const r of rows) lines.push(head.map((k) => q(r[k])).join(","));
    // BOM so Excel opens the units (µ, °, …) correctly.
    const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    const name = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}${runId ? `_${runId}` : ""}_${stamp}.csv`;
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <Card
      title={title}
      description={description}
      bodyClassName="p-0"
      aside={
        <button
          type="button"
          onClick={exportCsv}
          title={`Download ${title.toLowerCase()} as CSV`}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-label-13 text-gray-900 shadow-border transition-colors hover:bg-gray-100 hover:text-gray-1000"
        >
          <Download size={14} aria-hidden />
          CSV
        </button>
      }
    >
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

function ResultTable({ table, typical }: { table: ResultSet["table"]; typical: string | null }) {
  // A typical-day run is stamped 1 Jan 2000 by the model; show the clock times only.
  const shown = typical
    ? table.map((r) =>
        r.Item === "Simulation period"
          ? { ...r, Value: `${typical}, ${r.Value.replace(/\d{2} \w{3} \d{4} /g, "")}` }
          : r,
      )
    : table;
  const groups = ["Run", "Input", "Output", "Cost"].map((c) => ({ c, rows: shown.filter((r) => r.Category === c) }));
  return (
    <Card title="Optimization results" description="Key inputs and outputs of the base case." bodyClassName="p-0">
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
    <Card title="Sensitivity results" description="Key outputs per scenario." bodyClassName="p-0">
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
