// The feasibility workbook ("Analisis Kelayakan BESS IP", 30 Oct 2026 layout) as a live model:
// its own formulas run in src/lib/excel/engine.ts; this file only reads the workbook's
// structure (inputs in 1_Input, scenarios in 5_Summary and the 4… sheets, years in row 3),
// so rows added to a later version appear without code changes.
import { Engine, XErr, workbookFromCells, type Scalar, type WorkbookData } from "./excel/engine.ts";
import { parseAddress } from "./excel/formula.ts";
import { readXlsx, type XlsxCell } from "./xlsx.ts";

export const INPUT_SHEET = "1_Input";
export const SUMMARY_SHEET = "5_Summary";
export const TECHNICAL_SHEET = "3_Technical";

export type InputField = {
  kind: "field";
  no: string;
  label: string;
  unit: string;
  addr: string; // value cell in column D
  context: string; // second-level heading, e.g. the plant, or ""
  calculated: boolean; // a formula: shown, never edited
  type: "number" | "percent" | "toggle" | "choice";
  options?: string[];
};
export type InputHeading = { kind: "section"; no: string; label: string } | { kind: "group"; no: string; label: string };
export type InputRow = InputHeading | InputField;

export type SummaryRow = { no: string; label: string; unit: string; row: number; heading: boolean };
export type Tariff = { addr: string; label: string; unit: string }; // an input cell of 1_Input
export type Scenario = { column: string; name: string; site: string; sheet: string; tariffAddr: string | null; tariffs: Tariff[] };
export type YearRow = { row: number; no: string; label: string; unit: string; total: string | null };

export type FeasibilityModel = {
  name: string;
  engine: Engine;
  data: WorkbookData;
  inputs: InputRow[];
  summary: SummaryRow[];
  scenarios: Scenario[];
  yearColumns: { first: string; last: string; years: number[] };
  // Formula check at load: every formula recomputed vs the value Excel saved.
  check: { formulas: number; identical: number };
};

const colName = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const text = (v: Scalar) => (v === null || v instanceof XErr ? "" : String(v)).trim();
const rowsOf = (data: WorkbookData, sheet: string) => {
  const rows = new Set<number>();
  for (const addr of data.get(sheet)?.keys() ?? []) rows.add(parseAddress(addr).row);
  return [...rows].sort((a, b) => a - b);
};

