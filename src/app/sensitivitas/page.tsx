"use client";

import { useAppState } from "@/components/app-state";
import { BessRules } from "@/components/bess-rules";
import { Card, Field, Notice, NumInput, PageHeader, Switch, TextInput } from "@/components/ui";
import { fmtOrDash, sensitivityRows } from "@/lib/model";

const RESERVED = ["base", "parameter", "generator", "unit"];

// Display names for model parameters
const DISPLAY: Record<string, string> = {
  "Combined PLTU + BESS technical minimum load (TML)": "Joint thermal + BESS technical minimum load (TML)",
  "Generator minimum load (Pmin)": "Unit Pmin",
  "Combined PLTU + BESS ramp (MW/min; up = down)": "Joint thermal + BESS ramp",
  "Generator minimum capacity factor (%)": "Unit min capacity factor",
  "Generator target CF (%)": "Unit exact capacity factor (target CF)",
  "Generator EAF (%)": "Unit EAF (max capacity factor)",
  "BESS maximum power (MW)": "BESS maximum power",
  "BESS overnight cost ($/kWh)": "BESS overnight cost",
  "Other Generators price ($/MWh)": "Other Generators price",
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
        crumb="Sensitivity & Scenario"
        title="Sensitivity & Scenario"
        description="Optional extra runs that change selected inputs of the base case."
      />

      <Card title="Base case" description="Settings that apply to the base case and every scenario.">
        <div className="w-64">
          <Field
            label="Unserved-load penalty"
            param="load_shedding_penalty_per_mwh"
            unit="$/MWh"
            help="Cost of each MWh of load that is not served."
          >
            <NumInput
              ariaLabel="Unserved-load penalty"
              value={form.solver.load_shedding_penalty_per_mwh}
              min={0}
              onChange={(v) => update((f) => ({ ...f, solver: { ...f.solver, load_shedding_penalty_per_mwh: v } }))}
            />
          </Field>
        </div>
      </Card>

      <BessRules />

      <Card
        title="Scenarios"
        description="The base case runs first, then each scenario."
        aside={
          <Switch
            text="Run sensitivity analysis"
            label="Run sensitivity analysis"
            param="sensitivity_enabled"
            checked={s.enabled}
            onChange={(v) => update((f) => ({ ...f, sensitivity: { ...f.sensitivity, enabled: v } }))}
          />
        }
      >
        <div className={`flex flex-col gap-5 ${s.enabled ? "" : "opacity-55"}`}>
          <div className="w-56">
            <Field label="Number of scenarios" param="sensitivity_scenario_count" unit="1–12">
              <NumInput
                ariaLabel="Number of scenarios (1–12)"
                value={names.length || null}
                min={1}
                max={12}
                step={1}
                disabled={!s.enabled}
                onChange={setCount}
              />
            </Field>
          </div>
          {names.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {names.map((name, i) => (
                <Field key={i} label={`Scenario ${i + 1} name`} help="Max. 40 characters">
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
            <Notice tone="warning">Scenario names must be filled, unique, and cannot be Base, Parameter, Generator, or Unit.</Notice>
          )}
        </div>
      </Card>

      <Card
        title="Scenario matrix"
        description="Fill only the values to change; empty cells keep the base value."
        bodyClassName="p-0"
      >
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-copy-13 text-gray-900">
            No parameters yet. Configure generators, paired thermal plant, or BESS first.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-label-13">
              <thead className="bg-background-200 text-gray-900">
                <tr>
                  {["Parameter", "Generator unit", "Base value", "Unit"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-medium">
                      {h}
                    </th>
                  ))}
                  {names.map((n, i) => (
                    <th key={i} className="px-3 py-2 text-left font-medium text-gray-1000">
                      {n || `Scenario ${i + 1}`}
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
                          onChange={(v) =>
                            update((f) => ({
                              ...f,
                              sensitivity: {
                                ...f.sensitivity,
                                values: {
                                  ...f.sensitivity.values,
                                  [r.key]: { ...(f.sensitivity.values[r.key] ?? {}), [String(i)]: v },
                                },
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
