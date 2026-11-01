// Prints what the dashboard reads from a feasibility workbook (inputs, scenarios, summary, years).
//   node --experimental-strip-types scripts/feasibility-model-dump.mts "public/Data/<workbook>.xlsx"
import { readFileSync } from "node:fs";
import { breakEvenTariff, openFeasibilityWorkbook, yearRows, INPUT_SHEET, SUMMARY_SHEET } from "../src/lib/feasibility-workbook.ts";

const file = readFileSync(process.argv[2]);
const m = await openFeasibilityWorkbook(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, "x");
console.log("check", m.check, "years", m.yearColumns);
console.log("scenarios", m.scenarios);
for (const i of m.inputs)
  console.log(i.kind === "field" ? `  ${i.no} ${i.label} [${i.unit}] ${i.addr} ${i.type}${i.calculated ? " calc" : ""} = ${String(m.engine.get(INPUT_SHEET, i.addr))}` : `${i.kind.toUpperCase()} ${i.no} ${i.label}`);
for (const r of m.summary)
  console.log(`S${r.row} ${r.heading ? "#" : ""}${r.no} ${r.label} [${r.unit}] ${m.scenarios.map((s) => String(m.engine.get(SUMMARY_SHEET, `${s.column}${r.row}`))).join(" | ")}`);
for (const s of m.scenarios) {
  console.log(s.sheet, yearRows(m, s.sheet).map((r) => `${r.row}:${r.label}`).join("; "));
  console.log("break-even tariff", breakEvenTariff(m, s));
}