export async function openFeasibilityWorkbook(buffer: ArrayBuffer, name: string): Promise<FeasibilityModel> {
  const book = await readXlsx(buffer);
  for (const required of [INPUT_SHEET, SUMMARY_SHEET])
    if (!book.sheets.includes(required)) throw new Error(`This workbook has no sheet "${required}" (needs the 30 October 2026 layout).`);
  const cells = new Map<string, Map<string, XlsxCell>>();
  for (const s of book.sheets) cells.set(s, await book.read(s));
  const data = workbookFromCells(cells);
  const engine = new Engine(data);
  const raw = (sheet: string, addr: string) => data.get(sheet)?.get(addr);

  // ---- inputs (1_Input: A = number, B = item, C = unit, D = value)
  const inputs: InputRow[] = [];
  let context = ""; // the second-level heading (e.g. the plant) a field belongs to
  for (const r of rowsOf(data, INPUT_SHEET)) {
    if (r < 3) continue;
    const no = text(raw(INPUT_SHEET, `A${r}`)?.value ?? null);
    const label = text(raw(INPUT_SHEET, `B${r}`)?.value ?? null);
    const unit = text(raw(INPUT_SHEET, `C${r}`)?.value ?? null);
    const d = raw(INPUT_SHEET, `D${r}`);
    if (!label) continue;
    if (!unit && !(d && (d.formula || d.value !== null))) {
      inputs.push({ kind: /^\d+$/.test(no) ? "section" : "group", no, label });
      if (/^\d+\.\d+$/.test(no)) context = label;
      else if (/^\d+$/.test(no)) context = "";
      continue;
    }
    const value = d ? (d.formula ? engine.get(INPUT_SHEET, `D${r}`) : d.value) : null;
    const u = unit.toUpperCase();
    const type: InputField["type"] =
      u === "ON/OFF" ? "toggle" : u.includes("/") && /^[A-Z]+\/[A-Z]+$/.test(u) && typeof value === "string" ? "choice" : unit.startsWith("%") ? "percent" : "number";
    inputs.push({
      kind: "field",
      no,
      label,
      unit,
      addr: `D${r}`,
      context,
      calculated: Boolean(d?.formula),
      type,
      options: type === "choice" ? u.split("/") : undefined,
    });
  }

  // ---- summary (5_Summary: scenario columns from D, named in row 2, site in row 3)
  const scenarios: Scenario[] = [];
  const scenarioSheets = book.sheets.filter((s) => /^4/.test(s));
  for (let c = 4; ; c++) {
    const col = String.fromCharCode(64 + c);
    const title = text(raw(SUMMARY_SHEET, `${col}2`)?.value ?? null);
    if (!/skenario|scenario/i.test(title)) break;
    const sheet = scenarioSheets[scenarios.length];
    if (!sheet) break;
    // The tariffs this scenario earns from (rows "TARIF …" of its sheet), each being the
    // 1_Input cell its year-1 formula refers to. In sheet order: energy, smoothing, black start.
    const tariffs: Tariff[] = [];
    let tariffAddr: string | null = null;
    const tariffRows = [...(data.get(sheet) ?? [])]
      .filter(([addr, cell]) => addr.startsWith("B") && /^tarif/i.test(text(cell.value)))
      .map(([addr, cell]) => ({ row: parseAddress(addr).row, label: text(cell.value) }))
      .sort((a, b) => a.row - b.row);
    for (const t of tariffRows) {
      const ref = /'?1_Input'?!\$?D\$?(\d+)/.exec(raw(sheet, `E${t.row}`)?.formula ?? "")?.[1];
      if (!ref || tariffs.some((x) => x.addr === `D${ref}`)) continue;
      const field = inputs.find((r): r is InputField => r.kind === "field" && r.addr === `D${ref}`);
      tariffs.push({ addr: `D${ref}`, label: field?.label ?? t.label, unit: field?.unit ?? "" });
      if (/tarif jual energi/i.test(t.label)) tariffAddr = `D${ref}`;
    }
    scenarios.push({ column: col, name: title, site: text(raw(SUMMARY_SHEET, `${col}3`)?.value ?? null), sheet, tariffAddr, tariffs });
  }
  const summary: SummaryRow[] = [];
  for (const r of rowsOf(data, SUMMARY_SHEET)) {
    if (r < 4) continue;
    const label = text(raw(SUMMARY_SHEET, `B${r}`)?.value ?? null);
    if (!label || /net cashflow|kumulatif/i.test(label) || /^item$/i.test(label)) continue;
    const unit = text(raw(SUMMARY_SHEET, `C${r}`)?.value ?? null);
    const hasValue = scenarios.some((s) => raw(SUMMARY_SHEET, `${s.column}${r}`));
    summary.push({ no: text(raw(SUMMARY_SHEET, `A${r}`)?.value ?? null), label, unit, row: r, heading: !hasValue });
  }

  // ---- year columns of the scenario sheets (row 3 from column E)
  const first = scenarios[0]?.sheet ?? book.sheets[0];
  const years: number[] = [];
  for (let c = parseAddress("E3").col; ; c++) {
    const v = engine.get(first, `${colName(c)}3`);
    if (typeof v !== "number") break;
    years.push(v);
  }

  // ---- formula check against the values Excel saved
  let formulas = 0;
  let identical = 0;
  for (const [sheet, sc] of data)
    for (const [addr, cell] of sc) {
      if (!cell.formula) continue;
      formulas++;
      const a = engine.get(sheet, addr);
      const b = cell.value;
      if (
        typeof a === "number" && typeof b === "number"
          ? Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)) + 1e-6
          : String(a ?? "") === String(b ?? "") || (a === null && b === 0)
      )
        identical++;
    }

  return {
    name,
    engine,
    data,
    inputs,
    summary,
    scenarios,
    yearColumns: { first: "E", last: colName(parseAddress("E3").col + years.length - 1), years },
    check: { formulas, identical },
  };
}

