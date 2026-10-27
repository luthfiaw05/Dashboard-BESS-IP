"use client";

import { useAppState, type Basis, type ConstraintKey, type Period } from "@/components/app-state";
import { Card, PageHeader, Segmented } from "@/components/ui";
import { HOURS } from "@/lib/model";

const DAY_LABELS = ["1 Jan", "2 Jan", "3 Jan", "4 Jan", "5 Jan"];

const CONSTRAINTS: { key: ConstraintKey; name: string; desc: string; unit: string }[] = [
  { key: "pmin", name: "Pmin PLTU", desc: "Batas pembebanan minimum terhadap kapasitas", unit: "%" },
  { key: "ramp", name: "Ramp rate PLTU", desc: "Laju perubahan daya maksimum", unit: "%/menit" },
  { key: "cf", name: "Capacity factor PLTU", desc: "Faktor kapasitas minimum tahunan", unit: "%" },
];

export default function OptimizationPage() {
  const app = useAppState();
  const yearMode = app.period === "year";
  const selectedDays = app.days.filter(Boolean).length;

  return (
    <>
      <PageHeader
        crumb="PLN Indonesia Power / BESS / Objective & constraints"
        title="Objective & constraints"
        description="Fungsi tujuan, basis beban, periode simulasi dan batasan operasi PLTU."
      />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Objective" description="Minimasi biaya sistem pada basis beban terpilih" bodyClassName="flex flex-col gap-6 p-5">
          <div className="overflow-x-auto rounded-md bg-background-200 px-4 py-3 text-copy-14 shadow-border">
            <p className="font-medium">
              min Σ<sub>t</sub> ( C<sub>PLTU</sub> + C<sub>PLTGU</sub> + C<sub>BESS</sub> )
            </p>
            <p className="text-gray-900">
              s.t. P<sub>load</sub> = P<sub>PLTU</sub> + P<sub>PLTGU</sub> + P<sub>BESS</sub>
            </p>
          </div>

          <Row label="Basis beban">
            <Segmented<Basis>
              label="Basis beban"
              value={app.basis}
              onChange={(v) => app.set("basis", v)}
              options={[
                { value: "quantile", label: `Kuantil terpilih (${app.quantile})` },
                { value: "average", label: "Rata-rata" },
              ]}
            />
          </Row>

          <Row label="Periode simulasi">
            <Segmented<Period>
              label="Periode simulasi"
              value={app.period}
              onChange={(v) => app.set("period", v)}
              options={[
                { value: "days", label: "Hari terpilih" },
                { value: "year", label: "Setahun (365 hari)" },
              ]}
            />
          </Row>

          <div className="overflow-x-auto rounded-md shadow-border">
            <div className="min-w-[560px]">
              <div className="grid grid-cols-[96px_1fr] bg-background-200 text-label-12 text-gray-900">
                <span className="px-3 py-2">Hari</span>
                <div className="grid grid-cols-24 gap-0.5 py-2 pr-3 text-center text-[10px] tabular-nums">
                  {HOURS.map((h) => (
                    <span key={h}>{h}</span>
                  ))}
                </div>
              </div>
              {DAY_LABELS.map((label, i) => {
                const on = yearMode || app.days[i];
                return (
                  <div key={label} className="grid grid-cols-[96px_1fr] items-center border-t border-gray-alpha-400">
                    <label className="flex cursor-pointer items-center gap-2 px-3 py-2.5 text-label-13">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={yearMode}
                        onChange={() => app.toggleDay(i)}
                        className="size-4 accent-blue-700"
                      />
                      {label}
                    </label>
                    <div className="grid grid-cols-24 gap-0.5 pr-3" aria-hidden>
                      {HOURS.map((h) => (
                        <span key={h} className={`h-3.5 rounded-[2px] ${on ? "bg-blue-400" : "bg-gray-100"}`} />
                      ))}
                    </div>
                  </div>
                );
              })}
              <p className="border-t border-gray-alpha-400 px-3 py-2 text-label-12 text-gray-900">
                {yearMode
                  ? "Seluruh 365 hari × 24 jam disimulasikan."
                  : `${selectedDays} hari terpilih × 24 jam. Contoh 5 hari pertama ditampilkan.`}
              </p>
            </div>
          </div>
        </Card>

        <Card title="Constraints" description="Batasan operasi PLTU yang diperhitungkan" bodyClassName="p-0">
          <ul>
            {CONSTRAINTS.map((c) => {
              const state = app.constraints[c.key];
              return (
                <li
                  key={c.key}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-alpha-400 px-5 py-4 last:border-b-0"
                >
                  <label className="flex min-w-0 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={state.on}
                      onChange={() => app.setConstraint(c.key, { on: !state.on })}
                      className="size-4 accent-blue-700"
                    />
                    <span>
                      <span className="block text-label-14 font-medium">{c.name}</span>
                      <span className="block text-label-12 text-gray-900">{c.desc}</span>
                    </span>
                  </label>
                  <span
                    className={`flex h-9 items-center overflow-hidden rounded-sm shadow-border focus-within:shadow-focus ${
                      state.on ? "bg-background-100" : "bg-background-200 text-gray-700"
                    }`}
                  >
                    <input
                      type="number"
                      aria-label={c.name}
                      value={state.value}
                      disabled={!state.on}
                      onChange={(e) => app.setConstraint(c.key, { value: Number(e.target.value) })}
                      className="h-full w-16 bg-transparent px-3 tabular-nums outline-none focus-visible:shadow-none"
                    />
                    <span className="flex h-full items-center border-l border-gray-alpha-400 bg-background-200 px-2.5 text-label-12 text-gray-900">
                      {c.unit}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-label-14 font-medium">{label}</span>
      {children}
    </div>
  );
}
