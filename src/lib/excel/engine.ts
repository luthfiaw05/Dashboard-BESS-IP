// Recalculation engine for an Excel workbook's formulas. Cells are evaluated on demand and
// cached; changing an input clears the cache. Excel semantics for the functions the BESS
// feasibility workbook uses (IF, AND, OR, NOT, SUM, MIN, MAX, AVERAGE, MOD, ROUND, ABS,
// IFERROR, UPPER, INDEX, MATCH, LET, PMT, IPMT, PPMT, SLN, IRR, NPV) and for empty cells,
// text, booleans, errors and array arguments. scripts/feasibility-engine-check.mts recomputes
// every formula of the workbook and compares it with the value Excel saved.
import { address, parse, parseAddress, shiftFormula, type Node, type Ref } from "./formula.ts";

export class XErr {
  readonly code: string;
  constructor(code: string) {
    this.code = code;
  }
  toString() {
    return this.code;
  }
}
export type Scalar = number | string | boolean | XErr | null; // null = empty cell
type Arr = { arr: Scalar[][] };
type Value = Scalar | Arr;

export type SheetCells = Map<string, { value: Scalar; formula?: string }>;
export type WorkbookData = Map<string, SheetCells>;

const isArr = (v: Value): v is Arr => typeof v === "object" && v !== null && "arr" in v;
const err = (code: string) => new XErr(code);
const DIV0 = "#DIV/0!";
const VALUE = "#VALUE!";
const NA = "#N/A";
const NUM = "#NUM!";
const REF = "#REF!";

// --------------------------------------------------------------------------- coercion
function toNum(v: Scalar): number | XErr {
  if (v instanceof XErr) return v;
  if (v === null) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  const t = v.trim();
  if (t === "") return err(VALUE);
  const n = Number(t);
  return Number.isFinite(n) ? n : err(VALUE);
}

function toBool(v: Scalar): boolean | XErr {
  if (v instanceof XErr) return v;
  if (v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  const u = v.toUpperCase();
  return u === "TRUE" ? true : u === "FALSE" ? false : err(VALUE);
}

// Excel "General" format for numbers turned into text (15 significant digits).
export function numberText(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  const s = String(Number(n.toPrecision(15)));
  return s.includes("e") ? s.replace("e", "E") : s;
}

function toText(v: Scalar): string | XErr {
  if (v instanceof XErr) return v;
  if (v === null) return "";
  if (typeof v === "number") return numberText(v);
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return v;
}

// Excel ordering: numbers < text < booleans; text compares case-insensitively.
function compare(a: Scalar, b: Scalar): number {
  const rank = (x: Scalar) => (typeof x === "number" ? 0 : typeof x === "string" ? 1 : 2);
  if (a === null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b === null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (typeof a === "number" && typeof b === "number") return a === b ? 0 : a < b ? -1 : 1;
  if (typeof a === "string" && typeof b === "string") {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x === y ? 0 : x < y ? -1 : 1;
  }
  return Number(a) - Number(b);
}

// ------------------------------------------------------------------ array broadcasting
const asArr = (v: Value): Scalar[][] => (isArr(v) ? v.arr : [[v]]);
const first = (v: Value): Scalar => (isArr(v) ? (v.arr[0]?.[0] ?? null) : v);

function lift1(v: Value, f: (x: Scalar) => Scalar): Value {
  return isArr(v) ? { arr: v.arr.map((row) => row.map(f)) } : f(v);
}

function lift2(a: Value, b: Value, f: (x: Scalar, y: Scalar) => Scalar): Value {
  if (!isArr(a) && !isArr(b)) return f(a, b);
  const A = asArr(a);
  const B = asArr(b);
  const rows = Math.max(A.length, B.length);
  const cols = Math.max(A[0].length, B[0].length);
  const pick = (M: Scalar[][], r: number, c: number): Scalar => {
    const rr = M.length === 1 ? 0 : r;
    const cc = M[0].length === 1 ? 0 : c;
    // Out of bounds is #N/A; an empty cell inside the array stays empty (null).
    return rr < M.length && cc < (M[rr]?.length ?? 0) ? M[rr][cc] : err(NA);
  };
  return { arr: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => f(pick(A, r, c), pick(B, r, c)))) };
}

