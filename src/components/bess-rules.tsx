"use client";

import { useAppState } from "@/components/app-state";
import { Card, Field, Notice, NumInput, Segmented, Select, SettingRow, ToggleRow } from "@/components/ui";
import {
  activeGeneratorIds,
  EMPTY_CAPACITY_FACTOR,
  fmt,
  isOtherGenerators,
  operationMode,
  pairTmlMw,
  type BessOperationMode,
  type FixedCfRow,
  type Form,
} from "@/lib/model";

// BESS operation with the paired thermal plant, and exact capacity factors.
// Shown on Sensitivity & Scenario; the values live in form.pair and form.capacity_factor.
export function BessRules() {
  const { form, update } = useAppState();
  const b = form.bess;
  const p = form.pair;
  const setP = (patch: Partial<Form["pair"]>) => update((f) => ({ ...f, pair: { ...f.pair, ...patch } }));
  const off = !b.enabled;

  const mode = operationMode(form);
  const standalone = mode === "standalone";
  const activeIds = activeGeneratorIds(form);
  const pairOptions = activeIds.filter((id) => !isOtherGenerators(id));
  const plant = form.generators.find((g) => g.id.trim() === p.generator_id);
  const tmlMw = pairTmlMw(form);

  const cf = form.capacity_factor ?? EMPTY_CAPACITY_FACTOR;
  const targetOn = b.enabled && cf.target_enabled;
  const setCf = (patch: Partial<typeof cf>) =>
    update((f) => ({ ...f, capacity_factor: { ...EMPTY_CAPACITY_FACTOR, ...f.capacity_factor, ...patch } }));
  const setFixed = (id: string, patch: Partial<FixedCfRow>) =>
    update((f) => {
      const current = f.capacity_factor ?? EMPTY_CAPACITY_FACTOR;
      const exists = current.fixed.some((r) => r.generator_id === id);
      const fixed = exists
        ? current.fixed.map((r) => (r.generator_id === id ? { ...r, ...patch } : r))
        : [...current.fixed, { generator_id: id, enabled: false, cf_pct: 50, ...patch }];
      return { ...f, capacity_factor: { ...current, fixed } };
    });

  return (
    <>
      <Card
        title="BESS operation & paired thermal plant"
        description="Dedicated: charges from one thermal plant only. Standalone: charges from any generator. Applies to the base case and every scenario, also when sensitivity analysis is off."
        bodyClassName="p-0"
      >
        <div className="border-b border-gray-alpha-400 px-5 py-4">
          <SettingRow label="Operation mode" param="bess_operation_mode">
            <Segmented
              ariaLabel="BESS operation mode"
              value={mode}
              options={[
                { value: "dedicated", label: "Dedicated" },
                { value: "standalone", label: "Standalone" },
              ]}
              onChange={(v: BessOperationMode) => setP({ operation_mode: v })}
            />
          </SettingRow>
          <SettingRow
            label="Paired thermal plant"
            param="bess_paired_generator_id = paired_ramp_generator_id = paired_tml_generator_id"
            help={
              standalone
                ? "Not used in Standalone mode."
                : pairOptions.length
                  ? plant?.p_max_mw != null
                    ? `Charging source; plant + BESS net output ≤ ${fmt(plant.p_max_mw)} MW.`
                    : undefined
                  : "Enable at least one thermal generator on the Generators page."
            }
          >
            <div className="w-56">
              <Select
                ariaLabel="Paired thermal plant"
                value={p.generator_id}
                options={pairOptions.map((id) => ({ value: id, label: id }))}
                disabled={!pairOptions.length || standalone}
                onChange={(v) => setP({ generator_id: v })}
              />
            </div>
          </SettingRow>
        </div>
        {off && (p.tml_enabled || p.ramp_enabled) && (
          <div className="border-b border-gray-alpha-400 px-5 py-3">
            <Notice tone="warning">
              Delivered Pmin and Hybrid ramp rate combine the thermal plant with the BESS, and the model rejects them while BESS is excluded from the
              run. Switch on “Include in run” on BESS Data, or switch these rules off.
            </Notice>
          </div>
        )}
        <ToggleRow
          label="Delivered Pmin"
          heading={<>Delivered P<sub>min</sub></>}
          description="Override combined PLTU + BESS TML"
          param="paired_tml_constraint_enabled"
          checked={p.tml_enabled && !standalone}
          disabled={standalone}
          onChange={(v) => setP({ tml_enabled: v })}
          help={
            standalone
              ? "Dedicated mode only."
              : plant?.p_max_mw != null && tmlMw !== null
                ? `Thermal output + discharge − charge ≥ ${fmt(tmlMw)} MW while ${plant.id} is ON (${fmt((100 * tmlMw) / plant.p_max_mw)} % of Pmax ${fmt(plant.p_max_mw)} MW).`
                : "Thermal output + BESS discharge − BESS charge ≥ TML while plant is ON."
          }
        >
          <Field param="paired_tml_minimum_mw" unit="MW">
            <NumInput
              ariaLabel="Delivered Pmin"
              value={tmlMw}
              min={0}
              max={plant?.p_max_mw ?? undefined}
              disabled={!p.tml_enabled || standalone}
              onChange={(v) => setP({ tml_minimum_mw: v, tml_minimum_pct: v !== null && plant?.p_max_mw ? (100 * v) / plant.p_max_mw : null })}
            />
          </Field>
        </ToggleRow>
        <ToggleRow
          label="Hybrid ramp rate"
          description="Enforce combined PLTU + BESS ramp rate"
          param="paired_ramp_constraint_enabled"
          checked={p.ramp_enabled && !standalone}
          disabled={standalone}
          onChange={(v) => setP({ ramp_enabled: v })}
          help={
            standalone
              ? "Dedicated mode only."
              : plant && p.ramp_mw_per_min !== null && plant.ramp_up_mw_per_min !== null && plant.ramp_down_mw_per_min !== null
              ? `${plant.id} ramps ${fmt(plant.ramp_up_mw_per_min)}/${fmt(plant.ramp_down_mw_per_min)} MW/min; BESS supplies remaining ${fmt(Math.max(0, p.ramp_mw_per_min - plant.ramp_up_mw_per_min))} up and ${fmt(Math.max(0, p.ramp_mw_per_min - plant.ramp_down_mw_per_min))} down.`
              : "Up = down. Applies to thermal output + discharge − charge; individual thermal ramping limits still apply."
          }
        >
          <Field param="paired_ramp_up_mw_per_min = paired_ramp_down_mw_per_min" unit="MW/min">
            <NumInput ariaLabel="Hybrid ramp rate" value={p.ramp_mw_per_min} min={0} disabled={!p.ramp_enabled || standalone} onChange={(v) => setP({ ramp_mw_per_min: v })} />
          </Field>
        </ToggleRow>
      </Card>

      <Card
        title="Exact capacity factors"
        description="Fix a unit's energy output over the run. Applies to the base case and every scenario, also when sensitivity analysis is off."
        bodyClassName="p-0"
      >
        {activeIds.map((id) => {
          const row = cf.fixed.find((r) => r.generator_id === id);
          return (
            <ToggleRow
              key={id}
              label={`Fix CF · ${id}`}
              param={`fixed_cf_targets[${id}]`}
              checked={!!row?.enabled}
              onChange={(v) => setFixed(id, { enabled: v })}
              help={targetOn && cf.target_generator_id === id && row?.enabled ? "Replaced by the target CF below while BESS is included." : undefined}
            >
              <Field unit="%">
                <NumInput
                  ariaLabel={`Fixed CF ${id}`}
                  value={row?.cf_pct ?? null}
                  min={0}
                  max={100}
                  disabled={!row?.enabled}
                  onChange={(v) => setFixed(id, { cf_pct: v })}
                />
              </Field>
            </ToggleRow>
          );
        })}
        <ToggleRow
          label="Target CF with BESS"
          param="target_cf_enabled"
          checked={targetOn}
          disabled={off}
          onChange={(v) => setCf({ target_enabled: v })}
          help={
            off
              ? "Needs BESS included in the run."
              : "Exact CF for one unit (including energy used to charge the BESS); replaces that unit's fixed CF above."
          }
        >
          <div className="flex gap-2">
            <Select
              ariaLabel="Target CF unit"
              value={cf.target_generator_id}
              options={activeIds.map((id) => ({ value: id, label: id }))}
              disabled={!targetOn}
              onChange={(v) => setCf({ target_generator_id: v })}
            />
          </div>
        </ToggleRow>
        {targetOn && (
          <div className="border-t border-gray-alpha-400 px-5 py-3.5">
            <Field label="Target capacity factor" param="target_cf_pct" unit="%">
              <NumInput ariaLabel="Target CF" value={cf.target_pct} min={0} max={100} onChange={(v) => setCf({ target_pct: v })} />
            </Field>
          </div>
        )}
      </Card>
    </>
  );
}
