"use client";

import { useAppState } from "@/components/app-state";
import { Card, Field, Notice, NumInput, PageHeader, TextInput, ToggleRow } from "@/components/ui";
import { fmtOrDash, sensitivityRows } from "@/lib/model";

const RESERVED = ["base", "parameter", "generator", "unit"];

// Display names only; the model matches the original parameter strings.
const DISPLAY: Record<string, string> = {
  "Combined PLTU + BESS technical minimum load (TML)": "TML gabungan PLTU + BESS",
  "Generator minimum load (Pmin)": "Pmin unit",
  "Combined PLTU + BESS ramp (MW/min; up = down)": "Ramp gabungan PLTU + BESS",
  "Generator minimum capacity factor (%)": "CF minimum unit",
  "BESS maximum power (MW)": "Daya maksimum BESS",
  "BESS overnight cost ($/kWh)": "Overnight cost BESS",
  "Other Generators price ($/MWh)": "Harga Other Generators",
};

export default function SensitivityPage() {
  const { form, update } = useAppState();
  const s = form.sensitivity;
  const rows = sensitivityRows(form);
  const names = s.scenarios;
  const invalid =
    names.some((n) => !n.trim() || RESERVED.includes(n.trim().toLowerCase())) ||
    new Set(names.map((n) => n.trim().toLowerCase())).size !== names.length;

  const setCount = (count: number | null) =>
    update((f) => {
      const n = Math.max(0, Math.min(12, Math.round(count ?? 0)));
      const current = f.sensitivity.scenarios;
      const scenarios = Array.from({ length: n }, (_, i) => current[i] ?? "");
      return { ...f, sensitivity: { ...f.sensitivity, scenarios } };
    });

  return (
    <>
      <PageHeader
        crumb="Sensitivitas"
        title="Sensitivitas"
        description="Opsional. Setiap kolom skenario adalah satu run tambahan setelah kasus dasar. Isi hanya nilai yang ingin diubah; sel kosong memakai nilai dasar."
      />

      <Card title="Skenario" bodyClassName="p-0">
        <ToggleRow
          label="Jalankan analisis sensitivitas"
          param="sensitivity_enabled"
          help="Kasus dasar dijalankan dulu, lalu setiap skenario yang berisi minimal satu nilai."
          checked={s.enabled}
          onChange={(v) => update((f) => ({ ...f, sensitivity: { ...f.sensitivity, enabled: v } }))}
        >
          <Field param="sensitivity_scenario_count" unit="skenario">
            <NumInput ariaLabel="Jumlah skenario (1–12)" value={names.length || null} min={1} max={12} step={1} onChange={setCount} />
          </Field>
        </ToggleRow>
        <div className="flex flex-col gap-5 border-t border-gray-alpha-400 p-5 empty:hidden">
          {names.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {names.map((name, i) => (
                <Field key={i} label={`Nama skenario ${i + 1}`} help="Maks. 40 karakter">
                  <TextInput
                    value={name}
                    onChange={(v) =>
                      update((f) => ({
                        ...f,
                        sensitivity: { ...f.sensitivity, scenarios: f.sensitivity.scenarios.map((x, j) => (j === i ? v.slice(0, 40) : x)) },
                      }))
                    }
                  />
                </Field>
              ))}
            </div>
          )}
          {s.enabled && invalid && (
            <Notice tone="warning">Nama skenario harus terisi, unik, dan tidak boleh Base, Parameter, Generator, atau Unit.</Notice>
          )}
        </div>
      </Card>

      <Card
        title="Matriks skenario"
        description="Baris parameter muncul otomatis dari input Anda: unit pembangkit aktif, PLTU pasangan, dan BESS."
        bodyClassName="p-0"
      >
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-copy-13 text-gray-900">
            Belum ada parameter. Isi pembangkit, pasangan PLTU, atau BESS terlebih dahulu.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-label-13">
              <thead className="bg-background-200 text-gray-900">
                <tr>
                  {["Parameter", "Unit pembangkit", "Nilai dasar", "Satuan"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-medium">
                      {h}
                    </th>
                  ))}
                  {names.map((n, i) => (
                    <th key={i} className="px-3 py-2 text-left font-medium text-gray-1000">
                      {n || `Skenario ${i + 1}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-gray-alpha-400">
                    <td className="px-3 py-1.5" title={r.Parameter}>
                      {DISPLAY[r.Parameter] ?? r.Parameter}
                    </td>
                    <td className="px-3 py-1.5">{r.Generator}</td>
                    <td className="px-3 py-1.5 tabular-nums">{fmtOrDash(r.Base)}</td>
                    <td className="px-3 py-1.5 text-gray-900">{r.Unit}</td>
                    {names.map((n, i) => (
                      <td key={i} className="min-w-[110px] px-1 py-1">
                        <NumInput
                          ariaLabel={`${r.Parameter} ${r.Generator} ${n}`}
                          value={s.values[r.key]?.[String(i)] ?? null}
                          min={0}
                          disabled={!s.enabled || !n.trim()}
                          onChange={(v) =>
                            update((f) => ({
                              ...f,
                              sensitivity: {
                                ...f.sensitivity,
                                values: { ...f.sensitivity.values, [r.key]: { ...f.sensitivity.values[r.key], [String(i)]: v } },
                              },
                            }))
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
