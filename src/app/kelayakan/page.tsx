"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Download, RotateCcw, Target, Upload, X } from "lucide-react";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Button, Card, Field, Notice, NumInput, PageHeader, Segmented, Switch } from "@/components/ui";
import { XErr, type Scalar } from "@/lib/excel/engine";
import { englishLabel, englishUnit } from "@/lib/feasibility-labels";
import {
  INPUT_SHEET,
  applyCfCap,
  applyRunCase,
  getInput,
  setInput as setWorkbookInput,
  serviceTariffs,
  summaryValue,
  tariffForIrr,
  openFeasibilityWorkbook,
  summaryRow,
  yearRows,
  yearValues,
  type FeasibilityModel,
  type InputField,
  type InputRow,
  type CfCap,
  type Scenario,
} from "@/lib/feasibility-workbook";
import { clearSelection, readSelection, type FeasibilitySelection } from "@/lib/feasibility-selection";
import { fmt } from "@/lib/model";

// Financial feasibility of the BESS per scenario, computed by the project's own workbook:
// every formula of the .xlsx runs in the browser (src/lib/excel), so changing an input here
// gives the result Excel would give. Nothing is uploaded or stored on a server.

const PROJECT_WORKBOOK = "Analisis Kelayakan BESS IP (16 November 2026).xlsx";
const STORAGE_PREFIX = "bess-feasibility-v2:";
const SCENARIO_COLORS = [SERIES.blue, SERIES.orange, SERIES.aqua, SERIES.ink];

// Cash-flow rows shown by default (labels as in the scenario sheets).
const KEY_ROWS = new Set([
  "ENERGY SOLD",
  "TOTAL REVENUE",
  "TOTAL INVESTMENT BESS",
  "TOTAL ENERGY COST",
  "INCOME TAX (PPH)",
  "NET CASHFLOW",
  "NET CASHFLOW KUMULATIF",
  // 16 Nov 2026 layout (3_Financial Model BESS)
  "ENERGY SALES IMPROVEMENT (PENINGKATAN PRODUKSI RATA-RATA)",
  "TOTAL ADDITIONAL REVENUE (TOTAL TAMBAHAN PENDAPATAN)",
  "TOTAL COST BESS",
  "TOTAL ADDITIONAL FUEL COST (TOTAL BIAYA TAMBAHAN BAHAN BAKAR)",
  "CASH FLOW EBITDA",
]);

type Overrides = Record<string, Scalar>;

