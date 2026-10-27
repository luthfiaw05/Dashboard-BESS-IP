"use client";

import { useAppState } from "@/components/app-state";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Card, NeedsInput, PageHeader } from "@/components/ui";

const PMIN = [30, 35, 40, 45, 50, 55, 60, 65, 70];

export default function SensitivityPage() {
  const app = useAppState();
  const canRun = app.activeProfiles !== null;

  return (
    <>
      <PageHeader
        crumb="PLN Indonesia Power / BESS / Sensitivitas"
        title="Sensitivitas Pmin PLTU"
        description="Pengaruh batas Pmin PLTU terhadap ukuran BESS optimal dan biaya sistem."
      />

      <PfChart
        title="Ukuran BESS terhadap Pmin"
        description={`${app.scenarioLabel} · basis ${app.basisLabel}`}
        x={PMIN}
        xLabel="Pmin"
        xUnit="%"
        plotHeight={240}
        empty={
          canRun ? (
            "Jalankan optimasi untuk setiap nilai Pmin untuk menampilkan sensitivitas."
          ) : (
            <NeedsInput text="Belum ada data." href="/data" cta="Unggah profil beban" />
          )
        }
        plots={[
          {
            title: "Ukuran BESS optimal",
            unit: "MW",
            series: [{ key: "size", label: "P_BESS", color: SERIES.aqua, values: [] }],
          },
          {
            title: "Biaya total PLTU + BESS",
            unit: "¢/kWh",
            series: [{ key: "cost", label: "Biaya total", color: SERIES.blue, values: [] }],
          },
        ]}
        titleBlock={{
          left: "BESS IP · PLN Indonesia Power × UP2M",
          middle: `Grafik: Sensitivitas Pmin · ${app.scenarioLabel}`,
          right: "Belum ada data",
        }}
      />

      <Card title="Ringkasan sensitivitas" description="Terisi setelah optimasi dijalankan per nilai Pmin." bodyClassName="overflow-x-auto">
        <table className="w-full min-w-[480px] text-label-13">
          <thead className="bg-background-200 text-gray-900">
            <tr>
              {["Pmin", "Ukuran BESS", "Biaya PLTU", "Δ biaya"].map((h, i) => (
                <th key={h} className={`px-5 py-2 font-medium ${i === 0 ? "text-left" : "text-right"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PMIN.map((p) => {
              const current = app.constraints.pmin.value === p;
              return (
                <tr key={p} className={`border-t border-gray-alpha-400 ${current ? "bg-blue-100" : ""}`}>
                  <td className="px-5 py-2 tabular-nums">
                    {p} %{current && <span className="ml-2 text-label-12 text-blue-900">aktif</span>}
                  </td>
                  <td className="px-5 py-2 text-right text-gray-900">— MW</td>
                  <td className="px-5 py-2 text-right text-gray-900">— ¢/kWh</td>
                  <td className="px-5 py-2 text-right text-gray-900">—</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}
