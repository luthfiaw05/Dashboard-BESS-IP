// Recomputes EVERY formula of a workbook with src/lib/excel/engine.ts and compares it with the
// value Excel saved. This is the proof that the dashboard engine is the workbook's engine.
//   node --experimental-strip-types scripts/feasibility-engine-check.mts "public/Data/<workbook>.xlsx"
import { readFileSync } from "node:fs";
import { Engine, XErr, workbookFromCells } from "../src/lib/excel/engine.ts";
import { readXlsx, type XlsxCell } from "../src/lib/xlsx.ts";

const file = readFileSync(process.argv[2]);
const book = await readXlsx(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const cells = new Map<string, Map<string, XlsxCell>>();
for (const s of book.sheets) cells.set(s, await book.read(s));
const data = workbookFromCells(cells);
const t0 = performance.now();
const engine = new Engine(data);

let total = 0;
let ok = 0;
const bad: string[] = [];
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)) + 1e-6;
for (const [sheet, sheetCells] of data) {
  for (const [addr, cell] of sheetCells) {
    if (!cell.formula) continue;
    total++;
    const mine = engine.get(sheet, addr);
    const saved = cell.value;
    const same =
      typeof mine === "number" && typeof saved === "number"
        ? close(mine, saved)
        : mine instanceof XErr || saved instanceof XErr
          ? String(mine) === String(saved)
          : (mine ?? "") === (saved ?? "") || (mine === null && saved === 0) || (mine === 0 && saved === null);
    if (same) ok++;
    else bad.push(`${sheet}!${addr}: engine ${String(mine)} | Excel ${String(saved)} | ${cell.formula.slice(0, 110)}`);
  }
}
console.log(`sheets: ${book.sheets.join(", ")}`);
console.log(`formulas recomputed: ${total}; identical to Excel: ${ok}; different: ${bad.length}; ${Math.round(performance.now() - t0)} ms`);
bad.slice(0, 25).forEach((b) => console.log("  " + b));
process.exit(bad.length ? 1 : 0);
