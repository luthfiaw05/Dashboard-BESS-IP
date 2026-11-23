// The feasibility workbook ("Analisis Kelayakan BESS IP") as a live model: its own formulas run
// in src/lib/excel/engine.ts; this file only reads the workbook's structure, so rows added to
// a later version appear without code changes. Two layouts:
//  - 30 Oct 2026: inputs in 1_Input, scenarios in 5_Summary and the 4… sheets.
//  - 16 Nov 2026: inputs in 1a_Input + 1b_Skenario, one model (3_Financial Model BESS),
//    result in 4_Summary column D.
import { Engine, XErr, workbookFromCells, type Scalar, type WorkbookData } from "./excel/engine.ts";
import { parseAddress } from "./excel/formula.ts";
import { readXlsx, type XlsxCell } from "./xlsx.ts";

export const INPUT_SHEET = "1_Input";
export const SUMMARY_SHEET = "5_Summary";
export const TECHNICAL_SHEET = "3_Technical";

type Layout = "v1" | "v2";
const V1 = { inputs: [INPUT_SHEET], summary: SUMMARY_SHEET };
const V2 = { inputs: ["1a_Input", "1b_Skenario"], summary: "4_Summary", model: "3_Financial Model BESS" };

export type InputField = {
  kind: "field";
  no: string;
  label: string;
  unit: string;
  addr: string; // value cell in column D: "D10" (30 Oct) or "1b_Skenario!D10" (16 Nov)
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
export type YearRow = { row: number; no: string; label: string; unit: string; total: string | null; context: string };

export type FeasibilityModel = {
  name: string;
  layout: Layout;
  inputSheet: string; // sheet of a bare input key ("D10")
  summarySheet: string;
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
  const layout: Layout = book.sheets.includes(V2.inputs[0]) ? "v2" : "v1";
  const L = layout === "v2" ? V2 : V1;
  for (const required of [...L.inputs, L.summary])
    if (!book.sheets.includes(required))
      throw new Error(`This workbook has no sheet "${required}" (needs the 30 October or 16 November 2026 layout).`);
  const cells = new Map<string, Map<string, XlsxCell>>();
  for (const s of book.sheets) cells.set(s, await book.read(s));
  const data = workbookFromCells(cells);
  const engine = new Engine(data);
  const raw = (sheet: string, addr: string) => data.get(sheet)?.get(addr);

  // ---- inputs (A = number, B = item, C = unit, D = value) of each input sheet. In the
  // 16 Nov layout the scenario sheet's numbers get an "S" so they don't clash with 1a_Input.
  const inputs: InputRow[] = [];
  for (const [k, sheet] of L.inputs.entries()) {
    const prefix = layout === "v2" && k > 0 ? "S" : "";
    let context = ""; // the second-level heading (e.g. the plant) a field belongs to
    for (const r of rowsOf(data, sheet)) {
      if (r < 3) continue;
      const bare = text(raw(sheet, `A${r}`)?.value ?? null);
      const no = bare ? prefix + bare : "";
      const label = text(raw(sheet, `B${r}`)?.value ?? null);
      const unit = text(raw(sheet, `C${r}`)?.value ?? null);
      const d = raw(sheet, `D${r}`);
      if (!label || !no) continue;
      if (!unit && !(d && (d.formula || (d.value !== null && d.value !== "")))) {
        inputs.push({ kind: /^S?\d+$/.test(no) ? "section" : "group", no, label });
        if (/^S?\d+\.\d+$/.test(no)) context = label;
        else if (/^S?\d+$/.test(no)) context = "";
        continue;
      }
      const value = d ? (d.formula ? engine.get(sheet, `D${r}`) : d.value) : null;
      const u = unit.toUpperCase();
      // Text value with its options in the description: "SURALAYA 3 || LABUAN 1&2".
      const listed =
        typeof value === "string" && !d?.formula
          ? text(raw(sheet, `E${r}`)?.value ?? null)
              .split("||")
              .map((o) => o.split(":")[0].trim())
              .filter((o) => o && o.length <= 24)
          : [];
      const textChoice = listed.length >= 2 && listed.some((o) => o.toUpperCase() === String(value).toUpperCase());
      const type: InputField["type"] =
        u === "ON/OFF"
          ? "toggle"
          : (u.includes("/") && /^[A-Z]+\/[A-Z]+$/.test(u) && typeof value === "string") || textChoice
            ? "choice"
            : unit.startsWith("%")
              ? "percent"
              : "number";
      inputs.push({
        kind: "field",
        no,
        label,
        unit,
        addr: layout === "v2" ? `${sheet}!D${r}` : `D${r}`,
        context,
        calculated: Boolean(d?.formula),
        type,
        options: type === "choice" ? (textChoice ? listed.map((o) => o.toUpperCase()) : u.split("/")) : undefined,
      });
    }
  }

  // ---- scenarios
  const scenarios: Scenario[] = [];
  if (layout === "v2") {
    // One financial model, configured by 1b_Skenario; 4_Summary column D is its result.
    scenarios.push({
      column: "D",
      name: "BESS financial model",
      site: text(engine.get(L.summary, "D2")),
      sheet: V2.model,
      tariffAddr: null,
      tariffs: [],
    });
  } else {
    // 5_Summary: scenario columns from D, named in row 2, site in row 3, one 4… sheet each.
    const scenarioSheets = book.sheets.filter((s) => /^4/.test(s));
    for (let c = 4; ; c++) {
      const col = String.fromCharCode(64 + c);
      const title = text(raw(L.summary, `${col}2`)?.value ?? null);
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
      scenarios.push({ column: col, name: title, site: text(raw(L.summary, `${col}3`)?.value ?? null), sheet, tariffAddr, tariffs });
    }
  }

  // ---- summary rows (stop at a year table: a row whose item reads "ITEM")
  const summary: SummaryRow[] = [];
  for (const r of rowsOf(data, L.summary)) {
    if (r < 4) continue;
    const label = text(raw(L.summary, `B${r}`)?.value ?? null);
    if (/^item$/i.test(label)) break;
    if (!label || /net cashflow|kumulatif/i.test(label)) continue;
    const unit = text(raw(L.summary, `C${r}`)?.value ?? null);
    const hasValue = scenarios.some((s) => {
      const c = raw(L.summary, `${s.column}${r}`);
      return Boolean(c && (c.formula || (c.value !== null && c.value !== "")));
    });
    summary.push({ no: text(raw(L.summary, `A${r}`)?.value ?? null), label, unit, row: r, heading: !hasValue });
  }

  // ---- year columns of the scenario sheets (row 3 from column E)
  const first = scenarios[0]?.sheet ?? book.sheets[0];
  const years: number[] = [];
  for (let c = parseAddress("E3").col; ; c++) {
    const v = engine.get(first, `${colName(c)}3`);
    const y = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : null;
    if (y === null) break;
    years.push(y);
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
    layout,
    inputSheet: L.inputs[0],
    summarySheet: L.summary,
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
  let context = ""; // the plant a row belongs to: the last "1.2 PLTU …" heading without values
  for (const r of rowsOf(model.data, sheet)) {
    if (r <= 3) continue;
    const label = text(model.engine.get(sheet, `B${r}`));
    if (!label) continue;
    if (!model.data.get(sheet)?.has(`E${r}`)) {
      const no = text(model.engine.get(sheet, `A${r}`));
      if (/^\d+\.\d+$/.test(no)) context = label;
      else if (/^\d+$/.test(no)) context = "";
      continue;
    }
    out.push({
      row: r,
      no: text(model.engine.get(sheet, `A${r}`)),
      label,
      unit: text(model.engine.get(sheet, `C${r}`)),
      total: model.data.get(sheet)?.get(`D${r}`)?.formula ? `D${r}` : null,
      context,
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
  const before = getInput(model, addr);
  const f = (x: number) => {
    setInput(model, addr, x);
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
    setInput(model, addr, before);
  }
}

// The scenario's IRR as a number; no IRR (all cash flows of one sign) counts as −∞,
// i.e. "below any target", which is what a too-low tariff produces.
export function irrOf(model: FeasibilityModel, scenario: Scenario): number {
  const row = summaryRow(model, /^irr/i);
  const v = row ? summaryValue(model, scenario, row.row) : null;
  return typeof v === "number" ? v : Number.NEGATIVE_INFINITY;
}

// Tariff or LCOS `addr` at which the scenario reaches IRR = `target` (a fraction, 0.12 = 12 %):
// where the NPV at the target rate is zero, as the workbook's own Target-IRR macro does.
export function tariffForIrr(model: FeasibilityModel, scenario: Scenario, addr: string, target: number): number | null {
  const cash = yearRows(model, scenario.sheet).find((r) => /^net cashflow$/i.test(r.label));
  if (cash) return solveInput(model, addr, () => npvAt(model, scenario, cash.row, target), 0, 1e-6);
  return solveInput(model, addr, () => irrOf(model, scenario), target, 1e-10);
}

// The price a target IRR is solved on. 30 Oct layout: the scenario's "TARIF …" rows.
// 16 Nov layout: the BESS LCOS (USD/kWh) of the run sheet (cell "LCOS BESS", D48), which
// 1b_Skenario adds to the plants' HPP (HPP BESS, D80 and D110): the price of the extra energy.
export function serviceTariffs(model: FeasibilityModel, scenario: Scenario): Tariff[] {
  if (model.layout !== "v2") return scenario.tariffs;
  const run = [...model.data.keys()].find((s) => /^5_RUN/i.test(s));
  if (!run) return [];
  for (const r of rowsOf(model.data, run))
    if (/^lcos bess$/i.test(text(model.data.get(run)?.get(`A${r}`)?.value ?? null)) && !model.data.get(run)?.get(`D${r}`)?.formula)
      return [{ addr: `${run}!D${r}`, label: "LCOS BESS", unit: text(model.data.get(run)?.get(`C${r}`)?.value ?? null) || "USD/kWh" }];
  return [];
}

// NPV of the scenario's net cash flow at `rate`, year 0 undiscounted (Excel: NPV(r, year 1…) + year 0).
// Zero exactly when the IRR equals `rate`, and defined even where Excel's IRR does not converge.
function npvAt(model: FeasibilityModel, scenario: Scenario, row: number, rate: number): number {
  const years = model.yearColumns.years;
  return yearValues(model, scenario.sheet, row).reduce<number>((sum, v, i) => sum + (typeof v === "number" ? v : 0) / (1 + rate) ** (years[i] - years[0]), 0);
}

// Load-shifting tariff at which the scenario's NPV is zero (the workbook's Goal Seek).
export function breakEvenTariff(model: FeasibilityModel, scenario: Scenario): number | null {
  const npvRow = summaryRow(model, /^npv/i);
  if (!scenario.tariffAddr || !npvRow) return null;
  return solveInput(
    model,
    scenario.tariffAddr,
    () => {
      const v = summaryValue(model, scenario, npvRow.row);
      return typeof v === "number" ? v : Number.NaN;
    },
    0,
  );
}

// ----------------------------------------------------------------------- inputs by key
// Input keys: "D10" (30 Oct layout, on 1_Input) or "1b_Skenario!D10" (16 Nov layout).
export function splitKey(model: FeasibilityModel, key: string): [string, string] {
  const i = key.lastIndexOf("!");
  return i < 0 ? [model.inputSheet, key] : [key.slice(0, i), key.slice(i + 1)];
}
export function getInput(model: FeasibilityModel, key: string): Scalar {
  const [s, a] = splitKey(model, key);
  return model.engine.get(s, a);
}
export function setInput(model: FeasibilityModel, key: string, value: Scalar) {
  const [s, a] = splitKey(model, key);
  model.engine.set(s, a, value);
}
export function summaryValue(model: FeasibilityModel, scenario: Scenario, row: number): Scalar {
  return model.engine.get(model.summarySheet, `${scenario.column}${row}`);
}

const fieldBy = (model: FeasibilityModel, test: (f: InputField) => boolean) =>
  model.inputs.find((r): r is InputField => r.kind === "field" && test(r));
const numOf = (v: Scalar) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ------------------------------------------------------------------ a run case's values
// What a technically feasible run case hands to the workbook.
export type RunCase = {
  name: string;
  energyMwh: number;
  powerMw: number | null;
  /** Capacity factor per generator id from the run, as a fraction (0.6046). */
  unitCf?: Record<string, number>;
  /** BESS charging energy per year from the run's dispatch (MWh/yr). */
  chargeMwhPerYear?: number | null;
};

// Plants of the 16 Nov layout, matched to model generator ids by name.
const PLANTS: { key: string; match: RegExp }[] = [
  { key: "SRLY3", match: /SURALAYA|SRLY/i },
  { key: "LBHN1", match: /LABUAN\s*1\b|LBHN_?1|BLB1/i },
  { key: "LBHN2", match: /LABUAN\s*2\b|LBHN_?2|BLB2/i },
  { key: "CLGN", match: /CILEGON|CLGN/i },
];
const plantOf = (text: string) => PLANTS.find((p) => p.match.test(text))?.key ?? null;

/** Writes a run case into the workbook's inputs. Returns what was set, for the page to show. */
export function applyRunCase(model: FeasibilityModel, c: RunCase, rtePct: number | null): string[] {
  const done: string[] = [];
  const set = (f: InputField | undefined, v: number, what: string) => {
    if (!f) return;
    setInput(model, f.addr, v);
    done.push(what);
  };
  if (model.layout === "v1") {
    set(fieldBy(model, (f) => f.no === "5.1"), c.energyMwh, "BESS capacity (5.1)");
    if (rtePct !== null) set(fieldBy(model, (f) => f.no === "5.3"), rtePct / 100, "round-trip efficiency (5.3)");
    return done;
  }
  set(fieldBy(model, (f) => f.no.startsWith("S") && /^kapasitas bess$/i.test(f.label)), c.energyMwh, "BESS capacity");
  if (c.powerMw !== null) set(fieldBy(model, (f) => f.no.startsWith("S") && /^daya pcs/i.test(f.label)), c.powerMw, "PCS power");
  if (rtePct !== null) set(fieldBy(model, (f) => !f.no.startsWith("S") && /round-trip efficiency/i.test(f.label)), rtePct / 100, "round-trip efficiency");
  // Target CF of each plant = the CF the run reached for that unit; plants absent from the run
  // get no target (the workbook then keeps their existing CF: no extra energy).
  if (c.unitCf) {
    const byPlant = new Map<string, number>();
    for (const [id, cf] of Object.entries(c.unitCf)) {
      const p = plantOf(id);
      if (p) byPlant.set(p, Math.max(byPlant.get(p) ?? 0, cf));
    }
    for (const f of model.inputs) {
      if (f.kind !== "field" || !f.no.startsWith("S")) continue;
      if (!/^target cf$|^penyesuaian cf$/i.test(f.label)) continue;
      const p = plantOf(f.context);
      if (!p) continue;
      setInput(model, f.addr, byPlant.get(p) ?? 0);
    }
    done.push("target CF per plant");
  }
  return done;
}

// ------------------------------------------------------------------------- CF cap
// The 16 Nov financial model credits the BESS with DMN × (CF with BESS − existing CF) × 8760
// for every plant, whatever the BESS size. A BESS cannot enable more extra plant energy than
// it absorbs, so the extra energy is capped at the BESS's yearly charging energy (from the
// run's dispatch, or capacity × DoD × days per year without a run). Each plant's "CF with
// BESS" is scaled down by the same factor; the workbook's own formulas do the rest.
export type CfCap = {
  requestedMwh: number; // extra energy per year the workbook would credit (year 1)
  capMwh: number; // what the BESS can absorb per year
  creditedMwh: number;
  source: "run" | "capacity";
  factor: number; // credited ÷ requested (1 = not capped)
};

type CfRows = { existing: number; withBess: number; improvement: number };

function cfRows(model: FeasibilityModel): CfRows[] {
  const sheet = V2.model;
  const rows = rowsOf(model.data, sheet).map((r) => ({ r, label: text(model.engine.get(sheet, `B${r}`)) }));
  const out: CfRows[] = [];
  for (const { r, label } of rows) {
    if (!/^existing cf/i.test(label)) continue;
    const withBess = rows.find((x) => x.r > r && /^cf with bess/i.test(x.label))?.r;
    const improvement = rows.find((x) => x.r > r && /^energy sales improvement/i.test(x.label))?.r;
    if (withBess && improvement) out.push({ existing: r, withBess, improvement });
  }
  return out;
}

export function applyCfCap(model: FeasibilityModel, chargeMwhPerYear: number | null): CfCap | null {
  if (model.layout !== "v2") return null;
  const e = model.engine;
  const sheet = V2.model;
  const cols = model.yearColumns;
  const c0 = parseAddress(`${cols.first}1`).col;
  const plants = cfRows(model);
  if (!plants.length) return null;

  let source: CfCap["source"] = "run";
  let cap = chargeMwhPerYear;
  if (cap === null || !Number.isFinite(cap)) {
    source = "capacity";
    const capacity = numOf(getInput(model, fieldBy(model, (f) => f.no.startsWith("S") && /^kapasitas bess$/i.test(f.label))?.addr ?? ""));
    const dod = numOf(getInput(model, fieldBy(model, (f) => /depth of discharge/i.test(f.label))?.addr ?? ""));
    const days = numOf(getInput(model, fieldBy(model, (f) => /hari operasi per tahun/i.test(f.label))?.addr ?? "")) ?? 365;
    cap = (capacity ?? 0) * (dod ?? 1) * days; // one full cycle a day
  }
  cap = Math.max(0, cap);

  // Uncapped values first (the cache is clean: callers apply inputs, then this).
  const yearsN = cols.years.length;
  const read = (row: number, i: number) => numOf(e.get(sheet, `${colName(c0 + i)}${row}`)) ?? 0;
  const before = plants.map((p) => ({
    existing: Array.from({ length: yearsN }, (_, i) => read(p.existing, i)),
    withBess: Array.from({ length: yearsN }, (_, i) => read(p.withBess, i)),
    extra: Array.from({ length: yearsN }, (_, i) => read(p.improvement, i)),
  }));
  let requested1 = 0;
  let credited1 = 0;
  for (let i = 0; i < yearsN; i++) {
    const total = before.reduce((s, b) => s + b.extra[i], 0);
    const k = total > cap ? cap / total : 1;
    if (requested1 === 0 && total > 0) {
      requested1 = total;
      credited1 = total * k;
    }
    if (k >= 1) continue;
    plants.forEach((p, j) => {
      const b = before[j];
      e.set(sheet, `${colName(c0 + i)}${p.withBess}`, b.existing[i] + (b.withBess[i] - b.existing[i]) * k);
    });
  }
  return {
    requestedMwh: requested1,
    capMwh: cap,
    creditedMwh: credited1,
    source,
    factor: requested1 > 0 ? credited1 / requested1 : 1,
  };
}
