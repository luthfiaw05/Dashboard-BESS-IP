"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Button, Card, Field, Notice, NumInput, PageHeader, Stat } from "@/components/ui";
import {
  FEASIBILITY_DEFAULTS,
  FIELD_LABELS,
  calculateFeasibility,
  capexTotal,
  cRateOk,
  dayaPcsMw,
  fuelCostDasar,
  omVariabelRpKwh,
  validateFeasibility,
  type FeasibilityInput,
} from "@/lib/feasibility";
import { fmt, type Num } from "@/lib/model";

// Financial feasibility of a BESS investment over its project life. Computed in the
// browser (src/lib/feasibility.ts, checked against backend/analisis_kelayakan_bess_ip.py),
// so it works without the model computer.

const STORAGE_KEY = "bess-feasibility-v1";
type Key = keyof FeasibilityInput;
// pct: stored as a fraction, entered as a percentage (10 = 10 %).
type FieldSpec = { key: Key; unit: string; pct?: boolean; whole?: boolean; help?: string };

const GROUPS: { title: string; description: string; fields: FieldSpec[] }[] = [
  {
    title: "General",
    description: "Project life, depreciation and discounting.",
    fields: [
      { key: "umur_proyek", unit: "years", whole: true },
      { key: "masa_depresiasi", unit: "years", whole: true, help: "Straight line" },
      { key: "discount_rate", unit: "%", pct: true, help: "WACC" },
      { key: "pajak", unit: "%", pct: true },
      { key: "nilai_sisa", unit: "USD", help: "Used in depreciation only" },
      { key: "kurs", unit: "Rp/USD" },
    ],
  },
  {
    title: "Financing",
    description: "Debt share = 100 % − equity share.",
    fields: [
      { key: "porsi_equity", unit: "%", pct: true },
      { key: "bunga_pinjaman", unit: "%/year", pct: true },
      { key: "tenor_capex", unit: "years", whole: true },
      { key: "tenor_repex", unit: "years", whole: true, help: "One loan per augmentation" },
    ],
  },
  {
    title: "BESS technical",
    description: "Capacity, efficiency and operation.",
    fields: [
      { key: "kapasitas_mwh", unit: "MWh", help: "Nameplate" },
      { key: "dod", unit: "%", pct: true },
      { key: "rte", unit: "%", pct: true },
      { key: "degradasi", unit: "%/year", pct: true },
      { key: "c_rate", unit: "C" },
      { key: "hari_operasi", unit: "days/year" },
      { key: "durasi_ls_jam", unit: "h/cycle" },
      { key: "siklus_per_hari", unit: "cycles/day" },
      { key: "periode_augmentasi", unit: "years", whole: true, help: "Replacement / augmentation interval" },
    ],
  },
  {
    title: "BESS costs",
    description: "Unit costs; totals follow from capacity and PCS power.",
    fields: [
      { key: "unit_capex_energi", unit: "USD/kWh" },
      { key: "unit_capex_daya", unit: "USD/kW" },
      { key: "unit_repex", unit: "USD/kWh" },
      { key: "unit_opex", unit: "USD/kWh/year" },
      { key: "eskalasi_opex", unit: "%/year", pct: true },
      { key: "unit_decex", unit: "USD/kWh" },
    ],
  },
  {
    title: "Revenue",
    description: "Load-shifting energy sold by the BESS.",
    fields: [
      { key: "tarif_ls", unit: "USD/kWh" },
      { key: "energy_sales", unit: "%", pct: true, help: "Share of available energy sold" },
    ],
  },
  {
    title: "PLTGU cost (comparison)",
    description: "Gas plant cost for the BPP comparison; not part of NPV.",
    fields: [
      { key: "harga_gas", unit: "USD/MMBtu" },
      { key: "heat_rate", unit: "MMBtu/MWh" },
      { key: "eskalasi_gas", unit: "%/year", pct: true },
      { key: "om_variabel_usd_mwh", unit: "USD/MWh" },
      { key: "demand_mwh", unit: "MWh/year" },
    ],
  },
];

const PCT_KEYS = new Set(GROUPS.flatMap((g) => g.fields.filter((f) => f.pct).map((f) => f.key)));

type FormValues = Record<Key, Num>;
const DEFAULT_FORM = FEASIBILITY_DEFAULTS as FormValues;

// Rows shown by default; "All rows" shows the complete cash-flow table.
const KEY_ROWS = [
  "Corrected capacity (MWh)",
  "Energy sold (MWh/year)",
  "Gross revenue (USD)",
  "Total BESS cost (USD)",
  "Total loan interest (USD)",
  "Income tax (USD)",
  "Net profit after tax (USD)",
  "Net cash flow to equity (USD)",
  "PV net cash (USD)",
  "Cumulative PV net cash (USD)",
];

