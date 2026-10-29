// BESS feasibility (cash-flow) analysis: a line-by-line TypeScript port of
// backend/analisis_kelayakan_bess_ip.py, itself the Python translation of the workbook
// "Analisis Kelayakan BESS IP 28 OKTOBER 2026.xlsx" (sheet "Cash Flow").
// The Python script stays the reference: scripts/feasibility-parity.mts compares both.
// Input names and the [Rnn] / [Cnn] workbook references follow the script exactly.
// No imports, so the parity check runs this file with plain Node.

export type FeasibilityInput = {
  // General
  umur_proyek: number; // years [C5]
  masa_depresiasi: number; // years, straight line [C6]
  discount_rate: number; // fraction (WACC) [C7]
  pajak: number; // corporate income tax, fraction [C8]
  nilai_sisa: number; // salvage value, USD [C9]
  kurs: number; // Rp/USD [C10]
  // Financing
  porsi_equity: number; // fraction [C12]
  bunga_pinjaman: number; // loan interest, fraction per year [C14]
  tenor_capex: number; // years [C15]
  tenor_repex: number; // years [C16]
  // BESS technical
  kapasitas_mwh: number; // nameplate [C18]
  dod: number; // fraction [C19]
  rte: number; // fraction [C20]
  degradasi: number; // fraction per year [C21]
  c_rate: number; // C [C22]
  hari_operasi: number; // days per year [C24]
  durasi_ls_jam: number; // hours per cycle [C25]
  siklus_per_hari: number; // cycles per day [C26]
  periode_augmentasi: number; // years [C48] -> [C23]
  // BESS costs
  unit_capex_energi: number; // USD/kWh [C30]
  unit_capex_daya: number; // USD/kW [C31]
  unit_repex: number; // USD/kWh [C33]
  unit_opex: number; // USD/kWh/year [C34]
  eskalasi_opex: number; // fraction per year [C35]
  unit_decex: number; // USD/kWh [C36]
  // Revenue
  tarif_ls: number; // load-shifting tariff, USD/kWh [C38]
  energy_sales: number; // fraction [C39]
  // PLTGU cost
  harga_gas: number; // USD/MMBtu [C41]
  heat_rate: number; // MMBtu/MWh [C42]
  eskalasi_gas: number; // fraction per year [C43]
  om_variabel_usd_mwh: number; // USD/MWh [C45]
  demand_mwh: number; // MWh/year [C47]
};

// The script's defaults (dataclass Input).
export const FEASIBILITY_DEFAULTS: FeasibilityInput = {
  umur_proyek: 25,
  masa_depresiasi: 20,
  discount_rate: 0.1,
  pajak: 0.22,
  nilai_sisa: 1.0,
  kurs: 18159.0,
  porsi_equity: 0.3,
  bunga_pinjaman: 0.065,
  tenor_capex: 10,
  tenor_repex: 5,
  kapasitas_mwh: 100.0,
  dod: 0.9,
  rte: 0.86,
  degradasi: 0.02,
  c_rate: 0.5,
  hari_operasi: 365,
  durasi_ls_jam: 4.0,
  siklus_per_hari: 2.0,
  periode_augmentasi: 5,
  unit_capex_energi: 312.0197776371982,
  unit_capex_daya: 101.6148840332805,
  unit_repex: 229.3578669515508,
  unit_opex: 2.171881969946193,
  eskalasi_opex: 0.01,
  unit_decex: 33.1682257697638,
  tarif_ls: 0.16802268051861194,
  energy_sales: 0.9,
  harga_gas: 10.76,
  heat_rate: 3.412 / 0.56,
  eskalasi_gas: 0.01,
  om_variabel_usd_mwh: 2.6,
  demand_mwh: 30000.0,
};

