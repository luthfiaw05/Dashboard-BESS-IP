// Workbook check: the inputs read from "Analisis Kelayakan BESS IP (28 OKTOBER 2026).xlsx" go
// through src/lib/feasibility.ts; every numeric yearly row the workbook saved (sheet Cash Flow,
// rows 51-172, years 0-25) must have an identical row in the result, and the results C175:C185
// must match. Input: the JSON written by a workbook dump (path as the first argument).
//   node --experimental-strip-types scripts/feasibility-excel-check.mts dump.json
import { readFileSync } from "node:fs";
import { calculateFeasibility, type FeasibilityInput } from "../src/lib/feasibility.ts";

type Dump = {
  input: FeasibilityInput;
  rows: Record<string, { label: string; values: number[] }>;
  results: Record<string, number | string>;
};
const dump = JSON.parse(readFileSync(process.argv[2], "utf8")) as Dump;
const r = calculateFeasibility(dump.input);
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
// Display-only workbook rows: operating flag × input (DoD, RTE, heat rate) and the "(−)" rows
// that show cash-flow deductions as negative numbers.
const op = r.table["Operating flag"];
const site = [
  ...Object.entries(r.table),
  ...Object.entries(r.table).map(([k, v]): [string, number[]] => [`−${k}`, v.map((x) => -x)]),
  ...(["dod", "rte", "heat_rate"] as const).map((k): [string, number[]] => [k, op.map((o) => o * dump.input[k])]),
];

let matched = 0;
const unmatched: string[] = [];
for (const [row, { label, values }] of Object.entries(dump.rows)) {
  if (row === "51") continue; // year numbers
  const hit = site.find(([, v]) => v.length === values.length && v.every((x, k) => close(x, values[k])));
  if (hit) matched++;
  else unmatched.push(`R${row} ${label}`);
}
const res = dump.results;
const checks: [string, number | null, number | string][] = [
  ["NPV (C175)", r.npv, res.npv],
  ["IRR (C176)", r.irr, res.irr],
  ["DPP (C177)", r.dpp, res.dpp],
  ["BCR (C178)", r.bcr, res.bcr],
  ["NPV check (C180)", r.npvCheck, res.npv_check],
  ["BPP BESS (C184)", r.bppBess, res.bpp_bess],
  ["BPP PLTGU (C185)", r.bppPltgu, res.bpp_pltgu],
];
let fails = 0;
for (const [label, mine, excel] of checks) {
  const ok = typeof excel === "number" && mine !== null && close(mine, excel);
  fails += ok ? 0 : 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label.padEnd(18)} website ${mine}  workbook ${excel}`);
}
const verdict = (r.feasible ? "LAYAK" : "TIDAK LAYAK") === String(res.conclusion).split(" (")[0];
console.log(`${verdict ? "PASS" : "FAIL"} Conclusion (C179)  website ${r.feasible ? "feasible" : "not feasible"}  workbook ${res.conclusion}`);
console.log(`yearly rows: ${matched} of ${matched + unmatched.length} workbook rows found identical on the website`);
unmatched.forEach((u) => console.log("  no identical website row: " + u));
process.exit(fails || !verdict || unmatched.length ? 1 : 0);