function arith(op: string, x: Scalar, y: Scalar): Scalar {
  const a = toNum(x);
  if (a instanceof XErr) return a;
  const b = toNum(y);
  if (b instanceof XErr) return b;
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return b === 0 ? err(DIV0) : a / b;
    case "^": {
      const r = a ** b;
      return Number.isFinite(r) ? r : err(NUM);
    }
  }
  return err(VALUE);
}

// ------------------------------------------------------------------ finance functions
function fv(rate: number, nper: number, pmt: number, pv: number, type: number) {
  if (rate === 0) return -(pv + pmt * nper);
  const g = (1 + rate) ** nper;
  return -(pv * g + (pmt * (1 + rate * type) * (g - 1)) / rate);
}
export function pmt(rate: number, nper: number, pv: number, fvv = 0, type = 0) {
  if (rate === 0) return -(pv + fvv) / nper;
  const g = (1 + rate) ** nper;
  return -(rate * (pv * g + fvv)) / ((1 + rate * type) * (g - 1));
}
export function ipmt(rate: number, per: number, nper: number, pv: number, fvv = 0, type = 0) {
  const payment = pmt(rate, nper, pv, fvv, type);
  let interest: number;
  if (per === 1) interest = type === 1 ? 0 : -pv;
  else interest = type === 1 ? fv(rate, per - 2, payment, pv, 1) - payment : fv(rate, per - 1, payment, pv, 0);
  return interest * rate;
}
function irr(values: number[], guess: number): number | XErr {
  const npvAt = (r: number) => values.reduce((s, v, t) => s + v / (1 + r) ** t, 0);
  const dnpv = (r: number) => values.reduce((s, v, t) => s - (t * v) / (1 + r) ** (t + 1), 0);
  if (!values.some((v) => v > 0) || !values.some((v) => v < 0)) return err(NUM);
  let r = guess;
  for (let i = 0; i < 100; i++) {
    const d = dnpv(r);
    if (d === 0 || !Number.isFinite(d)) break;
    const next = r - npvAt(r) / d;
    if (!Number.isFinite(next) || next <= -1) break;
    if (Math.abs(next - r) < 1e-14) return next;
    r = next;
  }
  // Newton did not settle: bracket and bisect on (-0.99, 10).
  let lo = -0.99;
  let hi = 10;
  let flo = npvAt(lo);
  if (flo * npvAt(hi) > 0) return err(NUM);
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const fm = npvAt(mid);
    if (Math.abs(hi - lo) < 1e-15) return mid;
    if (flo * fm <= 0) hi = mid;
    else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

// Round half away from zero, after removing binary noise (2.675 -> 2.68 as in Excel).
function round(x: number, digits: number) {
  const f = 10 ** digits;
  const y = Number((Math.abs(x) * f).toPrecision(15));
  return (Math.sign(x) * Math.round(y)) / f;
}

// SUMIFS criterion: "=x", "<>x", ">5", "<=5" or a plain value (equality, text case-insensitive).
function criterion(c: Scalar): (x: Scalar) => boolean {
  if (typeof c === "string") {
    const m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(c)!;
    const op = m[1] ?? "=";
    const rhsText = m[2];
    const rhsNum = rhsText.trim() !== "" && Number.isFinite(Number(rhsText)) ? Number(rhsText) : null;
    return (x) => {
      if (x instanceof XErr) return false;
      if (rhsNum !== null && typeof x === "number") {
        const d = x - rhsNum;
        return op === "=" ? d === 0 : op === "<>" ? d !== 0 : op === "<" ? d < 0 : op === ">" ? d > 0 : op === "<=" ? d <= 0 : d >= 0;
      }
      const xs = x === null ? "" : String(x).toLowerCase();
      const r = rhsText.toLowerCase();
      if (op === "=") return xs === r;
      if (op === "<>") return xs !== r;
      return false;
    };
  }
  return (x) => !(x instanceof XErr) && x !== null && compare(x, c) === 0;
}

// TEXT(value, format) for the formats the workbook uses: "0", "0.0", "0.00%", "#,##0.00" …
function formatText(v: number, fmt: string): string {
  const pct = fmt.includes("%");
  const x = pct ? v * 100 : v;
  const dec = /\.(0+)/.exec(fmt)?.[1].length ?? 0;
  const grouped = fmt.includes(",");
  const s = round(x, dec).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grouped });
  return s + (pct ? "%" : "");
}

