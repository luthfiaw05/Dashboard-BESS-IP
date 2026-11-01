"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, RotateCcw, Target, Upload } from "lucide-react";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Button, Card, Field, Notice, NumInput, PageHeader, Segmented, Switch } from "@/components/ui";
import { XErr, type Scalar } from "@/lib/excel/engine";
import { englishLabel, englishUnit } from "@/lib/feasibility-labels";
import {
  INPUT_SHEET,
  SUMMARY_SHEET,
  breakEvenTariff,
  openFeasibilityWorkbook,
  summaryRow,
  yearRows,
  yearValues,
  type FeasibilityModel,
  type InputField,
  type InputRow,
  type Scenario,
} from "@/lib/feasibility-workbook";
import { fmt } from "@/lib/model";

// Financial feasibility of the BESS per scenario, computed by the project's own workbook:
// every formula of the .xlsx runs in the browser (src/lib/excel), so changing an input here
// gives the result Excel would give. Nothing is uploaded or stored on a server.

const PROJECT_WORKBOOK = "Analisis Kelayakan BESS IP (30 OKTOBER 2026).xlsx";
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

  async function open(name: string, buffer: ArrayBuffer) {
    setBusy(true);
    setError(null);
    try {
      const m = await openFeasibilityWorkbook(buffer, name);
      let saved: Overrides = {};
      try {
        saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + name) ?? "{}");
      } catch {}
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
    for (const [addr, v] of Object.entries(overrides)) engine.set(INPUT_SHEET, addr, v);
    const input = (addr: string) => engine.get(INPUT_SHEET, addr);
    const summary = (s: Scenario, row: number) => engine.get(SUMMARY_SHEET, `${s.column}${row}`);
    const scenarios = model.scenarios.map((s) => {
      const rows = yearRows(model, s.sheet);
      const cut = rows.findIndex((r) => /data grafik/i.test(r.label));
      const table = (cut < 0 ? rows : rows.slice(0, cut)).map((r) => ({ ...r, values: yearValues(model, s.sheet, r.row) }));
      const series = (label: string) => (table.find((r) => r.label.toUpperCase() === label)?.values ?? []).map(num);
      return { ...s, table, series };
    });
    return { input, summary, scenarios };
  }, [model, overrides]);

  const setInput = (addr: string, v: Scalar) => setOverrides((o) => ({ ...o, [addr]: v }));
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

  const sections = model?.inputs.filter((r): r is Extract<InputRow, { kind: "section" }> => r.kind === "section") ?? [];
  const shown = model?.inputs.filter((r) => r.kind !== "section" && (r.no === section || r.no.startsWith(`${section}.`))) ?? [];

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
        description="NPV, IRR, payback and cost of energy of the BESS per scenario, calculated with the formulas of the feasibility workbook."
      />

      {error && <Notice tone="error">{error}</Notice>}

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
                      <span className="block font-normal">{s.site}</span>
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
                <tr className="border-t border-gray-alpha-400">
                  <td className={td}>
                    Load-shifting tariff <span className="text-gray-900">(USD/kWh)</span>
                  </td>
                  {view.scenarios.map((s) => (
                    <td key={s.sheet} className={`${td} text-right`}>
                      <span className="inline-flex items-center gap-2">
                        {s.tariffAddr ? num(view.input(s.tariffAddr)).toFixed(4) : "—"}
                        {s.tariffAddr && (
                          <button
                            type="button"
                            title="Set the tariff at which NPV = 0"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-sm px-1.5 py-0.5 text-label-12 text-blue-900 hover:bg-blue-100"
                            onClick={() => {
                              const t = breakEvenTariff(model, s);
                              if (t !== null) setInput(s.tariffAddr!, t);
                              else setError(`${englishLabel(s.name)}: no tariff between 0 and 5 USD/kWh gives NPV = 0.`);
                            }}
                          >
                            <Target size={12} aria-hidden />
                            Break-even
                          </button>
                        )}
                      </span>
                    </td>
                  ))}
                </tr>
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
        <>
          {/* 2 Inputs; calculated values sit read-only next to the inputs they come from */}
          <Card
            title="Inputs"
            description={changed ? `${changed} changed from the workbook (saved in this browser).` : "Values from the workbook. Percentages in percent."}
            aside={
              <Button size="sm" disabled={!changed} onClick={() => setOverrides({})}>
                <RotateCcw size={14} aria-hidden />
                Reset
              </Button>
            }
          >
            <div className="flex flex-col gap-5">
              <div className="-mx-1 overflow-x-auto px-1 pb-1">
                <Segmented
                  ariaLabel="Input section"
                  value={section}
                  options={sections.map((s) => ({ value: s.no, label: sectionName(s.label), title: englishLabel(s.label) }))}
                  onChange={setSection}
                />
              </div>
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((r) =>
                  r.kind === "field" ? (
                    r.calculated ? (
                      <Calculated key={r.addr} field={r} value={view.input(r.addr)} />
                    ) : (
                      <InputControl key={r.addr} field={r} value={view.input(r.addr)} changed={r.addr in overrides} onChange={(v) => setInput(r.addr, v)} />
                    )
                  ) : (
                    <p key={r.no} className="col-span-full mt-2 border-b border-gray-alpha-400 pb-1 text-heading-14 first:mt-0">
                      {englishLabel(r.label)}
                    </p>
                  ),
                )}
              </div>
            </div>
          </Card>

          {/* 3 Cash flow */}
          <PfChart
            title="Cumulative cash flow"
            description="Cumulative net cash flow per scenario; the year it crosses zero is the (undiscounted) payback."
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
                      .map((r) => {
                        const heading = r.values.every((v) => v === null || v === "");
                        const unit = englishUnit(r.unit);
                        return (
                          <tr key={r.row} className={`border-t border-gray-alpha-400 ${heading ? "bg-background-200/50" : ""}`}>
                            <td
                              className={`sticky left-0 z-10 max-w-80 truncate px-4 py-1.5 ${heading ? "bg-background-200 font-medium" : "bg-background-100"}`}
                              title={`${r.label} (row ${r.row})`}
                            >
                              {englishLabel(r.label)} {unit && !heading && <span className="text-gray-900">({unit})</span>}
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

function InputControl({ field, value, changed, onChange }: { field: InputField; value: Scalar; changed: boolean; onChange: (v: Scalar) => void }) {
  const label = englishLabel(field.label);
  const unit = englishUnit(field.unit);
  const help = changed ? "Changed from the workbook" : undefined;
  if (field.type === "toggle")
    return (
      <Field label={label} param={`${INPUT_SHEET}!${field.addr}`} help={help}>
        <Switch label={label} text={value === "ON" ? "On" : "Off"} checked={value === "ON"} onChange={(on) => onChange(on ? "ON" : "OFF")} />
      </Field>
    );
  if (field.type === "choice" && field.options)
    return (
      <Field label={label} param={`${INPUT_SHEET}!${field.addr}`} help={help}>
        <Segmented
          ariaLabel={label}
          value={typeof value === "string" ? value.toUpperCase() : ""}
          options={field.options.map((o) => ({ value: o, label: o === "GRID" ? "Grid" : o }))}
          onChange={onChange}
        />
      </Field>
    );
  const pct = field.type === "percent";
  const n = typeof value === "number" ? value : null;
  return (
    <Field label={label} param={`${INPUT_SHEET}!${field.addr}`} unit={unit} help={help}>
      <NumInput ariaLabel={label} value={n === null ? null : pct ? round12(n * 100) : n} step="any" onChange={(v) => onChange(v === null ? null : pct ? v / 100 : v)} />
    </Field>
  );
}

// A value the workbook calculates from the inputs: shown, not edited.
function Calculated({ field, value }: { field: InputField; value: Scalar }) {
  const check = typeof value === "string" && field.unit.trim() === "-";
  return (
    <div className="flex min-w-0 flex-col gap-1.5" title={`${INPUT_SHEET}!${field.addr} (calculated)`}>
      <span className="truncate text-label-13 text-gray-900">{englishLabel(field.label)}</span>
      <span
        className={`flex h-9 items-center rounded-sm bg-background-200 px-3 text-label-14 tabular-nums ${
          check ? (value === "OK" ? "text-green-900" : "text-amber-900") : value instanceof XErr ? "text-red-900" : ""
        }`}
      >
        {show(value, field.unit)}
        {!check && <span className="ml-auto pl-2 text-label-12 text-gray-900">{englishUnit(field.unit)} · calculated</span>}
      </span>
    </div>
  );
}

// Short section names for the section switcher.
function sectionName(label: string) {
  const en = englishLabel(label);
  return en.length > 22 ? `${en.slice(0, 20).trimEnd()}…` : en;
}

const num = (v: Scalar) => (typeof v === "number" ? v : Number.NaN);
const round12 = (x: number) => Math.round(x * 1e12) / 1e12;
const money = (x: number) => (Number.isFinite(x) ? `${x < 0 ? "−" : ""}${Math.abs(x) >= 1e6 ? `${fmt(Math.abs(x) / 1e6)} M` : fmt(Math.abs(x))}` : "—");

// A workbook value in its unit: percent ×100, money rounded, tariffs to 4 decimals.
function show(v: Scalar, unit: string): string {
  if (v === null) return "—";
  if (v instanceof XErr) return v.code;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "string") return v === "ON" ? "On" : v === "OFF" ? "Off" : v;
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
