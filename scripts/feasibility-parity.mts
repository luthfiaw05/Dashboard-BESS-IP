// Parity check: src/lib/feasibility.ts against the Python reference
// (backend/analisis_kelayakan_bess_ip.py, results in scripts/feasibility-fixtures.json).
//   node --experimental-strip-types scripts/feasibility-parity.mts
// Every row of every year and every summary figure must match within 1e-9 (relative).
import { readFileSync } from "node:fs";
import { calculateFeasibility, type FeasibilityInput } from "../src/lib/feasibility.ts";

type Case = {
  name: string;
  input: FeasibilityInput;
  summary: { npv: number; irr: number | null; dpp: number | null; bcr: number; npv_cek: number; bpp_bess: number; bpp_pltgu: number; jumlah_blok_repex: number; layak: boolean };
  row_names: string[];
  rows: number[][];
};

const { cases } = JSON.parse(readFileSync(new URL("./feasibility-fixtures.json", import.meta.url), "utf8")) as { cases: Case[] };
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
let failures = 0;

for (const c of cases) {
  const r = calculateFeasibility(c.input);
  const problems: string[] = [];
  const names = Object.keys(r.table);
  if (names.length !== c.row_names.length) problems.push(`row count ${names.length} vs ${c.row_names.length}`);
  c.rows.forEach((expected, i) => {
    const actual = r.table[names[i]];
    if (!actual || actual.length !== expected.length) {
      problems.push(`${c.row_names[i]} -> ${names[i]}: length differs`);
      return;
    }
    const bad = expected.findIndex((v, k) => !close(v, actual[k]));
    if (bad >= 0) problems.push(`${c.row_names[i]} -> ${names[i]}, year ${bad}: ${expected[bad]} vs ${actual[bad]}`);
  });
  const s = c.summary;
  const pairs: [string, number | null, number | null][] = [
    ["NPV", s.npv, r.npv],
    ["IRR", s.irr, r.irr],
    ["DPP", s.dpp, r.dpp],
    ["BCR", s.bcr, r.bcr],
    ["NPV check", s.npv_cek, r.npvCheck],
    ["BPP BESS", s.bpp_bess, r.bppBess],
    ["BPP PLTGU", s.bpp_pltgu, r.bppPltgu],
    ["REPEX blocks", s.jumlah_blok_repex, r.repexBlocks],
  ];
  for (const [label, a, b] of pairs) {
    if (a === null || b === null ? a !== b : !close(a, b)) problems.push(`${label}: ${a} vs ${b}`);
  }
  if (s.layak !== r.feasible) problems.push(`feasible: ${s.layak} vs ${r.feasible}`);
  failures += problems.length ? 1 : 0;
  console.log(
    `${problems.length ? "FAIL" : "PASS"} ${c.name.padEnd(30)} NPV ${r.npv.toFixed(0).padStart(13)}  IRR ${r.irr === null ? "n/a" : (r.irr * 100).toFixed(2) + " %"}  DPP ${r.dpp ?? "none"}  rows ${names.length}`,
  );
  problems.slice(0, 8).forEach((p) => console.log("     " + p));
}
console.log(failures ? `${failures} case(s) differ` : `all ${cases.length} cases match the Python reference`);
process.exit(failures ? 1 : 0);