export default function FeasibilityPage() {
  const [model, setModel] = useState<FeasibilityModel | null>(null);
  const [overrides, setOverrides] = useState<Overrides>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState("");
  const [tableScenario, setTableScenario] = useState(0);
  const [allRows, setAllRows] = useState(false);
  const [fullSummary, setFullSummary] = useState(false);
  const [selection, setSelection] = useState<FeasibilitySelection | null>(null);
  const [activeCase, setActiveCase] = useState<number | null>(null);

  // Cases sent from Run results (technically feasible only), read once on open.
  useEffect(() => {
    queueMicrotask(() => {
      const sel = readSelection();
      setSelection(sel);
      setActiveCase(sel?.cases.length ? 0 : null);
    });
  }, []);

  async function open(name: string, buffer: ArrayBuffer) {
    setBusy(true);
    setError(null);
    try {
      const m = await openFeasibilityWorkbook(buffer, name);
      let saved: Overrides = {};
      try {
        saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + name) ?? "{}");
      } catch {}
      // Saved values equal to the workbook's are not changes.
      for (const [addr, v] of Object.entries(saved)) if (sameValue(getInput(m, addr), v)) delete saved[addr];
      setModel(m);
      setOverrides(saved);
      setSection(m.inputs.find((r) => r.kind === "section")?.no ?? "");
    } catch (e) {
      setError(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function loadProject() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/Data/${encodeURIComponent(PROJECT_WORKBOOK)}`).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      setError(`${PROJECT_WORKBOOK} could not be loaded from the dashboard.`);
      return;
    }
    await open(PROJECT_WORKBOOK, await res.arrayBuffer());
  }

  // The project workbook opens with the page.
  useEffect(() => {
    queueMicrotask(loadProject);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!model) return;
    try {
      localStorage.setItem(STORAGE_PREFIX + model.name, JSON.stringify(overrides));
    } catch {}
  }, [model, overrides]);

  // Everything the page shows, read from the engine after applying the viewer's inputs.
  const view = useMemo(() => {
    if (!model) return null;
    const engine = model.engine;
    engine.reset();
    // The workbook's own value of each input, for "changed" marks and per-field reset.
    const original = new Map<string, Scalar>();
    for (const r of model.inputs) if (r.kind === "field" && !r.calculated) original.set(r.addr, getInput(model, r.addr));
    const cap = applyState(model, overrides, selection, activeCase);
    const input = (addr: string) => getInput(model, addr);
    const summary = (s: Scenario, row: number) => summaryValue(model, s, row);
    const scenarios = model.scenarios.map((s) => {
      const rows = yearRows(model, s.sheet);
      const cut = rows.findIndex((r) => /data grafik/i.test(r.label));
      const table = (cut < 0 ? rows : rows.slice(0, cut)).map((r) => ({ ...r, values: yearValues(model, s.sheet, r.row) }));
      const series = (label: string) => (table.find((r) => r.label.toUpperCase() === label)?.values ?? []).map(num);
      return { ...s, tariffs: serviceTariffs(model, s), table, series };
    });
    return { input, summary, scenarios, original, cap };
  }, [model, overrides, selection, activeCase]);

  const setInput = (addr: string, v: Scalar) =>
    setOverrides((o) => {
      const next = { ...o, [addr]: v };
      // Back at the workbook's value: no longer a change.
      if (view && sameValue(view.original.get(addr) ?? null, v)) delete next[addr];
      return next;
    });
  const resetInput = (addr: string) =>
    setOverrides((o) => {
      const next = { ...o };
      delete next[addr];
      return next;
    });
  const changed = Object.keys(overrides).length;

  const kpi = (pattern: RegExp) => (model ? summaryRow(model, pattern) : undefined);
  const rowNpv = kpi(/^npv/i);
  const results = [
    { label: "NPV", row: rowNpv, unit: "USD", show: (v: Scalar) => (typeof v === "number" ? money(Math.abs(v) < 0.5 ? 0 : v) : show(v, "")) },
    { label: "IRR", row: kpi(/^irr/i), unit: "%", show: (v: Scalar) => show(v, "%") },
    { label: "Discounted payback", row: kpi(/^dpp/i), unit: "years", show: (v: Scalar) => show(v, "") },
    { label: "Benefit-cost ratio", row: kpi(/^bcr/i), unit: "", show: (v: Scalar) => (typeof v === "number" ? v.toFixed(3) : show(v, "")) },
    { label: "Cost of energy (A–E)", row: kpi(/^total cost of energy \(a/i), unit: "USD/kWh", show: (v: Scalar) => show(v, "USD/kWh") },
  ];
  const resultRows = new Set(results.map((r) => r.row?.row));

  const caseResults = useMemo(() => {
    if (!model || !selection?.cases.length) return null;
    const engine = model.engine;
    const out = selection.cases.map((_, i) => {
      engine.reset();
      applyState(model, overrides, selection, i);
      return model.scenarios.map((s) => results.map((r) => (r.row ? summaryValue(model, s, r.row.row) : null)));
    });
    engine.reset();
    applyState(model, overrides, selection, activeCase);
    return out;
    // results only depends on model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, overrides, selection, activeCase, view]);
  const discountField = model?.inputs.find((r): r is InputField => r.kind === "field" && /discount rate/i.test(r.label));
  const discount = view && discountField ? num(view.input(discountField.addr)) : Number.NaN;

  const sections = model?.inputs.filter((r): r is Extract<InputRow, { kind: "section" }> => r.kind === "section") ?? [];
  const changedIn = (no: string) =>
    model?.inputs.filter((r) => r.kind === "field" && r.no.startsWith(`${no}.`) && r.addr in overrides).length ?? 0;
  const layout = model ? sectionLayout(model.inputs, section) : null;

  const table = view?.scenarios[tableScenario];
  const exportCsv = () => {
    if (!model || !table) return;
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [["No", "Item", "Unit", ...model.yearColumns.years.map((y) => `Year ${y}`)].join(",")];
    for (const r of table.table)
      lines.push([q(r.no), q(englishLabel(r.label)), q(englishUnit(r.unit)), ...r.values.map((v) => (v === null ? "" : q(String(v))))].join(","));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `bess_feasibility_${table.sheet.replace(/\W+/g, "_")}.csv` }).click();
    URL.revokeObjectURL(url);
  };

  const th = "px-4 py-2 font-medium whitespace-nowrap";
  const td = "px-4 py-2 whitespace-nowrap";

  return (
    <>
      <PageHeader
        crumb="Feasibility"
        title="Feasibility analysis"
        description="NPV, IRR and payback of the BESS per scenario."
      />

      {error && <Notice tone="error">{error}</Notice>}

      <Card
        title="Scenarios from run results"
        description={
          selection
            ? `Run ${selection.runId} · technically feasible cases only · BESS size${model?.layout === "v2" ? ", PCS power, target CF per plant" : ""}${selection.rtePct !== null ? " and round-trip efficiency" : ""} come from the run.`
            : "Pick technically feasible cases on Run results to compare them here."
        }
        bodyClassName={selection?.cases.length ? "p-0" : "p-5"}
        aside={
          selection && (
            <Button
              size="sm"
              onClick={() => {
                clearSelection();
                setSelection(null);
                setActiveCase(null);
              }}
            >
              <X size={14} aria-hidden />
              Clear
            </Button>
          )
        }
      >
        {selection?.cases.length && model && caseResults ? (
          <div className="overflow-x-auto">
            <table className="w-full text-label-13 tabular-nums">
              <thead className="bg-background-200 text-gray-900">
                <tr>
                  <th rowSpan={2} className={`${th} text-left`}>Case</th>
                  <th rowSpan={2} className={`${th} text-right`}>BESS</th>
                  {model.scenarios.map((s) => (
                    <th key={s.sheet} colSpan={results.length + 1} className={`${th} border-l border-gray-alpha-400 text-center text-gray-1000`}>
                      {englishLabel(s.name)}
                      <span className="block text-label-12 font-normal text-gray-900">{englishLabel(s.site)}</span>
                    </th>
                  ))}
                  <th rowSpan={2} className={`${th} text-right`}>Detail</th>
                </tr>
                <tr>
                  {model.scenarios.map((s) => (
                    <Fragment key={s.sheet}>
                      <th className={`${th} border-l border-gray-alpha-400 text-left`}>Status</th>
                      {results.map((r) => (
                        <th key={r.label} className={`${th} text-right`}>
                          {r.label}
                          {r.unit && <span className="ml-1 font-normal text-gray-700">{r.unit}</span>}
                        </th>
                      ))}
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selection.cases.map((c, i) => (
                  <tr key={c.name} className={`border-t border-gray-alpha-400 ${activeCase === i ? "bg-blue-100/60" : ""}`}>
                    <td className={`${td} font-medium`}>{c.name}</td>
                    <td className={`${td} text-right`}>
                      {fmt(c.energyMwh)} MWh
                      {c.powerMw !== null && <span className="block text-label-12 text-gray-900">{fmt(c.powerMw)} MW</span>}
                    </td>
                    {model.scenarios.map((s, k) => {
                      const vals = caseResults[i][k];
                      const npv = num(vals[0]);
                      const status = !Number.isFinite(npv) ? "—" : Math.abs(npv) < 0.5 ? "Break-even" : npv > 0 ? "Feasible" : "Not feasible";
                      const tone = status === "Feasible" ? "bg-green-100 text-green-900" : status === "Not feasible" ? "bg-amber-100 text-amber-900" : "bg-blue-100 text-blue-900";
                      return (
                        <Fragment key={s.sheet}>
                          <td className={`${td} border-l border-gray-alpha-400`}>
                            <span className={`rounded-full px-2 py-0.5 text-label-12 font-medium ${tone}`}>{status}</span>
                          </td>
                          {results.map((r, j) => (
                            <td key={r.label} className={`${td} text-right`}>
                              {r.show(vals[j])}
                            </td>
                          ))}
                        </Fragment>
                      );
                    })}
                    <td className={`${td} text-right`}>
                      <Button size="sm" variant={activeCase === i ? "accent" : undefined} onClick={() => setActiveCase(activeCase === i ? null : i)}>
                        {activeCase === i ? "Shown below" : "Show below"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !selection ? (
          <Link href="/" className="inline-flex h-8 items-center rounded-sm bg-background-100 px-3 text-button-14 shadow-border hover:bg-gray-100">
            Go to Run results
          </Link>
        ) : (
          <p className="text-copy-13 text-gray-900">Reading the workbook…</p>
        )}
      </Card>

      {/* 1 Results (with the workbook they come from) */}
      <Card
        title="Results"
        description={
          model ? (
            <>
              {model.name} ·{" "}
              <span className={model.check.identical === model.check.formulas ? "text-green-900" : "text-amber-900"}>
                {model.check.identical === model.check.formulas ? "✓ all " : `${model.check.identical.toLocaleString("en-US")} of `}
                {model.check.formulas.toLocaleString("en-US")} formulas match Excel
              </span>
            </>
          ) : busy ? (
            "Reading the workbook…"
          ) : (
            "No workbook loaded."
          )
        }
        bodyClassName="p-0"
        aside={
          <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-sm bg-background-100 px-3 text-[13px] text-button-14 shadow-border hover:bg-gray-100">
            <Upload size={14} aria-hidden />
            Other workbook
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (!file.name.toLowerCase().endsWith(".xlsx")) {
                  setError(`${file.name}: choose an .xlsx workbook (Excel 2007 or newer).`);
                  return;
                }
                await open(file.name, await file.arrayBuffer());
              }}
            />
          </label>
        }
      >
        {model && view ? (
          <div className="overflow-x-auto">
            <table className="w-full text-label-13 tabular-nums">
              <thead className="bg-background-200 text-gray-900">
                <tr>
                  <th className={`${th} text-left`} />
                  {view.scenarios.map((s, i) => (
                    <th key={s.sheet} className={`${th} text-right`}>
                      <span className="inline-flex items-center gap-2 text-gray-1000">
                        <span aria-hidden className="size-2.5 rounded-full" style={{ background: SCENARIO_COLORS[i] }} />
                        {englishLabel(s.name)}
                      </span>
                      <span className="block font-normal">{englishLabel(s.site)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-gray-alpha-400">
                  <td className={td}>Status</td>
                  {view.scenarios.map((s) => {
                    const npv = rowNpv ? num(view.summary(s, rowNpv.row)) : Number.NaN;
                    const status = Math.abs(npv) < 0.5 ? "Break-even" : npv > 0 ? "Feasible" : "Not feasible";
                    const tone = status === "Not feasible" ? "bg-amber-100 text-amber-900" : status === "Feasible" ? "bg-green-100 text-green-900" : "bg-blue-100 text-blue-900";
                    return (
                      <td key={s.sheet} className={`${td} text-right`}>
                        <span className={`rounded-full px-2 py-0.5 text-label-12 font-medium ${tone}`}>{status}</span>
                      </td>
                    );
                  })}
                </tr>
                {results.map((r) =>
                  r.row ? (
                    <tr key={r.label} className="border-t border-gray-alpha-400">
                      <td className={td}>
                        {r.label} {r.unit && <span className="text-gray-900">({r.unit})</span>}
                      </td>
                      {view.scenarios.map((s) => (
                        <td key={s.sheet} className={`${td} text-right text-label-14 font-medium`}>
                          {r.show(view.summary(s, r.row!.row))}
                        </td>
                      ))}
                    </tr>
                  ) : null,
                )}
                {(view.scenarios[0]?.tariffs ?? []).map((t, k) => (
                  <tr key={t.addr} className="border-t border-gray-alpha-400">
                    <td className={td}>
                      {englishLabel(t.label)} <span className="text-gray-900">({englishUnit(t.unit)})</span>
                    </td>
                    {view.scenarios.map((s) => {
                      const st = s.tariffs[k];
                      return (
                        <td key={s.sheet} className={`${td} text-right`}>
                          {st ? show(view.input(st.addr), st.unit) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {fullSummary &&
                  model.summary
                    .filter((r) => !resultRows.has(r.row))
                    .map((r) =>
                      r.heading ? (
                        <tr key={r.row} className="border-t border-gray-alpha-400 bg-background-200/60">
                          <td colSpan={1 + view.scenarios.length} className={`${td} font-medium`}>
                            {englishLabel(r.label)}
                          </td>
                        </tr>
                      ) : (
                        <tr key={r.row} className="border-t border-gray-alpha-400">
                          <td className={`${td} py-1.5`}>
                            {englishLabel(r.label)} {englishUnit(r.unit) && <span className="text-gray-900">({englishUnit(r.unit)})</span>}
                          </td>
                          {view.scenarios.map((s) => (
                            <td key={s.sheet} className={`${td} py-1.5 text-right`}>
                              {show(view.summary(s, r.row), r.unit)}
                            </td>
                          ))}
                        </tr>
                      ),
                    )}
              </tbody>
            </table>
            <div className="border-t border-gray-alpha-400 px-4 py-2">
              <button type="button" className="cursor-pointer text-label-13 text-blue-900 hover:underline" onClick={() => setFullSummary((v) => !v)}>
                {fullSummary ? "Hide details" : "Show all summary rows"}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 text-label-13 text-gray-900">{busy ? "Reading the workbook…" : "Load a workbook to see results."}</div>
        )}
      </Card>

      {model && view && (
        <TariffSolver
          model={model}
          scenarios={view.scenarios}
          input={view.input}
          discount={discount}
          onApply={(values) => setOverrides((o) => ({ ...o, ...values }))}
        />
      )}

      {model && view && (
        <>
          {/* 2 Inputs; calculated values sit read-only next to the inputs they come from */}
          {/* Not a Card: its overflow-hidden would stop the side panel from staying in view. */}
          <section className="rounded-md border border-gray-alpha-400 bg-background-100">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-alpha-400 px-5 py-4">
              <div>
                <h3 className="text-heading-16">Inputs</h3>
                <p className="mt-0.5 text-label-13 text-gray-900">
                  {changed
                    ? `${changed} value${changed === 1 ? "" : "s"} changed from the workbook (kept in this browser). Changed values are highlighted.`
                    : "Values from the workbook. Type to change; results update at once. Percentages in percent."}
                </p>
              </div>
              <Button size="sm" disabled={!changed} onClick={() => setOverrides({})}>
                <RotateCcw size={14} aria-hidden />
                Reset all
              </Button>
            </div>
            <div className="grid lg:grid-cols-[230px_minmax(0,1fr)]">
              <aside className="border-b border-gray-alpha-400 p-3 lg:border-r lg:border-b-0">
                <div data-sticky="16" className="flex flex-col gap-4 lg:sticky lg:top-4">
                  <nav aria-label="Input sections" className="flex flex-wrap gap-1 lg:flex-col">
                    {sections.map((s) => {
                      const n = changedIn(s.no);
                      const active = s.no === section;
                      return (
                        <button
                          key={s.no}
                          type="button"
                          aria-current={active}
                          onClick={() => setSection(s.no)}
                          className={`flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-label-13 transition-colors ${
                            active ? "bg-blue-100 font-medium text-blue-900" : "text-gray-1000 hover:bg-gray-100"
                          }`}
                        >
                          <span className="w-4 shrink-0 text-gray-900 tabular-nums">{s.no}</span>
                          <span className="flex-1">{englishLabel(s.label)}</span>
                          {n > 0 && <span className="rounded-full bg-blue-700 px-1.5 text-label-12 text-white tabular-nums">{n}</span>}
                        </button>
                      );
                    })}
                  </nav>
                  <div className="hidden flex-col gap-2 rounded-md bg-background-200 p-3 shadow-border lg:flex">
                    <p className="text-label-12 font-medium text-gray-900">Live result</p>
                    {view.scenarios.map((s, i) => {
                      const npv = rowNpv ? num(view.summary(s, rowNpv.row)) : Number.NaN;
                      const irr = results[1].row ? view.summary(s, results[1].row.row) : null;
                      return (
                        <div key={s.sheet} className="flex flex-col text-label-12">
                          <span className="flex items-center gap-1.5 text-gray-900">
                            <span aria-hidden className="size-2 rounded-full" style={{ background: SCENARIO_COLORS[i] }} />
                            {englishLabel(s.name)}
                          </span>
                          <span className={`text-label-14 font-medium tabular-nums ${Math.abs(npv) < 0.5 ? "" : npv > 0 ? "text-green-900" : "text-amber-900"}`}>
                            NPV {money(Math.abs(npv) < 0.5 ? 0 : npv)} USD
                          </span>
                          <span className="tabular-nums text-gray-900">
                            IRR {show(irr, "%")}
                            {typeof irr === "number" ? " %" : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </aside>
              <div className="min-w-0 p-5">
                {layout && (
                  <div className="flex flex-col gap-5">
                    {layout.loose.length > 0 && (
                      <InputTable
                        columns={["Value"]}
                        blocks={layout.loose.map((f) => ({ kind: "field" as const, label: f.label, unit: f.unit, cells: [f] }))}
                        view={view}
                        overrides={overrides}
                        onChange={setInput}
                        onReset={resetInput}
                      />
                    )}
                    {layout.blocks.length > 0 && (
                      <InputTable columns={layout.columns} blocks={layout.blocks} view={view} overrides={overrides} onChange={setInput} onReset={resetInput} />
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 3 Cash flow */}
          <PfChart
            title="Cumulative cash flow"
            description="Where a line crosses zero is the payback year."
            x={model.yearColumns.years}
            xLabel="t"
            xUnit="year"
            plotHeight={260}
            plots={[
              {
                title: "Cumulative net cash flow",
                unit: "M USD",
                series: view.scenarios.map((s, i) => ({
                  key: `cum${i}`,
                  label: englishLabel(s.name),
                  color: SCENARIO_COLORS[i],
                  values: s.series("NET CASHFLOW KUMULATIF").map((v) => v / 1e6),
                })),
              },
            ]}
            titleBlock={{ middle: "Chart: BESS feasibility cash flow", right: model.name }}
          />

          {table && (
            <Card
              title="Cash-flow table"
              description="Per year; negative values in brackets."
              bodyClassName="p-0"
              aside={
                <>
                  {view.scenarios.length > 1 && (
                    <Segmented
                      ariaLabel="Scenario"
                      value={String(tableScenario)}
                      options={view.scenarios.map((s, i) => ({ value: String(i), label: englishLabel(s.name) }))}
                      onChange={(v) => setTableScenario(Number(v))}
                    />
                  )}
                  <Button size="sm" onClick={() => setAllRows((v) => !v)}>
                    {allRows ? "Key rows" : "All rows"}
                  </Button>
                  <Button size="sm" onClick={exportCsv}>
                    <Download size={14} aria-hidden />
                    CSV
                  </Button>
                </>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-label-12 tabular-nums">
                  <thead className="bg-background-200 text-gray-900">
                    <tr>
                      <th className="sticky left-0 z-10 bg-background-200 px-4 py-2 text-left font-medium">Item</th>
                      {model.yearColumns.years.map((y) => (
                        <th key={y} className="px-3 py-2 text-right font-medium whitespace-nowrap">
                          {y}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.table
                      .filter((r) => allRows || KEY_ROWS.has(r.label.toUpperCase()))
                      .map((r, _i, shown) => {
                        // A label repeated per plant gets the plant's name.
                        const repeated = r.context && shown.filter((x) => x.label === r.label).length > 1;
                        const heading = r.values.every((v) => v === null || v === "");
                        const unit = englishUnit(r.unit);
                        return (
                          <tr key={r.row} className={`border-t border-gray-alpha-400 ${heading ? "bg-background-200/50" : ""}`}>
                            <td
                              className={`sticky left-0 z-10 max-w-80 truncate px-4 py-1.5 ${heading ? "bg-background-200 font-medium" : "bg-background-100"}`}
                              title={`${r.label} (row ${r.row})`}
                            >
                              {englishLabel(r.label)}
                              {repeated && <span className="text-gray-900"> · {englishLabel(r.context)}</span>}{" "}
                              {unit && !heading && <span className="text-gray-900">({unit})</span>}
                            </td>
                            {r.values.map((v, i) => (
                              <td key={i} className={`px-3 py-1.5 text-right whitespace-nowrap ${typeof v === "number" && v < 0 ? "text-red-900" : ""}`}>
                                {heading ? "" : cell(v, r.unit)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </>
  );
}

// Goal Seek on IRR: finds the BESS LCOS (16 Nov workbook) or the tariff of one BESS service
// (30 Oct) that gives the target IRR, per scenario, and writes it to the inputs (so it can be
// reset like any other change).
function TariffSolver({
  model,
  scenarios,
  input,
  discount,
  onApply,
}: {
  model: FeasibilityModel;
  scenarios: Scenario[];
  input: (addr: string) => Scalar;
  discount: number;
  onApply: (values: Overrides) => void;
}) {
  const [target, setTarget] = useState<number | null>(null);
  const [which, setWhich] = useState("all");
  const [k, setK] = useState("0");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<{ ok: boolean; text: string }[]>([]);
  const goal = target ?? (Number.isFinite(discount) ? round12(discount * 100) : 10);
  const kinds = scenarios[0]?.tariffs ?? [];
  if (!kinds.length) return null;
  const short = (label: string) => englishLabel(label).replace(/\s+(energy|availability)\s+tariff$/i, "");
  const isLcos = kinds.some((t) => /lcos/i.test(t.label));
  // USD/kWh also in USD/MWh, the unit LCOS is usually quoted in.
  const perMwh = (x: Scalar, unit: string) => (typeof x === "number" && /^usd\/kwh$/i.test(unit.trim()) ? ` (${fmt(x * 1000)} USD/MWh)` : "");

  const solve = () => {
    setBusy(true);
    setMessages([]);
    // Let "Solving…" paint before the (synchronous) recalculations.
    setTimeout(() => {
      const values: Overrides = {};
      const out: { ok: boolean; text: string }[] = [];
      const chosen = which === "all" ? scenarios : [scenarios[Number(which)]];
      for (const s of chosen) {
        const t = s.tariffs[Number(k)];
        if (!t) continue;
        const was = input(t.addr);
        const x = tariffForIrr(model, s, t.addr, goal / 100);
        const name = `${englishLabel(s.name)} (${englishLabel(s.site)})`;
        if (x === null)
          out.push({
            ok: false,
            text: /lcos/i.test(t.label)
              ? `${name}: no BESS LCOS ≥ 0 reaches IRR ${fmt(goal)} % — the IRR is already above it at LCOS 0, or the BESS adds no energy (check the BESS size and target CF).`
              : `${name}: no ${short(t.label).toLowerCase()} tariff reaches IRR ${fmt(goal)} % — is this service switched on?`,
          });
        else {
          values[t.addr] = x;
          out.push({
            ok: true,
            text: `${name}: ${englishLabel(t.label)} ${show(x, t.unit)} ${englishUnit(t.unit)}${perMwh(x, t.unit)} (was ${show(was, t.unit)}) → IRR ${fmt(goal)} %`,
          });
        }
      }
      if (Object.keys(values).length) onApply(values);
      setMessages(out);
      setBusy(false);
    }, 20);
  };

  return (
    <Card
      title="Target IRR"
      description={
        isLcos
          ? "Finds the BESS LCOS (price of the extra energy, added to the plant HPP) that reaches a target IRR, like the workbook's Target-IRR macro."
          : "Finds the tariff that reaches a target IRR, like Excel's Goal Seek."
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-40">
            <Field label="Target IRR" unit="%">
              <NumInput ariaLabel="Target IRR" value={goal} onChange={(v) => setTarget(v)} />
            </Field>
          </div>
          {kinds.length > 1 && (
            <Field label="Tariff to change">
              <Segmented ariaLabel="Tariff to change" value={k} options={kinds.map((t, i) => ({ value: String(i), label: short(t.label), title: englishLabel(t.label) }))} onChange={setK} />
            </Field>
          )}
          {scenarios.length > 1 && (
            <Field label="Scenario">
              <Segmented
                ariaLabel="Scenario"
                value={which}
                options={[{ value: "all", label: "All" }, ...scenarios.map((s, i) => ({ value: String(i), label: englishLabel(s.name), title: englishLabel(s.site) }))]}
                onChange={setWhich}
              />
            </Field>
          )}
          <Button variant="accent" disabled={busy || !Number.isFinite(goal)} onClick={solve}>
            <Target size={14} aria-hidden />
            {busy ? "Solving…" : isLcos ? "Find LCOS" : "Solve"}
          </Button>
        </div>
        {Number.isFinite(discount) && Math.abs(goal - discount * 100) < 1e-9 && (
          <p className="text-label-12 text-gray-900">IRR equal to the discount rate is break-even (NPV = 0).</p>
        )}
        {messages.length > 0 && (
          <ul className="flex flex-col gap-1 text-label-13">
            {messages.map((m) => (
              <li key={m.text} className={m.ok ? "text-green-900" : "text-amber-900"}>
                {m.ok ? "✓ " : "⚠ "}
                {m.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

type Block ={ kind: "heading"; label: string } | { kind: "field"; label: string; unit: string; cells: (InputField | null)[] };

// One section of 1_Input as a table. When the section repeats the same items per plant
// (e.g. 9.1 Suralaya, 9.2 Labuan), the plants become columns side by side.
function sectionLayout(inputs: InputRow[], section: string): { loose: InputField[]; columns: string[]; blocks: Block[] } {
  const rows = inputs.filter((r) => r.no.startsWith(`${section}.`));
  const groups = rows.filter((r) => r.kind === "group" && /^\d+\.\d+$/.test(r.no));
  const under = (g: InputRow) => rows.filter((r) => r.no.startsWith(`${g.no}.`));
  const signature = (g: InputRow) =>
    under(g)
      .map((r) => `${r.no.slice(g.no.length)}|${r.kind}|${r.kind === "field" ? r.label.trim().toLowerCase() : ""}`)
      .join(";");
  const matrix = groups.length >= 2 && groups.every((g) => under(g).length > 0 && signature(g) === signature(groups[0]));
  if (!matrix) {
    const blocks: Block[] = rows.map((r) =>
      r.kind === "field" ? { kind: "field", label: r.label, unit: r.unit, cells: [r] } : { kind: "heading", label: r.label },
    );
    return { loose: [], columns: ["Value"], blocks };
  }
  const loose = rows.filter((r): r is InputField => r.kind === "field" && !groups.some((g) => r.no.startsWith(`${g.no}.`)));
  const columns = groups.map((g) => g.label);
  const per = groups.map(under);
  const blocks: Block[] = per[0].map((r, i) =>
    r.kind === "field"
      ? { kind: "field", label: r.label, unit: r.unit, cells: per.map((list) => (list[i]?.kind === "field" ? (list[i] as InputField) : null)) }
      : { kind: "heading", label: r.label },
  );
  return { loose, columns, blocks };
}

function InputTable({
  columns,
  blocks,
  view,
  overrides,
  onChange,
  onReset,
}: {
  columns: string[];
  blocks: Block[];
  view: { input: (addr: string) => Scalar; original: Map<string, Scalar> };
  overrides: Overrides;
  onChange: (addr: string, v: Scalar) => void;
  onReset: (addr: string) => void;
}) {
  const single = columns.length === 1;
  return (
    <div className="overflow-x-auto rounded-md shadow-border">
      <table className="w-full text-label-13">
        {!single && (
          <thead className="bg-background-200 text-gray-900">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Item</th>
              {columns.map((c) => (
                <th key={c} className="min-w-44 px-3 py-2 text-left font-medium text-gray-1000">
                  {englishLabel(c)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {blocks.map((b, i) =>
            b.kind === "heading" ? (
              <tr key={i} className="border-t border-gray-alpha-400 bg-background-200/60 first:border-t-0">
                <td colSpan={single ? 2 : 1} className="px-3 py-1.5 text-label-12 font-medium text-gray-900">
                  {englishLabel(b.label)}
                </td>
                {/* Plant names again on each heading, as the table header scrolls away. */}
                {!single &&
                  columns.map((c) => (
                    <td key={c} className="truncate px-3 py-1.5 text-label-12 text-gray-900">
                      {englishLabel(c)}
                    </td>
                  ))}
              </tr>
            ) : (
              <tr key={i} className="border-t border-gray-alpha-400 first:border-t-0">
                <td className="px-3 py-1.5">
                  <span className={b.cells.every((c) => c?.calculated) ? "text-gray-900" : ""}>{englishLabel(b.label)}</span>
                  {englishUnit(b.unit) && <span className="ml-1.5 text-label-12 text-gray-900">{englishUnit(b.unit)}</span>}
                </td>
                {b.cells.map((f, j) => (
                  <td key={j} className={`px-3 py-1.5 ${single ? "w-64" : ""}`}>
                    {f && (
                      <InputCell
                        field={f}
                        value={view.input(f.addr)}
                        original={view.original.get(f.addr) ?? null}
                        changed={f.addr in overrides}
                        onChange={(v) => onChange(f.addr, v)}
                        onReset={() => onReset(f.addr)}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

function InputCell({
  field,
  value,
  original,
  changed,
  onChange,
  onReset,
}: {
  field: InputField;
  value: Scalar;
  original: Scalar;
  changed: boolean;
  onChange: (v: Scalar) => void;
  onReset: () => void;
}) {
  const label = englishLabel(field.label);
  const ref = field.addr.includes("!") ? field.addr : `${INPUT_SHEET}!${field.addr}`;
  if (field.calculated) {
    const check = typeof value === "string" && field.unit.trim() === "-";
    // Same box geometry as an input (and the reset slot beside it) so values line up.
    return (
      <div className="flex items-center justify-end gap-1">
        <span
          title={`${ref} · calculated by the workbook`}
          className={`flex h-8 flex-1 items-center justify-end rounded-sm px-2.5 text-label-13 tabular-nums ${
            check
              ? value === "OK"
                ? "font-medium text-green-900"
                : "font-medium text-amber-900"
              : value instanceof XErr
                ? "text-red-900"
                : "text-gray-900"
          }`}
        >
          {show(value, field.unit)}
        </span>
        <span className="size-7 shrink-0" />
      </div>
    );
  }
  const reset = changed && (
    <button
      type="button"
      title={`Back to the workbook value: ${show(original, field.unit)}`}
      aria-label={`Reset ${label}`}
      onClick={onReset}
      className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-blue-900 hover:bg-blue-100"
    >
      <RotateCcw size={13} aria-hidden />
    </button>
  );
  let control: React.ReactNode;
  if (field.type === "toggle")
    control = <Switch label={label} text={value === "ON" ? "On" : "Off"} param={ref} checked={value === "ON"} onChange={(on) => onChange(on ? "ON" : "OFF")} />;
  else if (field.type === "choice" && field.options)
    control = (
      <Segmented
        ariaLabel={label}
        value={typeof value === "string" ? value.toUpperCase() : ""}
        options={field.options.map((o) => ({ value: o, label: englishLabel(o) }))}
        onChange={onChange}
      />
    );
  else {
    const pct = field.type === "percent";
    const n = typeof value === "number" ? value : null;
    control = (
      <div className={`flex-1 rounded-sm [&_input]:text-right ${changed ? "[&_input]:bg-blue-100 [&_input]:font-medium" : ""}`} title={ref}>
        <NumInput ariaLabel={label} value={n === null ? null : pct ? round12(n * 100) : round12(n)} step="any" onChange={(v) => onChange(v === null ? null : pct ? v / 100 : v)} />
      </div>
    );
  }
  return (
    <div className="flex items-center justify-end gap-1">
      {control}
      {reset || <span className="size-7 shrink-0" />}
    </div>
  );
}

// Same value, allowing for percent round-trips (6.5 / 100 vs 0.065).
// Workbook state for a view: the viewer's inputs, then the run case's BESS values on top.
// Workbook state for a view: the viewer's inputs, then the run case's values on top, then
// (16 Nov layout) the cap on the extra plant energy credited to the BESS.
function applyState(
  model: FeasibilityModel,
  overrides: Overrides,
  selection: FeasibilitySelection | null,
  caseIndex: number | null,
): { applied: string[]; cf: CfCap | null } {
  for (const [addr, v] of Object.entries(overrides)) setWorkbookInput(model, addr, v);
  const c = caseIndex !== null ? selection?.cases[caseIndex] : null;
  const applied = c && selection ? applyRunCase(model, c, selection.rtePct) : [];
  const cf = applyCfCap(model, c?.chargeMwhPerYear ?? null);
  return { applied, cf };
}

function sameValue(a: Scalar, b: Scalar) {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a));
  return a === b;
}

const num = (v: Scalar) => (typeof v === "number" ? v : Number.NaN);
const round12 = (x: number) => Math.round(x * 1e12) / 1e12;
const money = (x: number) => (Number.isFinite(x) ? `${x < 0 ? "−" : ""}${Math.abs(x) >= 1e6 ? `${fmt(Math.abs(x) / 1e6)} M` : fmt(Math.abs(x))}` : "—");

// A workbook value in its unit: percent ×100, money rounded, tariffs to 4 decimals.
function show(v: Scalar, unit: string): string {
  if (v === null) return "—";
  if (v instanceof XErr) return v.code;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "string") return v === "ON" ? "On" : v === "OFF" ? "Off" : englishLabel(v);
  const u = unit.trim();
  if (u.startsWith("%")) return fmt(round12(v * 100));
  if (/USD\/kWh/i.test(u)) return v.toFixed(4);
  if (Math.abs(v) >= 1e4) return Math.round(v).toLocaleString("en-US");
  return fmt(v);
}

// Cash-flow cells: negatives in brackets.
function cell(v: Scalar, unit: string) {
  if (typeof v !== "number") return show(v, unit);
  const text = show(Math.abs(v), unit);
  return v < 0 ? `(${text})` : text;
}
