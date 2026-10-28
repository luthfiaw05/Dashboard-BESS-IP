"""Reference results of the feasibility script for the parity test (feasibility-parity.mts).

    ../backend/.venv/Scripts/python.exe scripts/feasibility_fixtures.py

Runs backend/analisis_kelayakan_bess_ip.py (the reference) on several input sets and writes
scripts/feasibility-fixtures.json: the inputs, the summary and every row of the yearly table.
"""

import json
import sys
from dataclasses import asdict
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parents[1] / "backend"))
from analisis_kelayakan_bess_ip import Input, hitung  # noqa: E402

CASES = {
    "defaults": {},
    "financing_and_augmentation": dict(harga_gas=12.0, degradasi=0.03, periode_augmentasi=7, tenor_capex=12,
                                        tenor_repex=6, porsi_equity=0.4, bunga_pinjaman=0.08),
    "no_payback": dict(umur_proyek=30, masa_depresiasi=25, periode_augmentasi=4, tarif_ls=0.05, discount_rate=0.08),
    "zero_interest_crate_limited": dict(bunga_pinjaman=0.0, eskalasi_opex=0.0, eskalasi_gas=0.0, durasi_ls_jam=1.0,
                                         siklus_per_hari=1.0),
    "no_degradation_short_life": dict(degradasi=0.0, umur_proyek=10, masa_depresiasi=15, periode_augmentasi=10,
                                       tenor_capex=15),
    "large_plant": dict(kapasitas_mwh=400.0, c_rate=0.25, hari_operasi=330, energy_sales=0.75, nilai_sisa=1000000.0),
}


def number(v):
    return None if v is None else float(v)


cases = []
for name, overrides in CASES.items():
    inp = Input(**overrides)
    h = hitung(inp)
    rows = {k: [float(x) for x in v] for k, v in h["tabel"].items() if k != "Periode"}
    cases.append({
        "name": name,
        "input": {**asdict(inp)},
        "summary": {
            "npv": h["npv"], "irr": number(h["irr"]), "dpp": h["dpp"] if isinstance(h["dpp"], int) else None,
            "bcr": float(h["bcr"]), "npv_cek": h["npv_cek"], "bpp_bess": float(h["bpp_bess"]),
            "bpp_pltgu": float(h["bpp_pltgu"]), "jumlah_blok_repex": h["jumlah_blok_repex"],
            "layak": h["npv"] > 0,
        },
        "row_names": list(rows),
        "rows": list(rows.values()),
    })
(HERE / "feasibility-fixtures.json").write_text(json.dumps({"cases": cases}, indent=1), encoding="utf-8")
print(f"{len(cases)} cases written")