const usd = (x: number) => `${x < 0 ? "−" : ""}${Math.abs(x) >= 1e6 ? `${fmt(Math.abs(x) / 1e6)} M` : fmt(Math.abs(x))}`;

export default function FeasibilityPage() {
  const [form, setForm] = useState<FormValues>(DEFAULT_FORM);
  const [allRows, setAllRows] = useState(false);
  const loaded = useRef(false);

  // The viewer's own inputs, restored after hydration so the first render matches the server.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) setForm({ ...DEFAULT_FORM, ...JSON.parse(saved) });
      } catch {}
      loaded.current = true;
    });
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {}
  }, [form]);

  const input = useMemo(
    () => Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v ?? Number.NaN])) as FeasibilityInput,
    [form],
  );
  const issues = useMemo(() => validateFeasibility(input), [input]);
  const result = useMemo(() => (issues.length ? null : calculateFeasibility(input)), [input, issues]);
  const changed = (Object.keys(DEFAULT_FORM) as Key[]).some((k) => form[k] !== DEFAULT_FORM[k]);

  const exportCsv = () => {
    if (!result) return;
    const lines = [["Item", ...result.years.map((y) => `Year ${y}`)].join(",")];
    for (const [name, values] of Object.entries(result.table)) lines.push([`"${name}"`, ...values.map((v) => String(v))].join(","));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "bess_feasibility_cash_flow.csv" }).click();
    URL.revokeObjectURL(url);
  };

  const rows = result ? Object.entries(result.table).filter(([name]) => allRows || KEY_ROWS.includes(name)) : [];

  return (
    <>
      <PageHeader
        crumb="Feasibility"
        title="Feasibility analysis"
        description="Financial feasibility of a BESS investment over its project life: cash flow, NPV, IRR, payback and cost of energy compared with the PLTGU. Computed in the browser, so it works without the model computer."
      />

      {issues.length > 0 && (
        <Notice tone="error">
          <p className="font-medium">Check these inputs</p>
          <ul className="mt-1 list-disc pl-5">
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </Notice>
      )}

      {result && (
        <>
          <Notice tone={result.feasible ? "info" : "warning"}>
            <span className="font-medium">{result.feasible ? "Feasible" : "Not feasible"}</span> · NPV{" "}
            {result.feasible ? "above" : "at or below"} zero at a {fmt(input.discount_rate * 100)} % discount rate.
          </Notice>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Stat label="NPV" value={usd(result.npv)} unit="USD" note="Present value of net cash at the discount rate" />
            <Stat
              label="IRR"
              value={result.irr === null ? "—" : fmt(result.irr * 100)}
              unit={result.irr === null ? undefined : "%"}
              note={result.irr === null ? "No IRR: the cash flow never changes sign" : `Compared with a ${fmt(input.discount_rate * 100)} % discount rate`}
            />
            <Stat
              label="Discounted payback"
              value={result.dpp === null ? "—" : String(result.dpp)}
              unit={result.dpp === null ? undefined : "years"}
              note={result.dpp === null ? `Does not pay back within ${input.umur_proyek} years` : "Whole years until cumulative PV turns positive"}
            />
            <Stat label="Benefit-cost ratio" value={fmt(result.bcr)} note="PV revenue ÷ PV cost (BESS, interest, tax)" />
            <Stat
              label="BPP BESS"
              value={result.bppBess === null ? "—" : result.bppBess.toFixed(4)}
              unit="USD/kWh"
              note="PV cost per kWh sold by the BESS"
            />
            <Stat
              label="BPP PLTGU"
              value={result.bppPltgu === null ? "—" : result.bppPltgu.toFixed(4)}
              unit="USD/kWh"
              note="PV gas and O&M cost per kWh of demand"
            />
          </div>
        </>
      )}

      <Card
        title="Inputs"
        description="Defaults are those of the feasibility workbook (28 October 2026). Percentages are entered as percent: 10 = 10 %."
        aside={
          <Button size="sm" disabled={!changed} onClick={() => setForm(DEFAULT_FORM)}>
            <RotateCcw size={14} aria-hidden />
            Reset to defaults
          </Button>
        }
      >
        <div className="grid gap-x-8 gap-y-7 lg:grid-cols-2">
          {GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-3">
              <div>
                <p className="text-heading-14">{group.title}</p>
                <p className="text-label-12 text-gray-900">{group.description}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {group.fields.map((f) => (
                  <Field key={f.key} label={FIELD_LABELS[f.key]} param={f.key} unit={f.unit} help={f.help}>
                    <NumInput
                      ariaLabel={FIELD_LABELS[f.key]}
                      value={form[f.key] === null ? null : PCT_KEYS.has(f.key) ? round12((form[f.key] as number) * 100) : form[f.key]}
                      step={f.whole ? 1 : "any"}
                      onChange={(v) => setForm((s) => ({ ...s, [f.key]: v === null ? null : PCT_KEYS.has(f.key) ? v / 100 : v }))}
                    />
                  </Field>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {issues.length === 0 && (
        <Card title="Derived values" description="Calculated from the inputs, as in the workbook.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Derived label="PCS power" value={`${fmt(dayaPcsMw(input))} MW`} />
            <Derived
              label="C-rate check"
              value={cRateOk(input) ? "OK" : "Power exceeds C-rate"}
              tone={cRateOk(input) ? "ok" : "warn"}
            />
            <Derived label="Total CAPEX" value={`${fmt(capexTotal(input))} USD`} />
            <Derived label="Base PLTGU fuel cost" value={`${fmt(fuelCostDasar(input))} USD/MWh`} />
            <Derived label="PLTGU variable O&M" value={`${fmt(omVariabelRpKwh(input))} Rp/kWh`} />
          </div>
        </Card>
      )}

      {result && (
        <>
          <PfChart
            title="Cash flow"
            description="Cumulative present value of net cash (feasibility basis) and cumulative net cash flow to equity, per year."
            x={result.years}
            xLabel="t"
            xUnit="year"
            plotHeight={300}
            plots={[
              {
                title: "Cumulative cash",
                unit: "M USD",
                series: [
                  { key: "pv", label: "Cumulative PV", color: SERIES.blue, values: result.table["Cumulative PV net cash (USD)"].map((v) => v / 1e6) },
                  {
                    key: "equity",
                    label: "Cumulative equity",
                    color: SERIES.orange,
                    values: result.table["Cumulative net cash flow (USD)"].map((v) => v / 1e6),
                  },
                ],
              },
              {
                title: "Annual revenue and cost",
                unit: "M USD",
                series: [
                  { key: "rev", label: "Revenue", color: SERIES.aqua, values: result.table["Gross revenue (USD)"].map((v) => v / 1e6) },
                  { key: "cost", label: "BESS cost", color: SERIES.ink, values: result.table["Total BESS cost (USD)"].map((v) => v / 1e6) },
                ],
              },
            ]}
            titleBlock={{ middle: "Chart: BESS feasibility cash flow", right: `NPV ${usd(result.npv)} USD · IRR ${result.irr === null ? "—" : `${fmt(result.irr * 100)} %`}` }}
          />

          <Card
            title="Cash-flow table"
            description={`Years 0–${input.umur_proyek}; ${result.repexBlocks} augmentation block${result.repexBlocks === 1 ? "" : "s"}. Negative values in brackets.`}
            bodyClassName="p-0"
            aside={
              <>
                <Button size="sm" onClick={() => setAllRows((v) => !v)}>
                  {allRows ? "Key rows" : `All rows (${Object.keys(result.table).length})`}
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
                    {result.years.map((y) => (
                      <th key={y} className="px-3 py-2 text-right font-medium whitespace-nowrap">
                        {y}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([name, values]) => (
                    <tr key={name} className="border-t border-gray-alpha-400">
                      <td className="sticky left-0 z-10 max-w-72 truncate bg-background-100 px-4 py-1.5" title={name}>
                        {name}
                      </td>
                      {values.map((v, i) => (
                        <td key={i} className={`px-3 py-1.5 text-right whitespace-nowrap ${v < 0 ? "text-red-900" : ""}`}>
                          {cell(name, v)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}

function Derived({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md bg-background-200 p-3 shadow-border">
      <span className="text-label-12 text-gray-900">{label}</span>
      <span className={`truncate text-label-14 font-medium tabular-nums ${tone === "warn" ? "text-amber-900" : tone === "ok" ? "text-green-900" : ""}`}>
        {value}
      </span>
    </div>
  );
}

// Percent display without float noise (0.065 × 100 = 6.500000000000001).
const round12 = (x: number) => Math.round(x * 1e12) / 1e12;

// Table cells: flags and factors with decimals, money rounded, negatives in brackets.
function cell(name: string, v: number) {
  const small = /flag|rate|factor|tariff|price|per MWh|\(MW\)|\(MWh/i.test(name);
  const text = small ? fmt(Math.abs(v)) : Math.round(Math.abs(v)).toLocaleString("en-US");
  return v < 0 ? `(${text})` : text;
}
