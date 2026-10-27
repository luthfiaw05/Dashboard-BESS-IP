"use client";

import { Play } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { PfChart, SERIES } from "@/components/pf-chart";
import { NeedsInput, PageHeader, Segmented, Stat } from "@/components/ui";
import { HOURS, fmtOrDash, summarize, type Scenario } from "@/lib/model";

export default function Overview() {
  const app = useAppState();
  const r = app.activeResults;
  const d = r?.dispatch;
  const s = d ? summarize(d) : null;
  const context = `${app.scenarioLabel} · basis ${app.basisLabel}`;
  const canRun = app.activeProfiles !== null;

  return (
    <>
      <PageHeader
        crumb="PLN Indonesia Power / BESS / Simulasi"
        title="Optimasi sizing BESS"
        description="Ukuran BESS dengan biaya sistem minimum pada sistem PLTU, PLTGU dan BESS, berdasarkan profil beban probabilistik."
        actions={
          <>
            <Segmented<Scenario>
              label="Skenario"
              value={app.scenario}
              onChange={(v) => app.set("scenario", v)}
              options={[
                { value: "existing", label: "Existing" },
                { value: "2035", label: "Skenario 2035" },
              ]}
            />
            <button
              type="button"
              disabled={!canRun}
              title={canRun ? undefined : "Unggah profil beban terlebih dahulu"}
              className="flex h-10 cursor-pointer items-center gap-2 rounded-sm bg-gray-1000 px-4 text-button-14 text-background-100 transition-colors duration-150 hover:bg-gray-1000/90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play size={14} aria-hidden />
              Jalankan optimasi
            </button>
          </>
        }
      />

      <section aria-label="Ringkasan hasil" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Ukuran BESS"
          value={fmtOrDash(r?.bessPowerMw)}
          unit="MW"
          note={r ? `${fmtOrDash(r.bessEnergyMwh)} MWh` : "Menunggu hasil optimasi"}
        />
        <Stat label="Biaya BESS" value={fmtOrDash(r?.bessCost)} note="Capex + O&M, terannualisasi" />
        <Stat label="Biaya total PLTU + BESS" value={fmtOrDash(r?.totalCost)} note="Σ seluruh periode simulasi" />
        <Stat
          label="Beban puncak"
          value={fmtOrDash(s?.peakLoad)}
          unit="MW"
          note={s ? `SoC ${fmtOrDash(s.minSoc)}–${fmtOrDash(s.maxSoc)} %` : context}
        />
      </section>

      <PfChart
        title="Dispatch 24 jam"
        description={`P_load = P_PLTU + P_PLTGU + P_BESS · ${context}`}
        x={HOURS}
        xLabel="t"
        xUnit="h"
        plotHeight={280}
        empty={
          d ? undefined : canRun ? (
            "Jalankan optimasi untuk menampilkan dispatch."
          ) : (
            <NeedsInput text="Belum ada data." href="/data" cta="Unggah profil beban" />
          )
        }
        plots={[
          {
            title: "Daya aktif",
            unit: "MW",
            series: [
              { key: "load", label: "P_load", color: SERIES.ink, values: d?.load ?? [], dashed: true },
              { key: "pltu", label: "P_PLTU", color: SERIES.blue, values: d?.pltu ?? [] },
              { key: "pltgu", label: "P_PLTGU", color: SERIES.orange, values: d?.pltgu ?? [] },
              { key: "bess", label: "P_BESS", color: SERIES.aqua, values: d?.bess ?? [] },
            ],
          },
          {
            title: "State of charge BESS",
            unit: "%",
            yMin: 0,
            yMax: 100,
            series: [{ key: "soc", label: "SoC", color: SERIES.aqua, values: d?.soc ?? [] }],
          },
        ]}
        titleBlock={{
          left: "BESS IP · PLN Indonesia Power × UP2M",
          middle: `Grafik: Dispatch 24 jam · ${context}`,
          right: "P_BESS + = discharge",
        }}
      />
    </>
  );
}
