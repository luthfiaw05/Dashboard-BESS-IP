"use client";

import { useAppState } from "@/components/app-state";
import { Card, Field, NeedsInput, Notice, NumInput, PageHeader, Select, Switch, TextInput, ToggleRow } from "@/components/ui";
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
        description="Optional. PV output = installed capacity × availability factor (0–1) from column in load file."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Dispatch rules"
          description="PV serves load alongside conventional generators and BESS."
          aside={
            <Switch
              text="Include in run"
              label="Include Solar PV in run"
              param="solar_pv.enabled"
              checked={s.enabled}
              onChange={(v) => set({ enabled: v })}
            />
          }
          bodyClassName="py-1"
        >
          <ToggleRow
            label="Allow PV curtailment"
            param="solar_pv.allow_curtailment"
            help="If off, all available PV output must be dispatched (must-take)."
            checked={s.allow_curtailment}
            disabled={off}
            onChange={(v) => set({ allow_curtailment: v })}
          />
        </Card>

        <Card title="PV unit" description="Installed capacity and energy cost.">
          <div className={`grid gap-4 sm:grid-cols-2 ${off ? "opacity-55" : ""}`}>
            <div className="sm:col-span-2">
              <Field label="PV unit name" param="solar_pv.id">
                <TextInput value={s.id} disabled={off} onChange={(v) => set({ id: v })} />
              </Field>
            </div>
            <Field label="Installed capacity" param="solar_pv.p_nom_mw" unit="MW">
              <NumInput value={s.p_nom_mw} min={0} disabled={off} onChange={(v) => set({ p_nom_mw: v })} />
            </Field>
            <Field label="Marginal cost" param="solar_pv.marginal_cost_usd_per_mwh" unit="$/MWh">
              <NumInput value={s.marginal_cost_usd_per_mwh} min={0} disabled={off} onChange={(v) => set({ marginal_cost_usd_per_mwh: v })} />
            </Field>
          </div>
        </Card>

        <Card
          title="Availability profile"
          description="Column with values 0–1 in the load file: 0 = zero output, 1 = full nameplate capacity."
          className="lg:col-span-2"
        >
          <div className="flex flex-col gap-4">
            {!file.info && (
              <Notice>
                <NeedsInput text="Columns will appear once a load file is selected." href="/data" cta="Select load file" />
              </Notice>
            )}
            <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${off ? "opacity-55" : ""}`}>
              <Field label="Availability column (p.u.)" param="solar_pv.availability_column">
                <Select
                  value={s.availability_column}
                  options={columns}
                  disabled={off || !columns.length}
                  placeholder={columns.length ? "Select…" : "Select file first"}
                  onChange={(v) => set({ availability_column: v })}
                />
              </Field>
              {statistical && (
                <Field label="PV percentile" param="solar_pv.profile_percentile" unit="P%">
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
