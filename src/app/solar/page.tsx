"use client";

import { useAppState } from "@/components/app-state";
import { Card, Field, NeedsInput, Notice, NumInput, PageHeader, Select, TextInput, ToggleRow } from "@/components/ui";
import type { Form } from "@/lib/model";
import { useLoadFile } from "@/lib/use-load-file";

export default function SolarPage() {
  const { form, update } = useAppState();
  const file = useLoadFile(form);
  const s = form.solar_pv;
  const set = (patch: Partial<Form["solar_pv"]>) => update((f) => ({ ...f, solar_pv: { ...f.solar_pv, ...patch } }));
  const columns = file.info?.columns.map((c, i) => ({ value: i, label: `${i}: ${c}` })) ?? [];
  const statistical = form.load.profile_mode === "daily_percentile";
  const off = !s.enabled;

  return (
    <>
      <PageHeader
        crumb="Solar PV"
        title="Solar PV"
        description="Opsional. Output PV = kapasitas terpasang × ketersediaan (0–1) dari kolom di file beban."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Aturan dispatch" bodyClassName="py-1">
          <ToggleRow
            label="Sertakan Solar PV dalam run"
            param="solar_pv.enabled"
            help="PV ikut melayani beban bersama pembangkit dan BESS."
            checked={s.enabled}
            onChange={(v) => set({ enabled: v })}
          />
          <ToggleRow
            label="Izinkan curtailment PV"
            param="solar_pv.allow_curtailment"
            help="Jika tidak dicentang, seluruh output PV yang tersedia wajib terserap."
            checked={s.allow_curtailment}
            disabled={off}
            onChange={(v) => set({ allow_curtailment: v })}
          />
        </Card>

        <Card title="Unit PV" description="Kapasitas dan biaya energi PV.">
          <div className={`grid gap-4 sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
            <div className="sm:col-span-2">
              <Field label="Nama unit PV" param="solar_pv.id">
                <TextInput value={s.id} disabled={off} onChange={(v) => set({ id: v })} />
              </Field>
            </div>
            <Field label="Kapasitas terpasang" param="solar_pv.p_nom_mw" unit="MW">
              <NumInput value={s.p_nom_mw} min={0} disabled={off} onChange={(v) => set({ p_nom_mw: v })} />
            </Field>
            <Field label="Biaya marginal" param="solar_pv.marginal_cost_usd_per_mwh" unit="$/MWh">
              <NumInput value={s.marginal_cost_usd_per_mwh} min={0} disabled={off} onChange={(v) => set({ marginal_cost_usd_per_mwh: v })} />
            </Field>
          </div>
        </Card>

        <Card
          title="Profil ketersediaan"
          description="Kolom bernilai 0–1 di file beban yang sama: 0 = tidak ada output, 1 = kapasitas penuh."
          className="lg:col-span-2"
        >
          <div className="flex flex-col gap-4">
            {!file.info && (
              <Notice>
                <NeedsInput text="Kolom muncul setelah file beban dipilih." href="/data" cta="Pilih file beban" />
              </Notice>
            )}
            <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${off ? "opacity-55" : ""}`}>
              <Field label="Kolom ketersediaan (p.u.)" param="solar_pv.availability_column">
                <Select
                  value={s.availability_column}
                  options={columns}
                  disabled={off || !columns.length}
                  placeholder={columns.length ? "Pilih…" : "Pilih file dulu"}
                  onChange={(v) => set({ availability_column: v })}
                />
              </Field>
              {statistical && (
                <Field label="Persentil PV" param="solar_pv.profile_percentile" unit="P%">
                  <NumInput value={s.profile_percentile} min={0} max={100} disabled={off} onChange={(v) => set({ profile_percentile: v })} />
                </Field>
              )}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
