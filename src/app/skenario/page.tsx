"use client";

import { SCENARIO_LABEL, useAppState } from "@/components/app-state";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Card, NeedsInput, PageHeader } from "@/components/ui";
import { HOURS, fmt, summarize, type Results } from "@/lib/model";

export default function ScenarioPage() {
  const app = useAppState();
  const ex = app.results.existing;
  const fut = app.results["2035"];
  const both = ex !== null && fut !== null;

  const rows: { label: string; unit: string; pick: (r: Results) => number }[] = [
    { label: "Ukuran BESS", unit: "MW", pick: (r) => r.bessPowerMw },
    { label: "Kapasitas energi BESS", unit: "MWh", pick: (r) => r.bessEnergyMwh },
    { label: "Biaya BESS", unit: "", pick: (r) => r.bessCost },
    { label: "Biaya total PLTU + BESS", unit: "", pick: (r) => r.totalCost },
    { label: "Beban puncak", unit: "MW", pick: (r) => summarize(r.dispatch).peakLoad },
  ];

  return (
    <>
      <PageHeader
        crumb="PLN Indonesia Power / BESS / Skenario"
        title="Perbandingan skenario"
        description={`${SCENARIO_LABEL.existing} dibandingkan dengan ${SCENARIO_LABEL["2035"]} pada basis ${app.basisLabel}.`}
      />

      <PfChart
        title="Beban dan dispatch BESS per skenario"
        description={`Basis ${app.basisLabel}`}
        x={HOURS}
        xLabel="t"
        xUnit="h"
        plotHeight={260}
        empty={
          both ? undefined : (
            <NeedsInput
              text="Butuh hasil optimasi untuk kedua skenario."
              href="/"
              cta="Jalankan optimasi"
            />
          )
        }
        plots={[
          {
            title: "Beban sistem",
            unit: "MW",
            series: [
              { key: "ex", label: SCENARIO_LABEL.existing, color: SERIES.blue, values: ex?.dispatch.load ?? [] },
              { key: "fut", label: SCENARIO_LABEL["2035"], color: SERIES.orange, values: fut?.dispatch.load ?? [] },
            ],
          },
          {
            title: "Daya BESS",
            unit: "MW",
            series: [
              { key: "ex-b", label: SCENARIO_LABEL.existing, color: SERIES.blue, values: ex?.dispatch.bess ?? [] },
              { key: "fut-b", label: SCENARIO_LABEL["2035"], color: SERIES.orange, values: fut?.dispatch.bess ?? [] },
            ],
          },
        ]}
        titleBlock={{
          left: "BESS IP · PLN Indonesia Power × UP2M",
          middle: `Grafik: Perbandingan skenario · ${app.basisLabel}`,
          right: both ? "Sumber: hasil optimasi" : "Belum ada data",
        }}
      />

      <Card title="Indikator" bodyClassName="overflow-x-auto">
        <table className="w-full min-w-[560px] text-label-13">
          <thead className="bg-background-200 text-gray-900">
            <tr>
              <th className="px-5 py-2 text-left font-medium">Indikator</th>
              <th className="px-5 py-2 text-right font-medium">{SCENARIO_LABEL.existing}</th>
              <th className="px-5 py-2 text-right font-medium">{SCENARIO_LABEL["2035"]}</th>
              <th className="px-5 py-2 text-right font-medium">Selisih</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const a = ex ? r.pick(ex) : null;
              const b = fut ? r.pick(fut) : null;
              return (
                <tr key={r.label} className="border-t border-gray-alpha-400">
                  <td className="px-5 py-2.5">{r.label}</td>
                  <Cell v={a} unit={r.unit} />
                  <Cell v={b} unit={r.unit} />
                  <Cell v={a === null || b === null ? null : b - a} unit={r.unit} signed />
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}

function Cell({ v, unit, signed }: { v: number | null; unit: string; signed?: boolean }) {
  if (v === null) return <td className="px-5 py-2.5 text-right text-gray-900">—</td>;
  const text = `${signed && v > 0 ? "+" : ""}${fmt(v)} ${unit}`;
  return <td className="px-5 py-2.5 text-right tabular-nums">{text}</td>;
}
