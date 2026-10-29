// Checks the in-browser workbook import (src/lib/xlsx.ts + inputFromWorkbook) on the real file:
// all 32 inputs read, no issues, and the website's results equal those the workbook saved.
//   node --experimental-strip-types scripts/feasibility-workbook-import.mts "public/Data/<workbook>.xlsx"
import { readFileSync } from "node:fs";
import { calculateFeasibility, inputFromWorkbook, WORKBOOK_CELLS, WORKBOOK_SHEET, type FeasibilityInput } from "../src/lib/feasibility.ts";
import { readXlsx } from "../src/lib/xlsx.ts";

const file = readFileSync(process.argv[2]);
const book = await readXlsx(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
console.log("sheets:", book.sheets.join(", "));
const imported = inputFromWorkbook(await book.read(WORKBOOK_SHEET));
const count = Object.keys(imported.input).length;
console.log(`inputs read: ${count} of ${Object.keys(WORKBOOK_CELLS).length}; issues: ${imported.issues.length}`);
imported.issues.forEach((i) => console.log("  " + i));
const r = calculateFeasibility(imported.input as FeasibilityInput);
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
let fails = imported.issues.length + (count === 32 ? 0 : 1);
for (const [key, mine] of [["npv", r.npv], ["irr", r.irr], ["dpp", r.dpp], ["bcr", r.bcr], ["bppBess", r.bppBess], ["bppPltgu", r.bppPltgu]] as const) {
  const saved = imported.saved[key];
  const ok = typeof saved === "number" && mine !== null && close(mine, saved);
  fails += ok ? 0 : 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${key.padEnd(9)} website ${mine}  workbook ${saved}`);
}
process.exit(fails ? 1 : 0);