// ----------------------------------------------------------------- derived values
export const porsiDebt = (i: FeasibilityInput) => 1 - i.porsi_equity; // [C13]
export const dayaPcsMw = (i: FeasibilityInput) => (i.durasi_ls_jam <= 0 ? 0 : (i.kapasitas_mwh * i.dod * i.rte) / i.durasi_ls_jam); // [C27]
export const cRateOk = (i: FeasibilityInput) => dayaPcsMw(i) <= i.c_rate * i.kapasitas_mwh; // [C28]
export const capexTotal = (i: FeasibilityInput) =>
  i.unit_capex_energi * i.kapasitas_mwh * 1000 + i.unit_capex_daya * dayaPcsMw(i) * 1000; // [C32]
export const omVariabelRpKwh = (i: FeasibilityInput) => (i.om_variabel_usd_mwh * i.kurs) / 1000; // [C44]
export const fuelCostDasar = (i: FeasibilityInput) => i.harga_gas * i.heat_rate; // [C46]

// ------------------------------------------------- financial functions (as the script)
// All return POSITIVE values (Excel uses -PMT(...)).
export function pmt(rate: number, nper: number, pv: number): number {
  if (nper <= 0) return 0;
  if (rate === 0) return pv / nper;
  return (pv * rate) / (1 - (1 + rate) ** -nper);
}

export function ipmt(rate: number, per: number, nper: number, pv: number): number {
  const a = pmt(rate, nper, pv);
  const saldo = pv * (1 + rate) ** (per - 1) - (rate ? (a * ((1 + rate) ** (per - 1) - 1)) / rate : a * (per - 1));
  return saldo * rate;
}

export const ppmt = (rate: number, per: number, nper: number, pv: number) => pmt(rate, nper, pv) - ipmt(rate, per, nper, pv);

// NPV with the year-0 cash flow not discounted.
export function npvT0(rate: number, cf: number[]): number {
  return sum(cf.map((v, t) => v / (1 + rate) ** t));
}