// Rows of a sheet that carry yearly values (column E onward), with their labels.
export function yearRows(model: FeasibilityModel, sheet: string): YearRow[] {
  const out: YearRow[] = [];
  for (const r of rowsOf(model.data, sheet)) {
    if (r <= 3) continue;
    const label = text(model.engine.get(sheet, `B${r}`));
    if (!label || !model.data.get(sheet)?.has(`E${r}`)) continue;
    out.push({
      row: r,
      no: text(model.engine.get(sheet, `A${r}`)),
      label,
      unit: text(model.engine.get(sheet, `C${r}`)),
      total: model.data.get(sheet)?.get(`D${r}`)?.formula ? `D${r}` : null,
    });
  }
  return out;
}

export function yearValues(model: FeasibilityModel, sheet: string, row: number): Scalar[] {
  return model.engine.row(sheet, row, model.yearColumns.first, model.yearColumns.last);
}

// Summary rows by meaning, found by label (stable across versions).
export function summaryRow(model: FeasibilityModel, pattern: RegExp): SummaryRow | undefined {
  return model.summary.find((r) => pattern.test(r.label));
}

// Goal Seek: the value (≥ 0) of input `addr` at which `measure` equals `target`.
// Brackets from 0 upward (doubling), then bisects. The input's current value is restored
// afterwards. Returns null when no value up to a very large bound reaches the target
// (for example a tariff of a service that is switched off).
export function solveInput(model: FeasibilityModel, addr: string, measure: () => number, target: number, tolerance = 0): number | null {
  const engine = model.engine;
  const before = engine.get(INPUT_SHEET, addr);
  const f = (x: number) => {
    engine.set(INPUT_SHEET, addr, x);
    return measure() - target;
  };
  try {
    let lo = 0;
    let flo = f(lo);
    if (flo === 0) return 0;
    let hi = Math.max(1, typeof before === "number" ? Math.abs(before) * 2 : 1);
    let fhi = f(hi);
    for (let i = 0; i < 60 && !Number.isNaN(fhi) && Math.sign(fhi) === Math.sign(flo); i++) {
      lo = hi;
      flo = fhi;
      hi *= 2;
      fhi = f(hi);
    }
    if (Number.isNaN(flo) || Number.isNaN(fhi) || Math.sign(flo) === Math.sign(fhi)) return null;
    for (let i = 0; i < 200 && hi - lo > 1e-14 * hi; i++) {
      const mid = (lo + hi) / 2;
      const fm = f(mid);
      if (Math.abs(fm) <= tolerance) return mid;
      if (Number.isNaN(fm)) return null;
      if (Math.sign(fm) === Math.sign(flo)) {
        lo = mid;
        flo = fm;
      } else hi = mid;
    }
    return (lo + hi) / 2;
  } finally {
    engine.set(INPUT_SHEET, addr, before);
  }
}

// The scenario's IRR as a number; no IRR (all cash flows of one sign) counts as −∞,
// i.e. "below any target", which is what a too-low tariff produces.
export function irrOf(model: FeasibilityModel, scenario: Scenario): number {
  const row = summaryRow(model, /^irr/i);
  const v = row ? model.engine.get(SUMMARY_SHEET, `${scenario.column}${row.row}`) : null;
  return typeof v === "number" ? v : Number.NEGATIVE_INFINITY;
}

// Tariff `addr` at which the scenario reaches IRR = `target` (a fraction, 0.12 = 12 %).
export function tariffForIrr(model: FeasibilityModel, scenario: Scenario, addr: string, target: number): number | null {
  return solveInput(model, addr, () => irrOf(model, scenario), target, 1e-10);
}

// Load-shifting tariff at which the scenario's NPV is zero (the workbook's Goal Seek).
export function breakEvenTariff(model: FeasibilityModel, scenario: Scenario): number | null {
  const npvRow = summaryRow(model, /^npv/i);
  if (!scenario.tariffAddr || !npvRow) return null;
  return solveInput(
    model,
    scenario.tariffAddr,
    () => {
      const v = model.engine.get(SUMMARY_SHEET, `${scenario.column}${npvRow.row}`);
      return typeof v === "number" ? v : Number.NaN;
    },
    0,
  );
}