// ------------------------------------------------------------------------- engine
type Scope = Map<string, Value>;

export class Engine {
  private formulas = new Map<string, Node>();
  private constants = new Map<string, Scalar>();
  private overrides = new Map<string, Scalar>();
  private cache = new Map<string, Scalar>();
  private busy = new Set<string>();
  readonly sheets: string[];

  constructor(book: WorkbookData) {
    this.sheets = [...book.keys()];
    for (const [sheet, cells] of book) {
      for (const [addr, cell] of cells) {
        const key = `${sheet}!${addr}`;
        // A formula that cannot be recomputed here (a link to another workbook, "[1]Sheet!A1")
        // keeps the value Excel saved with it, as Excel itself does until links are updated.
        if (cell.formula && /\[\d+\]/.test(cell.formula.replace(/"[^"]*"/g, ""))) {
          this.constants.set(key, cell.value);
        } else if (cell.formula) {
          try {
            this.formulas.set(key, parse(cell.formula));
          } catch {
            this.constants.set(key, cell.value);
          }
        }
        else this.constants.set(key, cell.value);
      }
    }
  }

  // Input change: overrides the cell (constant or formula) until reset.
  set(sheet: string, addr: string, value: Scalar) {
    this.overrides.set(`${sheet}!${addr}`, value);
    this.cache.clear();
  }

  reset() {
    this.overrides.clear();
    this.cache.clear();
  }

  isFormula(sheet: string, addr: string) {
    return this.formulas.has(`${sheet}!${addr}`);
  }

  get(sheet: string, addr: string): Scalar {
    const key = `${sheet}!${addr}`;
    if (this.overrides.has(key)) return this.overrides.get(key)!;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const node = this.formulas.get(key);
    if (!node) return this.constants.get(key) ?? null;
    if (this.busy.has(key)) return err(REF); // circular reference
    this.busy.add(key);
    let result: Scalar;
    try {
      result = first(this.eval(node, sheet, new Map()));
    } finally {
      this.busy.delete(key);
    }
    this.cache.set(key, result);
    return result;
  }

  // Values of a row from column `from` to `to` (inclusive), e.g. years 0..25.
  row(sheet: string, row: number, from: string, to: string): Scalar[] {
    const a = parseAddress(`${from}${row}`).col;
    const b = parseAddress(`${to}${row}`).col;
    return Array.from({ length: b - a + 1 }, (_, i) => this.get(sheet, address(a + i, row)));
  }

  private range(from: Ref, to: Ref, sheet: string): Arr {
    const s = from.sheet ?? sheet;
    const r0 = Math.min(from.row, to.row);
    const r1 = Math.max(from.row, to.row);
    const c0 = Math.min(from.col, to.col);
    const c1 = Math.max(from.col, to.col);
    const arr: Scalar[][] = [];
    for (let r = r0; r <= r1; r++) {
      const line: Scalar[] = [];
      for (let c = c0; c <= c1; c++) line.push(this.get(s, address(c, r)));
      arr.push(line);
    }
    return { arr };
  }

  private eval(n: Node, sheet: string, scope: Scope): Value {
    switch (n.t) {
      case "num":
      case "str":
      case "bool":
        return n.v;
      case "err":
        return err(n.v);
      case "ref":
        return this.get(n.ref.sheet ?? sheet, address(n.ref.col, n.ref.row));
      case "range":
        return this.range(n.from, n.to, sheet);
      case "name":
        return scope.has(n.name) ? scope.get(n.name)! : err("#NAME?");
      case "unary":
        return lift1(this.eval(n.arg, sheet, scope), (x) => {
          const v = toNum(x);
          return v instanceof XErr ? v : n.op === "-" ? -v : v;
        });
      case "percent":
        return lift1(this.eval(n.arg, sheet, scope), (x) => arith("/", x, 100));
      case "bin": {
        const a = this.eval(n.left, sheet, scope);
        const b = this.eval(n.right, sheet, scope);
        if (n.op === "&")
          return lift2(a, b, (x, y) => {
            const s = toText(x);
            if (s instanceof XErr) return s;
            const t = toText(y);
            return t instanceof XErr ? t : s + t;
          });
        if ("+-*/^".includes(n.op)) return lift2(a, b, (x, y) => arith(n.op, x, y));
        return lift2(a, b, (x, y) => {
          if (x instanceof XErr) return x;
          if (y instanceof XErr) return y;
          const c = compare(x, y);
          switch (n.op) {
            case "=":
              return c === 0;
            case "<>":
              return c !== 0;
            case "<":
              return c < 0;
            case ">":
              return c > 0;
            case "<=":
              return c <= 0;
            default:
              return c >= 0;
          }
        });
      }
      case "func":
        return this.call(n.name, n.args, sheet, scope);
      case "array":
        return { arr: n.rows.map((row) => row.map((x) => first(this.eval(x, sheet, scope)))) };
    }
  }

  // Numbers of the arguments as aggregate functions see them: from ranges only numbers
  // (text, booleans and empty cells skipped); direct arguments coerced.
  private numbers(args: Node[], sheet: string, scope: Scope): number[] | XErr {
    const out: number[] = [];
    for (const a of args) {
      const v = this.eval(a, sheet, scope);
      if (isArr(v)) {
        for (const row of v.arr)
          for (const x of row) {
            if (x instanceof XErr) return x;
            if (typeof x === "number") out.push(x);
          }
      } else {
        if (v === null) continue;
        const x = toNum(v);
        if (x instanceof XErr) return x;
        out.push(x);
      }
    }
    return out;
  }

  private num(node: Node | undefined, sheet: string, scope: Scope, fallback?: number): number | XErr {
    if (!node) return fallback ?? err(VALUE);
    return toNum(first(this.eval(node, sheet, scope)));
  }

  private call(name: string, args: Node[], sheet: string, scope: Scope): Value {
    const ev = (i: number) => this.eval(args[i], sheet, scope);
    switch (name) {
      case "IF": {
        const c = toBool(first(ev(0)));
        if (c instanceof XErr) return c;
        if (c) return args.length > 1 ? ev(1) : true;
        return args.length > 2 ? ev(2) : false;
      }
      case "IFERROR": {
        const v = ev(0);
        if (isArr(v)) return lift1(v, (x) => (x instanceof XErr ? first(ev(1)) : x));
        return v instanceof XErr ? ev(1) : v;
      }
      case "AND":
      case "OR": {
        const vals: boolean[] = [];
        for (const a of args) {
          const v = this.eval(a, sheet, scope);
          for (const row of asArr(v))
            for (const x of row) {
              if (x instanceof XErr) return x;
              if (x === null || (isArr(v) && typeof x === "string")) continue;
              const b = toBool(x);
              if (b instanceof XErr) return b;
              vals.push(b);
            }
        }
        if (!vals.length) return err(VALUE);
        return name === "AND" ? vals.every(Boolean) : vals.some(Boolean);
      }
      case "NOT": {
        const b = toBool(first(ev(0)));
        return b instanceof XErr ? b : !b;
      }
      case "SUM":
      case "MIN":
      case "MAX":
      case "AVERAGE": {
        const xs = this.numbers(args, sheet, scope);
        if (xs instanceof XErr) return xs;
        if (name === "SUM") return xs.reduce((s, x) => s + x, 0);
        if (name === "AVERAGE") return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : err(DIV0);
        if (!xs.length) return 0;
        return name === "MIN" ? Math.min(...xs) : Math.max(...xs);
      }
      case "MOD": {
        const a = this.num(args[0], sheet, scope);
        const b = this.num(args[1], sheet, scope);
        if (a instanceof XErr) return a;
        if (b instanceof XErr) return b;
        return b === 0 ? err(DIV0) : a - b * Math.floor(a / b);
      }
      case "ABS":
        return lift1(ev(0), (x) => {
          const v = toNum(x);
          return v instanceof XErr ? v : Math.abs(v);
        });
      case "ROUND": {
        const d = this.num(args[1], sheet, scope, 0);
        if (d instanceof XErr) return d;
        return lift1(ev(0), (x) => {
          const v = toNum(x);
          return v instanceof XErr ? v : round(v, Math.trunc(d));
        });
      }
      case "UPPER":
        return lift1(ev(0), (x) => {
          const s = toText(x);
          return s instanceof XErr ? s : s.toUpperCase();
        });
      case "INDEX": {
        const m = asArr(ev(0));
        const r = this.num(args[1], sheet, scope, 0);
        const c = args.length > 2 ? this.num(args[2], sheet, scope) : null;
        if (r instanceof XErr) return r;
        if (c instanceof XErr) return c;
        const rows = m.length;
        const cols = m[0].length;
        if (c === null) {
          if (rows === 1) return r === 0 ? { arr: m } : r >= 1 && r <= cols ? m[0][r - 1] : err(REF);
          if (cols === 1) return r === 0 ? { arr: m } : r >= 1 && r <= rows ? m[r - 1][0] : err(REF);
          return r >= 1 && r <= rows ? { arr: [m[r - 1]] } : r === 0 ? { arr: m } : err(REF);
        }
        if (r === 0) return c >= 1 && c <= cols ? { arr: m.map((row) => [row[c - 1]]) } : err(REF);
        if (c === 0) return r >= 1 && r <= rows ? { arr: [m[r - 1]] } : err(REF);
        return r >= 1 && r <= rows && c >= 1 && c <= cols ? m[r - 1][c - 1] : err(REF);
      }
      case "MATCH": {
        const lookup = first(ev(0));
        if (lookup instanceof XErr) return lookup;
        const list = asArr(ev(1)).flat();
        const type = this.num(args[2], sheet, scope, 1);
        if (type instanceof XErr) return type;
        const sameKind = (x: Scalar) => typeof x === typeof lookup || (x === null && typeof lookup === "number");
        if (type === 0) {
          const i = list.findIndex((x) => !(x instanceof XErr) && sameKind(x) && compare(x, lookup) === 0);
          return i >= 0 ? i + 1 : err(NA);
        }
        let found = -1;
        for (let i = 0; i < list.length; i++) {
          const x = list[i];
          if (x instanceof XErr || x === null || !sameKind(x)) continue;
          const c = compare(x, lookup);
          if (type > 0 ? c <= 0 : c >= 0) found = i;
          else break;
        }
        return found >= 0 ? found + 1 : err(NA);
      }
      case "LET": {
        const inner: Scope = new Map(scope);
        for (let i = 0; i + 1 < args.length; i += 2) {
          const nameNode = args[i];
          if (nameNode.t !== "name") return err(VALUE);
          inner.set(nameNode.name, this.eval(args[i + 1], sheet, inner));
        }
        return this.eval(args[args.length - 1], sheet, inner);
      }
      case "PMT":
      case "IPMT":
      case "PPMT": {
        const nums = args.map((a) => toNum(first(this.eval(a, sheet, scope))));
        const bad = nums.find((x) => x instanceof XErr);
        if (bad) return bad;
        const [rate, a1, a2, a3, a4 = 0, a5 = 0] = nums as number[];
        if (name === "PMT") return a1 === 0 ? err(NUM) : pmt(rate, a1, a2, a3 ?? 0, a4);
        const [per, nper, pv, fvv, type] = [a1, a2, a3, a4, a5];
        if (nper <= 0 || per < 1 || per > nper) return err(NUM);
        const i = ipmt(rate, per, nper, pv, fvv, type);
        return name === "IPMT" ? i : pmt(rate, nper, pv, fvv, type) - i;
      }
      case "SLN": {
        const cost = this.num(args[0], sheet, scope);
        const salvage = this.num(args[1], sheet, scope);
        const life = this.num(args[2], sheet, scope);
        for (const x of [cost, salvage, life]) if (x instanceof XErr) return x;
        return life === 0 ? err(DIV0) : ((cost as number) - (salvage as number)) / (life as number);
      }
      case "IRR": {
        const xs = this.numbers([args[0]], sheet, scope);
        if (xs instanceof XErr) return xs;
        const guess = this.num(args[1], sheet, scope, 0.1);
        return guess instanceof XErr ? guess : irr(xs, guess);
      }
      case "COUNT": {
        let k = 0;
        for (const a of args) for (const row of asArr(this.eval(a, sheet, scope))) for (const x of row) if (typeof x === "number") k++;
        return k;
      }
      case "INT":
        return lift1(ev(0), (x) => {
          const v = toNum(x);
          return v instanceof XErr ? v : Math.floor(v);
        });
      case "LN":
        return lift1(ev(0), (x) => {
          const v = toNum(x);
          return v instanceof XErr ? v : v <= 0 ? err(NUM) : Math.log(v);
        });
      case "ROUNDUP":
      case "ROUNDDOWN": {
        const d = this.num(args[1], sheet, scope, 0);
        if (d instanceof XErr) return d;
        return lift1(ev(0), (x) => {
          const v = toNum(x);
          if (v instanceof XErr) return v;
          const f = 10 ** Math.trunc(d);
          const y = Number((Math.abs(v) * f).toPrecision(15));
          return (Math.sign(v) * (name === "ROUNDUP" ? Math.ceil(y) : Math.floor(y))) / f;
        });
      }
      case "ISNUMBER":
        return lift1(ev(0), (x) => typeof x === "number");
      case "N": {
        const x = first(ev(0));
        return typeof x === "number" ? x : typeof x === "boolean" ? (x ? 1 : 0) : x instanceof XErr ? x : 0;
      }
      case "LEFT": {
        const k = this.num(args[1], sheet, scope, 1);
        if (k instanceof XErr) return k;
        return lift1(ev(0), (x) => {
          const s = toText(x);
          return s instanceof XErr ? s : s.slice(0, Math.max(0, Math.trunc(k)));
        });
      }
      case "TEXT": {
        const fmt = toText(first(ev(1)));
        if (fmt instanceof XErr) return fmt;
        return lift1(ev(0), (x) => {
          const v = toNum(x);
          if (v instanceof XErr) return typeof x === "string" ? x : v;
          return formatText(v, fmt);
        });
      }
      case "SUMPRODUCT": {
        const arrays = args.map((a) => asArr(this.eval(a, sheet, scope)));
        if (!arrays.length) return err(VALUE);
        const rows = arrays[0].length;
        const cols = arrays[0][0]?.length ?? 0;
        if (arrays.some((m) => m.length !== rows || (m[0]?.length ?? 0) !== cols)) return err(VALUE);
        let s = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            let p = 1;
            for (const m of arrays) {
              const x = m[r][c];
              if (x instanceof XErr) return x;
              p *= typeof x === "number" ? x : typeof x === "boolean" ? 0 : 0;
            }
            s += p;
          }
        return s;
      }
      case "SUMIFS": {
        const sumRange = asArr(ev(0));
        const pairs: { range: Scalar[][]; test: (x: Scalar) => boolean }[] = [];
        for (let i = 1; i + 1 < args.length; i += 2) pairs.push({ range: asArr(ev(i)), test: criterion(first(ev(i + 1))) });
        let s = 0;
        for (let r = 0; r < sumRange.length; r++)
          for (let c = 0; c < sumRange[r].length; c++) {
            if (!pairs.every((p) => p.test(p.range[r]?.[c] ?? null))) continue;
            const x = sumRange[r][c];
            if (x instanceof XErr) return x;
            if (typeof x === "number") s += x;
          }
        return s;
      }
      case "NPV": {
        const rate = this.num(args[0], sheet, scope);
        if (rate instanceof XErr) return rate;
        const xs = this.numbers(args.slice(1), sheet, scope);
        if (xs instanceof XErr) return xs;
        return xs.reduce((s, v, i) => s + v / (1 + rate) ** (i + 1), 0);
      }
    }
    return err("#NAME?");
  }
}

// Builds the engine input from xlsx cells, expanding shared formulas: a cell that belongs to a
// shared formula without its own text gets the group's first formula, shifted to its position.
export function workbookFromCells(
  sheets: Map<string, Map<string, { value: number | string | boolean | null; formula: string | null; shared?: string; error?: boolean }>>,
): WorkbookData {
  const book: WorkbookData = new Map();
  for (const [name, cells] of sheets) {
    const masters = new Map<string, { addr: string; text: string }>();
    for (const [addr, c] of cells) if (c.shared !== undefined && c.formula) masters.set(c.shared, { addr, text: c.formula });
    const out: SheetCells = new Map();
    for (const [addr, c] of cells) {
      let formula = c.formula ?? undefined;
      if (!formula && c.shared !== undefined) {
        const m = masters.get(c.shared);
        if (m) {
          const from = parseAddress(m.addr);
          const to = parseAddress(addr);
          formula = shiftFormula(m.text, to.row - from.row, to.col - from.col);
        }
      }
      out.set(addr, { value: c.error && typeof c.value === "string" ? new XErr(c.value) : c.value, formula });
    }
    book.set(name, out);
  }
  return book;
}
