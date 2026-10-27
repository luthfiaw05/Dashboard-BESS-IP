"use client";

import { useState } from "react";
import { useAppState } from "@/components/app-state";
import {
  Button,
  Card,
  Field,
  Notice,
  NumInput,
  PageHeader,
  Select,
  SettingRow,
  SourceBadge,
  SubLabel,
  TextInput,
  ToggleRow,
} from "@/components/ui";
import { activeGeneratorIds, fmt, isOtherGenerators, type Form, type Num } from "@/lib/model";
import { applyBess, useTemplates } from "@/lib/templates";

export default function BessPage() {
  const { form, update } = useAppState();
  const { data: templates, error } = useTemplates();
  const [templatePath, setTemplatePath] = useState("");
  const b = form.bess;
  const p = form.pair;
  const setB = (patch: Partial<Form["bess"]>) => update((f) => ({ ...f, bess: { ...f.bess, ...patch } }));
  const setP = (patch: Partial<Form["pair"]>) => update((f) => ({ ...f, pair: { ...f.pair, ...patch } }));
  const off = !b.enabled;

  const pairOptions = activeGeneratorIds(form).filter((id) => !isOtherGenerators(id));
  const plant = form.generators.find((g) => g.id.trim() === p.generator_id);
  const energy = b.p_nom_max_mw !== null && b.max_hours !== null ? b.p_nom_max_mw * b.max_hours : null;
  const num = (label: string, param: string, unit: string, value: Num, onChange: (v: Num) => void, min?: number, max?: number) => (
    <Field label={label} param={param} unit={unit}>
      <NumInput value={value} min={min} max={max} disabled={off} onChange={onChange} />
    </Field>
  );

  return (
    <>
      <PageHeader
        crumb="BESS"
        title="BESS & PLTU pasangan"
        description="Batas kapasitas BESS yang boleh dipilih optimizer, karakteristik baterai, biaya, dan batasan gabungan dengan satu PLTU."
        actions={
          <>
            <SourceBadge path={form.sources.bess} />
            <div className="w-64 max-w-full">
              <Select
                ariaLabel="Template BESS dari file model"
                placeholder="Template dari file model…"
                value={templatePath}
                options={(templates?.bess ?? []).map((t) => ({ value: t.path, label: t.path }))}
                onChange={setTemplatePath}
              />
            </div>
            <Button
              disabled={!templatePath}
              onClick={() => {
                const t = templates?.bess.find((x) => x.path === templatePath);
                if (t) update((f) => applyBess(f, t));
              }}
            >
              Muat template
            </Button>
          </>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Spesifikasi BESS"
          description="Optimizer memilih daya hingga batas maksimum; energi = daya × durasi."
          aside={
            <label className="flex cursor-pointer items-center gap-2 text-label-13" title="bess.enabled">
              <input type="checkbox" className="size-4 accent-blue-700" checked={b.enabled} onChange={(e) => setB({ enabled: e.target.checked })} />
              Sertakan dalam run
            </label>
          }
          bodyClassName="p-0"
        >
          <div className={`grid sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
            <div className="flex flex-col gap-4 p-5 sm:border-r sm:border-gray-alpha-400">
              <SubLabel>Teknis</SubLabel>
              <Field label="Nama BESS" param="id">
                <TextInput value={b.id} disabled={off} onChange={(v) => setB({ id: v })} />
              </Field>
              {num("Daya maksimum", "p_nom_max_mw", "MW", b.p_nom_max_mw, (v) => setB({ p_nom_max_mw: v }), 0.001)}
              {num("Durasi", "max_hours", "jam", b.max_hours, (v) => setB({ max_hours: v }), 0.1)}
              <Field label="Energi maksimum">
                <span className="flex h-8 items-center rounded-sm bg-background-200 px-2.5 text-label-13 tabular-nums shadow-border">
                  {energy === null ? "—" : `${fmt(energy)} MWh`}
                </span>
              </Field>
            </div>
            <div className="flex flex-col gap-4 border-t border-gray-alpha-400 p-5 sm:border-t-0">
              <SubLabel>Efisiensi</SubLabel>
              {num("Efisiensi charge", "charge_efficiency × 100", "%", b.charge_efficiency_pct, (v) => setB({ charge_efficiency_pct: v }), 0.1, 100)}
              {num(
                "Efisiensi discharge",
                "discharge_efficiency × 100",
                "%",
                b.discharge_efficiency_pct,
                (v) => setB({ discharge_efficiency_pct: v }),
                0.1,
                100,
              )}
              <Field label="Efisiensi round-trip">
                <span className="flex h-8 items-center rounded-sm bg-background-200 px-2.5 text-label-13 tabular-nums shadow-border">
                  {b.charge_efficiency_pct !== null && b.discharge_efficiency_pct !== null
                    ? `${fmt((b.charge_efficiency_pct * b.discharge_efficiency_pct) / 100)} %`
                    : "—"}
                </span>
              </Field>
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          <Card title="State of charge" description="Batas dan kondisi awal muatan baterai.">
            <div className={`flex flex-col gap-4 ${off ? "opacity-55" : ""}`}>
              <div className="grid gap-3 sm:grid-cols-3">
                {num("SOC minimum", "soc_min_pu × 100", "%", b.soc_min_pct, (v) => setB({ soc_min_pct: v }), 0, 100)}
                {num("SOC awal", "initial_soc_pu × 100", "%", b.initial_soc_pct, (v) => setB({ initial_soc_pct: v }), 0, 100)}
                {num("SOC maksimum", "soc_max_pu × 100", "%", b.soc_max_pct, (v) => setB({ soc_max_pct: v }), 0, 100)}
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-label-13" title="cyclic_state_of_charge">
                <input
                  type="checkbox"
                  className="size-4 accent-blue-700"
                  checked={b.cyclic_state_of_charge}
                  disabled={off}
                  onChange={(e) => setB({ cyclic_state_of_charge: e.target.checked })}
                />
                SOC siklik: SOC akhir periode sama dengan SOC awal
              </label>
            </div>
          </Card>

          <Card title="Biaya" description="Overnight cost dianuitaskan per MWh energi; O&M tetap per MW daya.">
            <div className={`grid gap-3 sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
              {num("Overnight cost", "overnight_cost_per_mwh ÷ 1000", "$/kWh", b.overnight_cost_usd_per_kwh, (v) => setB({ overnight_cost_usd_per_kwh: v }), 0)}
              {num("O&M tetap", "fom_cost_per_mw_year ÷ 1000", "$/kW·th", b.fom_cost_usd_per_kw_year, (v) => setB({ fom_cost_usd_per_kw_year: v }), 0)}
              {num("Tingkat diskonto", "discount_rate × 100", "%", b.discount_rate_pct, (v) => setB({ discount_rate_pct: v }), 0, 99.9)}
              {num("Umur ekonomis", "lifetime_years", "tahun", b.lifetime_years, (v) => setB({ lifetime_years: v }), 0.1)}
            </div>
          </Card>
        </div>
      </div>

      <Card
        title="Batasan PLTU + BESS"
        description="Satu PLTU digabung dengan BESS untuk batasan beban minimum teknis (TML) dan ramp gabungan."
        bodyClassName="p-0"
      >
        <div className="border-b border-gray-alpha-400 px-5 py-4">
          <SettingRow label="PLTU pasangan" param="paired_ramp_generator_id = paired_tml_generator_id" help={pairOptions.length ? undefined : "Aktifkan minimal satu PLTU di halaman Pembangkit."}>
            <div className="w-56">
              <Select
                ariaLabel="PLTU pasangan"
                value={p.generator_id}
                options={pairOptions.map((id) => ({ value: id, label: id }))}
                disabled={!pairOptions.length}
                onChange={(v) => setP({ generator_id: v })}
              />
            </div>
          </SettingRow>
        </div>
        <ToggleRow
          label="TML gabungan PLTU + BESS"
          param="paired_tml_constraint_enabled"
          checked={p.tml_enabled}
          onChange={(v) => setP({ tml_enabled: v })}
          help={
            plant?.p_max_mw != null && p.tml_minimum_pct !== null
              ? `Output PLTU + discharge − charge ≥ ${fmt((plant.p_max_mw * p.tml_minimum_pct) / 100)} MW selama ${plant.id} ON (Pmax ${fmt(plant.p_max_mw)} MW).`
              : "Output PLTU + discharge BESS − charge BESS ≥ TML selama PLTU ON."
          }
        >
          <Field param="paired_tml_minimum_pct" unit="% Pmax">
            <NumInput ariaLabel="TML gabungan" value={p.tml_minimum_pct} min={0} max={100} disabled={!p.tml_enabled} onChange={(v) => setP({ tml_minimum_pct: v })} />
          </Field>
        </ToggleRow>
        <ToggleRow
          label="Ramp gabungan PLTU + BESS"
          param="paired_ramp_constraint_enabled"
          checked={p.ramp_enabled}
          onChange={(v) => setP({ ramp_enabled: v })}
          help={
            plant && p.ramp_mw_per_min !== null && plant.ramp_up_mw_per_min !== null && plant.ramp_down_mw_per_min !== null
              ? `${plant.id} ramp ${fmt(plant.ramp_up_mw_per_min)}/${fmt(plant.ramp_down_mw_per_min)} MW/menit; BESS menyuplai sisa ${fmt(Math.max(0, p.ramp_mw_per_min - plant.ramp_up_mw_per_min))} naik dan ${fmt(Math.max(0, p.ramp_mw_per_min - plant.ramp_down_mw_per_min))} turun.`
              : "Naik = turun. Berlaku pada output PLTU + discharge − charge; batas ramp PLTU sendiri tetap berlaku."
          }
        >
          <Field param="paired_ramp_up_mw_per_min = paired_ramp_down_mw_per_min" unit="MW/menit">
            <NumInput ariaLabel="Ramp gabungan" value={p.ramp_mw_per_min} min={0} disabled={!p.ramp_enabled} onChange={(v) => setP({ ramp_mw_per_min: v })} />
          </Field>
        </ToggleRow>
      </Card>
    </>
  );
}