// IRR by bisection; null when the cash flow never changes sign in [lo, hi].
export function irr(cf: number[], lo = -0.99, hi = 10.0, tol = 1e-12): number | null {
  let fLo = npvT0(lo, cf);
  const fHi = npvT0(hi, cf);
  if (fLo * fHi > 0) return null;
  for (let n = 0; n < 500; n++) {
    const mid = (lo + hi) / 2;
    const fMid = npvT0(mid, cf);
    if (Math.abs(fMid) < tol || hi - lo < tol) return mid;
    if (fLo * fMid < 0) hi = mid;
    else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------- vector helpers
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const cumsum = (v: number[]) => {
  let s = 0;
  return v.map((x) => (s += x));
};
const add = (...vs: number[][]) => vs[0].map((_, k) => vs.reduce((s, v) => s + v[k], 0));
const zeros = (n: number) => new Array<number>(n).fill(0);

export type FeasibilityResult = {
  // Rows of the cash-flow table, one value per year 0..N (same labels as the script).
  table: Record<string, number[]>;
  years: number[];
  repexBlocks: number;
  npv: number;
  irr: number | null;
  // Discounted payback in whole years, or null when it does not pay back within the project life.
  dpp: number | null;
  bcr: number;
  feasible: boolean;
  npvCheck: number;
  bppBess: number | null; // USD/kWh
  bppPltgu: number | null; // USD/kWh
};

// --------------------------------------------------------------------- the model
export function calculateFeasibility(inp: FeasibilityInput): FeasibilityResult {
  const N = inp.umur_proyek;
  const t = Array.from({ length: N + 1 }, (_, k) => k); // [R51]
  const op = t.map((k) => (k >= 1 && k <= N ? 1 : 0)); // [R52]
  const I = inp.periode_augmentasi; // [C23]
  const debt = porsiDebt(inp);
  const pcs = dayaPcsMw(inp);

  // BESS capacity
  const rated = t.map((k) => (k <= N ? inp.kapasitas_mwh : 0)); // [R55]
  const degRate = op.map((o) => o * inp.degradasi); // [R56]
  const derated = t.map((k) => rated[k] * (1 - inp.degradasi) ** k); // [R57]
  const repl = zeros(N + 1); // [R58]
  repl[0] = 1;
  for (let k = 1; k <= N; k++) if (k < N && k % I === 0) repl[k] = 1;
  const corrected = zeros(N + 1); // [R59]
  corrected[0] = rated[0];
  for (let k = 1; k <= N; k++) {
    if (op[k] === 0) corrected[k] = 0;
    else if (repl[k - 1] === 1) corrected[k] = (1 - inp.degradasi) * rated[k];
    else corrected[k] = (1 - inp.degradasi) * corrected[k - 1];
  }
  const augmented = t.map((k) => (k >= 1 && repl[k] === 1 ? rated[k] - corrected[k] : 0)); // [R60]
  const dod = op.map((o) => o * inp.dod); // [R61]
  const rte = op.map((o) => o * inp.rte); // [R62]
  const dailyAvail = t.map((k) => corrected[k] * dod[k] * rte[k]); // [R63]
  const annualAvail = dailyAvail.map((v) => v * inp.hari_operasi); // [R64]
  const availPower = t.map((k) => (op[k] === 1 ? Math.min(pcs, corrected[k] * inp.c_rate) : 0)); // [R65]

  // Tariff, demand, energy, revenue
  const tarif = op.map((o) => o * inp.tarif_ls); // [R68]
  const demand = op.map((o) => o * inp.demand_mwh); // [R71]
  const energiTerjual = t.map((k) => inp.energy_sales * annualAvail[k] * inp.siklus_per_hari * op[k]); // [R74]
  const revenue = t.map((k) => energiTerjual[k] * 1000 * tarif[k]); // [R77]=[R78]

  // BESS cost
  const capex = t.map((k) => (k === 0 ? capexTotal(inp) : 0)); // [R81]
  const repex = augmented.map((a) => inp.unit_repex * a * 1000); // [R82]
  const opex = t.map((k) => (op[k] === 1 ? inp.unit_opex * inp.kapasitas_mwh * 1000 * (1 + inp.eskalasi_opex) ** (k - 1) : 0)); // [R83]
  const decom = t.map((k) => (k === N ? inp.unit_decex * inp.kapasitas_mwh * 1000 : 0)); // [R84]
  const biayaBess = add(capex, repex, opex, decom); // [R85]

  // PLTGU cost
  const hargaGas = t.map((k) => (op[k] === 1 ? inp.harga_gas * (1 + inp.eskalasi_gas) ** (k - 1) : 0)); // [R88]
  const heatRate = op.map((o) => o * inp.heat_rate); // [R89]
  const fuelPerMwh = t.map((k) => hargaGas[k] * heatRate[k]); // [R90]
  const fuelCost = t.map((k) => fuelPerMwh[k] * demand[k]); // [R91]
  const omPltgu = demand.map((d) => inp.om_variabel_usd_mwh * d); // [R92]
  const biayaPltgu = add(fuelCost, omPltgu); // [R93]

  // CAPEX financing
  const capexEquity = capex.map((c) => c * inp.porsi_equity); // [R96]
  const capexDebt = capex.map((c) => c * debt); // [R97]
  const L = sum(capexDebt);
  const angsuranCapex = zeros(N + 1); // [R98]
  const bungaCapex = zeros(N + 1); // [R99]
  const pokokCapex = zeros(N + 1); // [R100]
  for (let k = 1; k <= N; k++) {
    if (k <= inp.tenor_capex) {
      angsuranCapex[k] = pmt(inp.bunga_pinjaman, inp.tenor_capex, L);
      bungaCapex[k] = ipmt(inp.bunga_pinjaman, k, inp.tenor_capex, L);
      pokokCapex[k] = ppmt(inp.bunga_pinjaman, k, inp.tenor_capex, L);
    }
  }

  // REPEX financing: one loan per replacement block [R103-R124]
  const repexEquity = repex.map((r) => r * inp.porsi_equity); // [R103]
  const blocks: { tahun: number; nilai: number[]; angsuran: number[]; bunga: number[]; pokok: number[] }[] = [];
  for (let j = 1; j * I < N; j++) {
    const th = j * I;
    const nilai = t.map((k) => (k === th ? repex[k] * debt : 0));
    const Lj = sum(nilai);
    const ang = zeros(N + 1);
    const bng = zeros(N + 1);
    const pkk = zeros(N + 1);
    for (let k = 1; k <= N; k++) {
      if (th < k && k <= th + inp.tenor_repex) {
        ang[k] = pmt(inp.bunga_pinjaman, inp.tenor_repex, Lj);
        bng[k] = ipmt(inp.bunga_pinjaman, k - th, inp.tenor_repex, Lj);
        pkk[k] = ppmt(inp.bunga_pinjaman, k - th, inp.tenor_repex, Lj);
      }
    }
    blocks.push({ tahun: th, nilai, angsuran: ang, bunga: bng, pokok: pkk });
  }

  // Total loans [R127-R130]
  const totalNilaiPinjaman = add(capexDebt, ...blocks.map((b) => b.nilai));
  const totalAngsuran = add(angsuranCapex, ...blocks.map((b) => b.angsuran));
  const totalBunga = add(bungaCapex, ...blocks.map((b) => b.bunga));
  const totalPokok = add(pokokCapex, ...blocks.map((b) => b.pokok));

  const ebitda = t.map((k) => revenue[k] - biayaBess[k]); // [R134]

  // Straight-line depreciation [R137-R142]
  const nDep = Math.min(inp.masa_depresiasi, N);
  const depCapex = t.map((k) => (k >= 1 && k <= nDep ? (capex[0] - inp.nilai_sisa) / nDep : 0));
  const depRepexBlocks = blocks.map((b) => {
    const th = b.tahun;
    const n = Math.min(inp.masa_depresiasi, N - th);
    return n > 0 ? t.map((k) => (k > th && k <= th + n ? repex[th] / n : 0)) : zeros(N + 1);
  });
  const totalDep = add(depCapex, ...depRepexBlocks);

  // Tax and profit; a fiscal loss is not carried forward [R148-R151]
  const pkp = t.map((k) => ebitda[k] - totalDep[k] - totalBunga[k]);
  const pajak = pkp.map((v) => (v > 0 ? v * inp.pajak : 0));
  const labaBersih = t.map((k) => pkp[k] - pajak[k]);
  const labaKumulatif = cumsum(labaBersih);

  // Net cash flow to equity [R154-R159]
  const akb = t.map((k) => labaBersih[k] - totalPokok[k] - capexEquity[k] - repexEquity[k]);
  const akbKumulatif = cumsum(akb);

  // Present values [R162-R172]
  const df = t.map((k) => 1 / (1 + inp.discount_rate) ** k);
  const pvDemand = t.map((k) => df[k] * demand[k]);
  const pvPltgu = t.map((k) => biayaPltgu[k] * df[k]);
  const pvEnergySales = t.map((k) => df[k] * energiTerjual[k]);
  const pvRevenue = t.map((k) => revenue[k] * df[k]);
  const pvBess = t.map((k) => biayaBess[k] * df[k]);
  const pvBunga = t.map((k) => totalBunga[k] * df[k]);
  const pvPajak = t.map((k) => pajak[k] * df[k]);
  const pvTotalBiaya = add(pvBess, pvBunga, pvPajak);
  const pvKasBersih = t.map((k) => pvRevenue[k] - pvTotalBiaya[k]);
  const pvKumulatif = cumsum(pvKasBersih);

  // Feasibility results [C175-C185]
  const arusKasIrr = t.map((k) => revenue[k] - biayaBess[k] - totalBunga[k] - pajak[k]);
  const npv = sum(pvKasBersih);
  const totalBiaya = sum(pvTotalBiaya);
  const energySales = sum(pvEnergySales);
  const demandPv = sum(pvDemand);

  const table: Record<string, number[]> = {
    "Operating flag": op,
    "Rated capacity (MWh)": rated,
    "Annual degradation rate": degRate,
    "Derated capacity without replacement (MWh)": derated,
    "BESS replacement / augmentation (flag)": repl,
    "Corrected capacity (MWh)": corrected,
    "Augmented capacity (MWh)": augmented,
    "Daily available capacity (MWh/day)": dailyAvail,
    "Annual available capacity (MWh/year)": annualAvail,
    "Available power (MW)": availPower,
    "Load-shifting tariff (USD/kWh)": tarif,
    "Demand (MWh/year)": demand,
    "Energy sold (MWh/year)": energiTerjual,
    "Gross revenue (USD)": revenue,
    "CAPEX (USD)": capex,
    "REPEX (USD)": repex,
    "OPEX (USD)": opex,
    "Decommissioning (USD)": decom,
    "Total BESS cost (USD)": biayaBess,
    "Gas price (USD/MMBtu)": hargaGas,
    "Fuel cost per MWh (USD/MWh)": fuelPerMwh,
    "PLTGU fuel cost (USD)": fuelCost,
    "PLTGU variable O&M (USD)": omPltgu,
    "Total PLTGU cost (USD)": biayaPltgu,
    "CAPEX equity share (USD)": capexEquity,
    "CAPEX debt share (USD)": capexDebt,
    "REPEX equity share (USD)": repexEquity,
    "Total loan value (USD)": totalNilaiPinjaman,
    "Total loan instalment (USD)": totalAngsuran,
    "Total loan interest (USD)": totalBunga,
    "Total loan principal (USD)": totalPokok,
    "EBITDA (USD)": ebitda,
    "CAPEX depreciation (USD)": depCapex,
    ...Object.fromEntries(depRepexBlocks.map((d, i) => [`REPEX ${i + 1} depreciation (USD)`, d])),
    "Total depreciation (USD)": totalDep,
    "Taxable income (USD)": pkp,
    "Income tax (USD)": pajak,
    "Net profit after tax (USD)": labaBersih,
    "Cumulative net profit (USD)": labaKumulatif,
    "Net cash flow to equity (USD)": akb,
    "Cumulative net cash flow (USD)": akbKumulatif,
    "Discount factor": df,
    "PV energy demand (MWh)": pvDemand,
    "PV PLTGU cost (USD)": pvPltgu,
    "PV energy sales (MWh)": pvEnergySales,
    "PV total revenue (USD)": pvRevenue,
    "PV BESS cost (USD)": pvBess,
    "PV interest (USD)": pvBunga,
    "PV tax (USD)": pvPajak,
    "PV total cost (USD)": pvTotalBiaya,
    "PV net cash (USD)": pvKasBersih,
    "Cumulative PV net cash (USD)": pvKumulatif,
  };
  blocks.forEach((b, i) => {
    table[`REPEX ${i + 1} (year ${b.tahun}) loan value (USD)`] = b.nilai;
    table[`REPEX ${i + 1} (year ${b.tahun}) instalment (USD)`] = b.angsuran;
    table[`REPEX ${i + 1} (year ${b.tahun}) interest (USD)`] = b.bunga;
    table[`REPEX ${i + 1} (year ${b.tahun}) principal (USD)`] = b.pokok;
  });
  table["CAPEX instalment (USD)"] = angsuranCapex;
  table["CAPEX interest (USD)"] = bungaCapex;
  table["CAPEX principal (USD)"] = pokokCapex;

  return {
    table,
    years: t,
    repexBlocks: blocks.length,
    npv,
    irr: irr(arusKasIrr),
    // Excel: COUNTIF(<0) on the cumulative PV, unless it never turns positive.
    dpp: pvKumulatif[N] < 0 ? null : pvKumulatif.filter((v) => v < 0).length,
    bcr: totalBiaya ? sum(pvRevenue) / totalBiaya : 0,
    feasible: npv > 0,
    npvCheck: npvT0(inp.discount_rate, arusKasIrr),
    bppBess: energySales ? totalBiaya / energySales / 1000 : null,
    bppPltgu: demandPv ? sum(pvPltgu) / demandPv / 1000 : null,
  };
}

// ------------------------------------------------------------------ input checks
// Inputs the model cannot use, with a message per problem. The calculation only runs
// when this list is empty.
export function validateFeasibility(i: FeasibilityInput): string[] {
  const issues: string[] = [];
  const fraction = (key: keyof FeasibilityInput, label: string, max = 1) => {
    const v = i[key];
    if (v < 0 || v > max) issues.push(`${label} must be between 0 and ${max * 100} % (enter 10 % as 10, not 0.10).`);
  };
  for (const [key, value] of Object.entries(i) as [keyof FeasibilityInput, number][]) {
    if (!Number.isFinite(value)) issues.push(`${FIELD_LABELS[key] ?? key} is empty or not a number.`);
  }
  if (issues.length) return issues;
  if (!Number.isInteger(i.umur_proyek) || i.umur_proyek < 1 || i.umur_proyek > 100) issues.push("Project life must be a whole number of years, 1–100.");
  if (!Number.isInteger(i.masa_depresiasi) || i.masa_depresiasi < 1) issues.push("Depreciation period must be a whole number of years, at least 1.");
  if (!Number.isInteger(i.periode_augmentasi) || i.periode_augmentasi < 1) issues.push("Augmentation period must be a whole number of years, at least 1.");
  if (!Number.isInteger(i.tenor_capex) || i.tenor_capex < 1) issues.push("CAPEX loan tenor must be a whole number of years, at least 1.");
  if (!Number.isInteger(i.tenor_repex) || i.tenor_repex < 1) issues.push("REPEX loan tenor must be a whole number of years, at least 1.");
  if (i.discount_rate <= -1) issues.push("Discount rate must be above −100 %.");
  fraction("porsi_equity", "Equity share");
  fraction("pajak", "Tax rate");
  fraction("bunga_pinjaman", "Loan interest");
  fraction("dod", "Depth of discharge");
  fraction("rte", "Round-trip efficiency");
  fraction("degradasi", "Annual degradation");
  fraction("energy_sales", "Energy sales factor");
  if (i.durasi_ls_jam <= 0) issues.push("Load-shifting duration must be above 0 hours.");
  if (i.c_rate <= 0) issues.push("C-rate must be above 0.");
  if (i.kapasitas_mwh <= 0) issues.push("BESS capacity must be above 0 MWh.");
  if (i.hari_operasi < 0 || i.hari_operasi > 366) issues.push("Operating days must be between 0 and 366.");
  return issues;
}

// ------------------------------------------------------------------ workbook import
// Input cells of sheet "Cash Flow" in "Analisis Kelayakan BESS IP (28 OKTOBER 2026).xlsx".
// Derived cells (C13, C23, C27, C28, C32, C44, C46) are recalculated here, never read.
export const WORKBOOK_SHEET = "Cash Flow";
export const WORKBOOK_CELLS: Record<keyof FeasibilityInput, string> = {
  umur_proyek: "C5",
  masa_depresiasi: "C6",
  discount_rate: "C7",
  pajak: "C8",
  nilai_sisa: "C9",
  kurs: "C10",
  porsi_equity: "C12",
  bunga_pinjaman: "C14",
  tenor_capex: "C15",
  tenor_repex: "C16",
  kapasitas_mwh: "C18",
  dod: "C19",
  rte: "C20",
  degradasi: "C21",
  c_rate: "C22",
  hari_operasi: "C24",
  durasi_ls_jam: "C25",
  siklus_per_hari: "C26",
  periode_augmentasi: "C48",
  unit_capex_energi: "C30",
  unit_capex_daya: "C31",
  unit_repex: "C33",
  unit_opex: "C34",
  eskalasi_opex: "C35",
  unit_decex: "C36",
  tarif_ls: "C38",
  energy_sales: "C39",
  harga_gas: "C41",
  heat_rate: "C42",
  eskalasi_gas: "C43",
  om_variabel_usd_mwh: "C45",
  demand_mwh: "C47",
};
// Inputs the workbook stores as fractions (0.10 = 10 %).
export const FRACTION_INPUTS: (keyof FeasibilityInput)[] = [
  "discount_rate", "pajak", "porsi_equity", "bunga_pinjaman", "dod", "rte", "degradasi", "eskalasi_opex", "energy_sales", "eskalasi_gas",
];
// Results the workbook saved, to show whether the website reproduces them.
export const WORKBOOK_RESULTS = { npv: "C175", irr: "C176", dpp: "C177", bcr: "C178", bppBess: "C184", bppPltgu: "C185" } as const;

export type WorkbookImport = {
  input: Partial<FeasibilityInput>;
  issues: string[];
  saved: Partial<Record<keyof typeof WORKBOOK_RESULTS, number | string | null>>;
};

export function inputFromWorkbook(cells: Map<string, { value: number | string | null }>): WorkbookImport {
  const input: Partial<FeasibilityInput> = {};
  const issues: string[] = [];
  for (const [key, ref] of Object.entries(WORKBOOK_CELLS) as [keyof FeasibilityInput, string][]) {
    const v = cells.get(ref)?.value;
    const label = FIELD_LABELS[key] ?? key;
    if (typeof v !== "number" || !Number.isFinite(v)) {
      issues.push(`${label} (cell ${ref}) is empty or not a number${v === undefined || v === null ? "" : `: "${v}"`}.`);
      continue;
    }
    if (FRACTION_INPUTS.includes(key) && Math.abs(v) > 1) {
      issues.push(`${label} (cell ${ref}) holds ${v}; the workbook uses fractions (0.10 = 10 %).`);
      continue;
    }
    input[key] = v;
  }
  const saved = Object.fromEntries(
    Object.entries(WORKBOOK_RESULTS).map(([k, ref]) => [k, cells.get(ref)?.value ?? null]),
  ) as WorkbookImport["saved"];
  return { input, issues, saved };
}

// Shown in the form and in messages.
export const FIELD_LABELS: Partial<Record<keyof FeasibilityInput, string>> = {
  umur_proyek: "Project life",
  masa_depresiasi: "Depreciation period",
  discount_rate: "Discount rate (WACC)",
  pajak: "Corporate income tax",
  nilai_sisa: "Salvage value",
  kurs: "Exchange rate",
  porsi_equity: "Equity share",
  bunga_pinjaman: "Loan interest",
  tenor_capex: "CAPEX loan tenor",
  tenor_repex: "REPEX loan tenor",
  kapasitas_mwh: "BESS capacity",
  dod: "Depth of discharge",
  rte: "Round-trip efficiency",
  degradasi: "Annual degradation",
  c_rate: "C-rate",
  hari_operasi: "Operating days",
  durasi_ls_jam: "Load-shifting duration",
  siklus_per_hari: "Cycles per day",
  periode_augmentasi: "Augmentation period",
  unit_capex_energi: "Energy CAPEX",
  unit_capex_daya: "Power CAPEX",
  unit_repex: "REPEX",
  unit_opex: "OPEX",
  eskalasi_opex: "OPEX escalation",
  unit_decex: "Decommissioning",
  tarif_ls: "Load-shifting tariff",
  energy_sales: "Energy sales factor",
  harga_gas: "Gas price",
  heat_rate: "Heat rate",
  eskalasi_gas: "Gas price escalation",
  om_variabel_usd_mwh: "PLTGU variable O&M",
  demand_mwh: "PLTGU demand",
};
