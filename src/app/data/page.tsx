"use client";

import { Upload } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Card, PageHeader, Segmented } from "@/components/ui";
import { HOURS, QUANTILES, fmtOrDash, type Quantile } from "@/lib/model";

// Ordinal blue ramp: quantiles are ordered, so they share one hue light→dark.
const Q_COLOR: Record<Quantile, string> = { Q10: SERIES.blueLight, Q50: SERIES.blue, Q90: SERIES.blueDark };

export default function DataPage() {
  const app = useAppState();
  const profiles = app.activeProfiles;

  return (
    <>
      <PageHeader
        crumb="PLN Indonesia Power / BESS / Data sistem"
        title="Data sistem"
        description="Profil beban per jam dan kuantil beban yang dipakai sebagai basis optimasi."
        actions={
          <Segmented<Quantile>
            label="Kuantil beban"
            value={app.quantile}
            onChange={(v) => app.set("quantile", v)}
            options={QUANTILES.map((q) => ({ value: q, label: q }))}
          />
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <PfChart
          title="Profil beban probabilistik"
          description={`${app.scenarioLabel} · kuantil terpilih ${app.quantile}`}
          x={HOURS}
          xLabel="t"
          xUnit="h"
          plotHeight={320}
          empty={profiles ? undefined : "Belum ada data. Unggah profil beban untuk menampilkan grafik."}
          plots={[
            {
              title: "Beban sistem per kuantil",
              unit: "MW",
              series: QUANTILES.map((q) => ({
                key: q,
                label: q === app.quantile ? `${q} (terpilih)` : q,
                color: Q_COLOR[q],
                values: profiles?.[q] ?? [],
                dashed: q !== app.quantile,
              })),
            },
          ]}
          titleBlock={{
            left: "BESS IP · PLN Indonesia Power × UP2M",
            middle: `Grafik: Profil beban · ${app.scenarioLabel}`,
            right: profiles ? "Sumber: file unggahan" : "Belum ada data",
          }}
        />

        <div className="flex flex-col gap-6">
          <Card title="Profil beban" description={`${app.scenarioLabel} · format .csv atau .xlsx, resolusi per jam`}>
            <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-gray-500 bg-background-200 px-4 py-8 text-center">
              <Upload size={20} className="text-gray-900" aria-hidden />
              <p className="text-copy-13 text-gray-900">Seret file ke sini atau</p>
              <button
                type="button"
                className="h-8 cursor-pointer rounded-sm bg-background-100 px-3 text-button-14 shadow-border transition-colors duration-150 hover:bg-gray-100"
              >
                Pilih file
              </button>
            </div>
          </Card>

          <Card title="Statistik" bodyClassName="p-0">
            <table className="w-full text-label-13">
              <thead className="bg-background-200 text-gray-900">
                <tr>
                  <th className="px-5 py-2 text-left font-medium">Kuantil</th>
                  <th className="px-5 py-2 text-right font-medium">Puncak</th>
                  <th className="px-5 py-2 text-right font-medium">Minimum</th>
                </tr>
              </thead>
              <tbody>
                {QUANTILES.map((q) => {
                  const v = profiles?.[q];
                  return (
                    <tr
                      key={q}
                      className={`border-t border-gray-alpha-400 ${q === app.quantile ? "bg-blue-100" : ""}`}
                    >
                      <td className="px-5 py-2 font-medium">{q}</td>
                      <td className="px-5 py-2 text-right tabular-nums">{fmtOrDash(v && Math.max(...v))} MW</td>
                      <td className="px-5 py-2 text-right tabular-nums">{fmtOrDash(v && Math.min(...v))} MW</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </div>
      </div>
    </>
  );
}
