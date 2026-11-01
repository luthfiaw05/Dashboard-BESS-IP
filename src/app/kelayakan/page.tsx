"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, RotateCcw, Target, Upload } from "lucide-react";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Button, Card, Field, Notice, NumInput, PageHeader, Segmented, Stat, Switch } from "@/components/ui";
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
  "TOTAL DEBT",
  "TOTAL ENERGY COST",
  "CF EBITDA",
  "TOTAL DEPRESIASI",
  "INCOME TAX (PPH)",
  "CASH IN",
  "CASH OUT",
  "NET CASHFLOW",
  "NET CASHFLOW KUMULATIF",
  "PV NET CASHFLOW KUMULATIF",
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
  const rowIrr = kpi(/^irr/i);
  const rowDpp = kpi(/^dpp/i);
  const rowBcr = kpi(/^bcr/i);
  const rowCoe = kpi(/^total cost of energy/i);
  const discountField = model?.inputs.find((r): r is InputField => r.kind === "field" && /discount rate/i.test(r.label));
  const discount = view && discountField ? num(view.input(discountField.addr)) : Number.NaN;

  const sections = model?.inputs.filter((r): r is Extract<InputRow, { kind: "section" }> => r.kind === "section") ?? [];
  const inSection = (no: string) => (r: InputRow) => r.no === no || r.no.startsWith(`${no}.`);
  const editable = model?.inputs.filter((r) => inSection(section)(r) && (r.kind !== "field" || !r.calculated)) ?? [];
  const derived = (model?.inputs.filter((r): r is InputField => r.kind === "field" && r.calculated) ?? []);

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

  return (
    <>
      <PageHeader
        crumb="Feasibility"
        title="Feasibility analysis"
        description="Financial feasibility of the BESS per scenario: BESS services (load shifting, smoothing, black start), cash flow, NPV, IRR, payback and cost of energy. Every formula of the feasibility workbook runs in the browser, so results match Excel and work without the model computer."
      />

      {/* Top-down: 1 workbook, 2 results per scenario, 3 inputs, 4 derived values, 5 cash flow. */}
      <Card
        title="Workbook"
        description="The feasibility workbook is the engine: its formulas are recomputed here. Read in the browser; nothing is uploaded or stored."
        aside={
          <>
            <Button size="sm" variant="accent" disabled={busy} onClick={loadProject}>
              <FileSpreadsheet size={14} aria-hidden />
              Load project workbook
            </Button>
            <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-sm bg-background-100 px-3 text-[13px] text-button-14 shadow-border hover:bg-gray-100">
              <Upload size={14} aria-hidden />
              Upload .xlsx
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
          </>
        }
      >
        <div className="flex flex-col gap-2 text-label-13">
          {busy && <p className="text-gray-900">Reading the workbook…</p>}
          {error && <Notice tone="error">{error}</Notice>}
          {model && !busy && (
            <>
              <p>
                <span className="font-medium">{model.name}</span> · {model.scenarios.length} scenario{model.scenarios.length === 1 ? "" : "s"} ·{" "}
                {model.inputs.filter((r) => r.kind === "field" && !r.calculated).length} inputs · years {model.yearColumns.years[0]}–
                {model.yearColumns.years.at(-1)}
              </p>
              <p className={model.check.identical === model.check.formulas ? "text-green-900" : "text-amber-900"}>
                {model.check.identical === model.check.formulas ? "✓ " : ""}
                {model.check.formulas.toLocaleString("en-US")} formulas recomputed; {model.check.identical.toLocaleString("en-US")} identical to the
                values Excel saved.
              </p>
              {changed > 0 && (
                <p className="text-gray-900">
                  {changed} input{changed === 1 ? "" : "s"} changed from the workbook; results below are recalculated (saved in this browser).
                </p>
              )}
            </>
          )}
        </div>
      </Card>

      {model && view && (
        <>
          <div className={`grid gap-4 ${view.scenarios.length > 1 ? "lg:grid-cols-2" : ""}`}>
            {view.scenarios.map((s, i) => {
              const npv = rowNpv ? num(view.summary(s, rowNpv.row)) : Number.NaN;
              const irr = rowIrr ? view.summary(s, rowIrr.row) : null;
              const dpp = rowDpp ? view.summary(s, rowDpp.row) : null;
              const bcr = rowBcr ? view.summary(s, rowBcr.row) : null;
              const coe = rowCoe ? view.summary(s, rowCoe.row) : null;
              // The workbook's tariffs are set to break even, so NPV ≈ 0 is within rounding.
              const breakEven = Math.abs(npv) < 0.5;
              return (
                <div key={s.sheet} className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-heading-16">
                      <span aria-hidden className="size-2.5 rounded-full" style={{ background: SCENARIO_COLORS[i] }} />
                      {englishLabel(s.name)} · {s.site}
                    </p>
                    {s.tariffAddr && (
                      <Button
                        size="sm"
                        onClick={() => {
                          const t = breakEvenTariff(model, s);
                          if (t !== null) setInput(s.tariffAddr!, t);
                          else setError(`${englishLabel(s.name)}: no load-shifting tariff between 0 and 5 USD/kWh gives NPV = 0.`);
                        }}
                      >
                        <Target size={14} aria-hidden />
                        Solve break-even tariff
                      </Button>
                    )}
                  </div>
                  <Notice tone={breakEven ? "info" : npv > 0 ? "info" : "warning"}>
                    <span className="font-medium">{breakEven ? "Break-even" : npv > 0 ? "Feasible" : "Not feasible"}</span> · NPV{" "}
                    {breakEven ? "≈ 0" : npv > 0 ? "above zero" : "below zero"} at a {fmt(discount * 100)} % discount rate
                    {s.tariffAddr && <> · load-shifting tariff {num(view.input(s.tariffAddr)).toFixed(4)} USD/kWh</>}.
                  </Notice>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Stat label="NPV" value={money(breakEven ? 0 : npv)} unit="USD" note="Present value of net cash flow" />
                    <Stat label="IRR" value={typeof irr === "number" ? fmt(irr * 100) : "—"} unit={typeof irr === "number" ? "%" : undefined} note={`Against ${fmt(discount * 100)} % discount rate`} />
                    <Stat label="Discounted payback" value={typeof dpp === "number" ? fmt(dpp) : show(dpp, "")} unit={typeof dpp === "number" ? "years" : undefined} />
                    <Stat label="Benefit-cost ratio" value={typeof bcr === "number" ? bcr.toFixed(3) : show(bcr, "")} note="PV revenue ÷ PV cost" />
                  </div>
                  {typeof coe === "number" && (
                    <p className="text-label-13 text-gray-900">
                      Total cost of energy (components A–E): <span className="font-medium text-gray-1000 tabular-nums">{coe.toFixed(4)} USD/kWh</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <Card title="Summary" description="Sheet 5_Summary: specification, BESS services, results, cost of energy and its present value per scenario." bodyClassName="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-label-13 tabular-nums">
                <thead className="bg-background-200 text-gray-900">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Item</th>
                    <th className="px-3 py-2 text-left font-medium">Unit</th>
                    {view.scenarios.map((s) => (
                      <th key={s.sheet} className="px-4 py-2 text-right font-medium whitespace-nowrap">
                        {englishLabel(s.name)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {model.summary.map((r) =>
                    r.heading ? (
                      <tr key={r.row} className="border-t border-gray-alpha-400 bg-background-200/50">
                        <td colSpan={2 + view.scenarios.length} className="px-4 py-2 font-medium">
                          {r.no} {englishLabel(r.label)}
                        </td>
                      </tr>
                    ) : (
                      <tr key={r.row} className="border-t border-gray-alpha-400">
                        <td className="px-4 py-1.5">
                          <span className="mr-2 text-gray-900">{r.no}</span>
                          {englishLabel(r.label)}
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap text-gray-900">{englishUnit(r.unit)}</td>
                        {view.scenarios.map((s) => (
                          <td key={s.sheet} className="px-4 py-1.5 text-right whitespace-nowrap">
                            {show(view.summary(s, r.row), r.unit)}
                          </td>
                        ))}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            title="Inputs"
            description="Sheet 1_Input. Changes recalculate every scenario. Percentages are entered as percent: 10 = 10 %."
            aside={
              <Button size="sm" disabled={!changed} onClick={() => setOverrides({})}>
                <RotateCcw size={14} aria-hidden />
                Reset to workbook
              </Button>
            }
          >
            <div className="flex flex-col gap-5">
              <div className="-mx-1 overflow-x-auto px-1 pb-1">
                <Segmented
                  ariaLabel="Input section"
                  value={section}
                  options={sections.map((s) => ({ value: s.no, label: `${s.no}. ${sectionName(s.label)}`, title: englishLabel(s.label) }))}
                  onChange={setSection}
                />
              </div>
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {editable.map((r) =>
                  r.kind === "field" ? (
                    <InputControl key={r.addr} field={r} value={view.input(r.addr)} changed={r.addr in overrides} onChange={(v) => setInput(r.addr, v)} />
                  ) : r.kind === "group" ? (
                    <p key={r.no} className="col-span-full mt-2 border-b border-gray-alpha-400 pb-1 text-heading-14">
                      {r.no} {englishLabel(r.label)}
                    </p>
                  ) : null,
                )}
              </div>
            </div>
          </Card>

          <Card title="Derived values" description="Calculated in sheet 1_Input from the inputs above.">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {derived.map((f) => {
                const v = view.input(f.addr);
                const check = typeof v === "string" && f.unit.trim() === "-";
                return (
                  <div key={f.addr} className="flex min-w-0 flex-col gap-1 rounded-md bg-background-200 p-3 shadow-border">
                    <span className="truncate text-label-12 text-gray-900" title={`${f.no} ${englishLabel(f.label)}`}>
                      {englishLabel(f.label)}
                      {f.context && <> · {englishLabel(f.context)}</>}
                    </span>
                    <span
                      className={`truncate text-label-14 font-medium tabular-nums ${check ? (v === "OK" ? "text-green-900" : "text-amber-900") : v instanceof XErr ? "text-red-900" : ""}`}
                    >
                      {show(v, f.unit)} {!check && <span className="font-normal text-gray-900">{englishUnit(f.unit)}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <PfChart
            title="Cash flow"
            description="Net cash flow per year and cumulative, per scenario (sheets 4…, rows NET CASHFLOW)."
            x={model.yearColumns.years}
            xLabel="t"
            xUnit="year"
            plotHeight={280}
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
              {
                title: "Annual net cash flow",
                unit: "M USD",
                series: view.scenarios.map((s, i) => ({
                  key: `net${i}`,
                  label: englishLabel(s.name),
                  color: SCENARIO_COLORS[i],
                  values: s.series("NET CASHFLOW").map((v) => v / 1e6),
                })),
              },
            ]}
            titleBlock={{ middle: "Chart: BESS feasibility cash flow", right: model.name }}
          />

          {table && (
            <Card
              title="Cash-flow table"
              description={`Sheet ${table.sheet}, years ${model.yearColumns.years[0]}–${model.yearColumns.years.at(-1)}. Negative values in brackets.`}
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
                    {allRows ? "Key rows" : `All rows (${table.table.length})`}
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
                      <th className="px-3 py-2 text-left font-medium">Unit</th>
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
                        return (
                          <tr key={r.row} className={`border-t border-gray-alpha-400 ${heading ? "bg-background-200/50" : ""}`}>
                            <td
                              className={`sticky left-0 z-10 max-w-80 truncate px-4 py-1.5 ${heading ? "bg-background-200 font-medium" : "bg-background-100"}`}
                              title={`${r.label} (row ${r.row})`}
                            >
                              {englishLabel(r.label)}
                            </td>
                            <td className="px-3 py-1.5 whitespace-nowrap text-gray-900">{englishUnit(r.unit)}</td>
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
