"use client";

import { useAppState } from "@/components/app-state";
import { Card, Field, Notice, NumInput, PageHeader, Section, SubLabel, Switch, TemplatePicker, TextInput } from "@/components/ui";
import { fmt, type Form, type Num } from "@/lib/model";
import { applyBess, useTemplates } from "@/lib/templates";

export default function BessPage() {
  const { form, update } = useAppState();
  const { data: templates, error } = useTemplates();
  const b = form.bess;
  const setB = (patch: Partial<Form["bess"]>) => update((f) => ({ ...f, bess: { ...f.bess, ...patch } }));
  const off = !b.enabled;

  const energy = b.p_nom_max_mw !== null && b.max_hours !== null ? b.p_nom_max_mw * b.max_hours : null;
  const num = (label: string, param: string, unit: string, value: Num, onChange: (v: Num) => void, min?: number, max?: number) => (
    <Field label={label} param={param} unit={unit}>
      <NumInput value={value} min={min} max={max} disabled={off} onChange={onChange} />
    </Field>
  );

  return (
    <>
      <PageHeader
        crumb="BESS Data"
        title="BESS Data"
        description="Battery size limits, efficiency and costs."
      />
      {error && <Notice tone="error">{error}</Notice>}

      <Section
        title="BESS parameters"
        description="Fill in by hand or load a template."
        source={form.sources.bess}
        aside={
          <TemplatePicker
            label="BESS template from model files"
            paths={(templates?.bess ?? []).map((t) => t.path)}
            onLoad={(path) => {
              const t = templates?.bess.find((x) => x.path === path);
              if (t) update((f) => applyBess(f, t));
            }}
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="BESS specification"
          description="The optimizer sizes the BESS up to these limits."
          aside={
            <Switch
              text="Include in run"
              label="Include BESS in run"
              param="bess.enabled"
              checked={b.enabled}
              onChange={(v) => setB({ enabled: v })}
            />
          }
          bodyClassName="p-0"
        >
          <div className={`grid sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
            <div className="flex flex-col gap-4 p-5 sm:border-r sm:border-gray-alpha-400">
              <SubLabel>Technical</SubLabel>
              <Field label="BESS name" param="id">
                <TextInput value={b.id} disabled={off} onChange={(v) => setB({ id: v })} />
              </Field>
              {num("Maximum power", "p_nom_max_mw", "MW", b.p_nom_max_mw, (v) => setB({ p_nom_max_mw: v }), 0.001)}
              {num("Duration", "max_hours", "hours", b.max_hours, (v) => setB({ max_hours: v }), 0.1)}
              <Field label="Maximum energy">
                <span className="flex h-8 items-center rounded-sm bg-background-200 px-2.5 text-label-13 tabular-nums shadow-border">
                  {energy === null ? "—" : `${fmt(energy)} MWh`}
                </span>
              </Field>
            </div>
            <div className="flex flex-col gap-4 border-t border-gray-alpha-400 p-5 sm:border-t-0">
              <SubLabel>Efficiency</SubLabel>
              {num("Charge efficiency", "charge_efficiency × 100", "%", b.charge_efficiency_pct, (v) => setB({ charge_efficiency_pct: v }), 0.1, 100)}
              {num(
                "Discharge efficiency",
                "discharge_efficiency × 100",
                "%",
                b.discharge_efficiency_pct,
                (v) => setB({ discharge_efficiency_pct: v }),
                0.1,
                100,
              )}
              <Field label="Round-trip efficiency">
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
          <Card title="State of charge" description="Storage limits and starting level.">
            <div className={`flex flex-col gap-4 ${off ? "opacity-55" : ""}`}>
              <div className="grid gap-3 sm:grid-cols-3">
                {num("Minimum SOC", "soc_min_pu × 100", "%", b.soc_min_pct, (v) => setB({ soc_min_pct: v }), 0, 100)}
                {num("Initial SOC", "initial_soc_pu × 100", "%", b.initial_soc_pct, (v) => setB({ initial_soc_pct: v }), 0, 100)}
                {num("Maximum SOC", "soc_max_pu × 100", "%", b.soc_max_pct, (v) => setB({ soc_max_pct: v }), 0, 100)}
              </div>
              <div className="flex items-center justify-between gap-4">
                <div title="cyclic_state_of_charge">
                  <p className="text-label-13 font-medium">Cyclic SOC</p>
                  <p className="text-label-12 text-gray-900">Final period SOC equals initial SOC.</p>
                </div>
                <Switch
                  label="Cyclic SOC"
                  param="cyclic_state_of_charge"
                  checked={b.cyclic_state_of_charge}
                  disabled={off}
                  onChange={(v) => setB({ cyclic_state_of_charge: v })}
                />
              </div>
            </div>
          </Card>

          <Card title="Costs" description="Investment and fixed operating costs.">
            <div className={`grid gap-3 sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
              {num("Overnight capital cost", "overnight_cost_per_mwh ÷ 1000", "$/kWh", b.overnight_cost_usd_per_kwh, (v) => setB({ overnight_cost_usd_per_kwh: v }), 0)}
              {num("Fixed O&M", "fom_cost_per_mw_year ÷ 1000", "$/kW·yr", b.fom_cost_usd_per_kw_year, (v) => setB({ fom_cost_usd_per_kw_year: v }), 0)}
              {num("Discount rate", "discount_rate × 100", "%", b.discount_rate_pct, (v) => setB({ discount_rate_pct: v }), 0, 99.9)}
              {num("Economic lifetime", "lifetime_years", "years", b.lifetime_years, (v) => setB({ lifetime_years: v }), 0.1)}
            </div>
          </Card>
        </div>
      </div>

    </>
  );
}
