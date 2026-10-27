"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppState } from "@/components/app-state";
import { Card, EmptyState, Field, Notice, NumInput, PageHeader, Segmented, SettingRow } from "@/components/ui";
import { api } from "@/lib/api";
import { hasLocalBackend, type RunRequest } from "@/lib/cloud";
import { annualizationFactor, fmt, type Form } from "@/lib/model";

export default function SolverPage() {
  const { form, update, activeRun, queuedRun, runError } = useAppState();
  const s = form.solver;
  const set = (patch: Partial<Form["solver"]>) => update((f) => ({ ...f, solver: { ...f.solver, ...patch } }));
  const rolling = form.optimization_mode === "rolling_horizon_fixed_bess";
  const warm = form.optimization_mode === "full_horizon_no_bess_mip_start";
  const annual = annualizationFactor(form);
  const running = activeRun?.status === "running";
  const [gurobi, setGurobi] = useState<{ available: boolean; detail: string } | null>(null);
  const [local, setLocal] = useState(true);

  useEffect(() => {
    queueMicrotask(() => setLocal(hasLocalBackend()));
    api
      .health()
      .then((h) => setGurobi(h.gurobi))
      .catch(() => {});
  }, []);

  return (
    <>
      <PageHeader
        crumb="Solver"
        title="Run model"
        description={
          local
            ? "Set the solver, then run the simulation. The model is computed on this computer and the results are saved to Supabase."
            : "Set the solver, then run the simulation. The run is queued in Supabase and computed by the model computer when it is online."
        }
      />
      {gurobi && !gurobi.available && s.solver === "gurobi" && (
        <Notice tone="warning">
          <p className="font-medium">No full Gurobi license installed</p>
          <p>
            The pip version of Gurobi is limited to 2,000 variables, so BESS sizing runs will fail. Activate the free academic license
            (gurobi.com → Academic, from the UI network) with <code>grbgetkey</code>, or choose HiGHS or SCIP (open source, no license).
          </p>
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Solver" description="Optimization program and unserved-load penalty.">
          <div className="flex flex-col">
            <SettingRow label="Solver" param="solver">
              <Segmented
                ariaLabel="Solver"
                value={s.solver}
                options={[
                  {
                    value: "gurobi",
                    label: "Gurobi",
                    title: gurobi
                      ? gurobi.available
                        ? "Gurobi license detected."
                        : "Limited Gurobi license (max. 2,000 variables)."
                      : "Commercial solver; fastest. Needs a full license for large runs.",
                  },
                  { value: "scip", label: "SCIP", title: "Open source, no license. Slower than Gurobi; no warm start." },
                  { value: "highs", label: "HiGHS", title: "Open source, no license. Quadratic costs are linearized, so it handles every cost method; no warm start." },
                ]}
                onChange={(v) => set({ solver: v })}
              />
            </SettingRow>
            <SettingRow label="Unserved-load penalty" param="load_shedding_penalty_per_mwh">
              <div className="w-44">
                <Field unit="$/MWh">
                  <NumInput
                    ariaLabel="Unserved-load penalty"
                    value={s.load_shedding_penalty_per_mwh}
                    min={0}
                    onChange={(v) => set({ load_shedding_penalty_per_mwh: v })}
                  />
                </Field>
              </div>
            </SettingRow>
            <SettingRow
              label="Annualization factor"
              param="annualization_factor"
              help={
                typeof form.annualization_factor === "number" && form.annualization_factor > 0
                  ? "Manual value (set on Load data & period)."
                  : "Automatic: 365 × 24 ÷ duration. Override it on Load data & period."
              }
            >
              <span className="text-heading-16 tabular-nums">{annual === null ? "—" : `${fmt(annual)}×`}</span>
            </SettingRow>
          </div>
        </Card>

        <Card title="Solver limits" description="When the solver stops looking for a better solution.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Time limit" param="time_limit_seconds" unit="s" help="0 = no limit">
              <NumInput value={s.time_limit_seconds} min={0} max={7200} step={1} onChange={(v) => set({ time_limit_seconds: v })} />
            </Field>
            <Field label="Relative MIP gap" param="mip_gap" unit="fraction" help="0.0005 = 0.05%">
              <NumInput value={s.mip_gap} min={0} max={1} onChange={(v) => set({ mip_gap: v })} />
            </Field>
            {warm && (
              <Field label="Time limit of the initial no-BESS solve" param="no_bess_warm_start_time_limit_seconds" unit="s" help="0 = no limit">
                <NumInput
                  value={s.no_bess_seed_time_limit_seconds}
                  min={0}
                  max={7200}
                  step={1}
                  onChange={(v) => set({ no_bess_seed_time_limit_seconds: v })}
                />
              </Field>
            )}
          </div>
        </Card>

        {rolling && (
          <Card
            title="Rolling horizon"
            description="This mode does not optimize the BESS size. BESS investment cost is not part of the objective."
            className="lg:col-span-2"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Fixed BESS power" param="fixed_bess_power_mw" unit="MW">
                <NumInput
                  value={s.fixed_bess_power_mw}
                  min={0}
                  max={form.bess.p_nom_max_mw ?? undefined}
                  disabled={!form.bess.enabled}
                  onChange={(v) => set({ fixed_bess_power_mw: v })}
                />
              </Field>
              <Field label="Fixed BESS energy" param="fixed_bess_energy_mwh" unit="MWh" help="Empty = power × BESS duration">
                <NumInput
                  value={s.fixed_bess_energy_mwh ?? null}
                  min={0}
                  disabled={!form.bess.enabled}
                  placeholder={
                    s.fixed_bess_power_mw !== null && form.bess.max_hours !== null ? fmt(s.fixed_bess_power_mw * form.bess.max_hours) : "—"
                  }
                  onChange={(v) => set({ fixed_bess_energy_mwh: v })}
                />
              </Field>
              <Field label="Number of windows" param="rolling_horizon_windows" unit="2–100">
                <NumInput value={s.rolling_horizon_windows} min={2} max={100} step={1} onChange={(v) => set({ rolling_horizon_windows: v })} />
              </Field>
              <Field label="Look-ahead overlap" param="rolling_horizon_overlap_hours" unit="h">
                <NumInput value={s.rolling_horizon_overlap_hours} min={0} max={720} onChange={(v) => set({ rolling_horizon_overlap_hours: v })} />
              </Field>
            </div>
          </Card>
        )}
      </div>

      <div id="status" className="scroll-mt-48">
        <Card
          title="Run status"
          description="The model checks every input when the run starts; errors are shown here."
          aside={
            activeRun ? (
              <RunBadge status={activeRun.status} label={activeRun.phase} />
            ) : (
              queuedRun && <RunBadge status={queuedRun.status} label={queuedRun.message ?? "Waiting for the model computer"} />
            )
          }
        >
          <div className="flex flex-col gap-4">
            {runError && <Notice tone="error">{runError}</Notice>}
            {!activeRun && !queuedRun && !runError && (
              <EmptyState title="No run in this session">Press “Run model” at the top right once every input is filled in.</EmptyState>
            )}
            {!activeRun && queuedRun && <QueuedRun request={queuedRun} />}
            {activeRun && (
              <>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-label-13">
                  <span>
                    Run <code className="text-[12px]">{activeRun.run_id}</code>
                  </span>
                  {activeRun.elapsed_seconds !== null && <span className="tabular-nums text-gray-900">{fmt(activeRun.elapsed_seconds)} s</span>}
                  {activeRun.status === "done" && (
                    <Link href="/" className="font-medium text-blue-900 hover:underline">
                      View results →
                    </Link>
                  )}
                  {activeRun.cloud_status && (
                    <span className={activeRun.cloud_status === "saved" ? "text-green-900" : "text-red-900"}>
                      {activeRun.cloud_status === "saved"
                        ? "Saved to Supabase"
                        : activeRun.cloud_status === "skipped"
                          ? "Not saved to Supabase"
                          : "Saving to Supabase failed"}
                    </span>
                  )}
                </div>
                {activeRun.cloud_error && (
                  <Notice tone="warning">
                    {activeRun.cloud_error} The results stay in the local work folder (outside OneDrive); save them again from Run history.
                  </Notice>
                )}
                {activeRun.error && <Notice tone="error">{activeRun.error}</Notice>}
                {activeRun.messages.length > 0 && (
                  <ol className="flex flex-col gap-1 text-label-13 text-gray-900">
                    {activeRun.messages.map((m, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="w-5 shrink-0 text-right tabular-nums text-gray-700">{i + 1}</span>
                        {m}
                      </li>
                    ))}
                  </ol>
                )}
                <details open={running}>
                  <summary className="cursor-pointer text-label-13 font-medium">Solver log</summary>
                  <pre className="mt-2 max-h-96 overflow-auto rounded-md bg-background-200 p-3 text-[12px] leading-5 shadow-border">
                    {activeRun.solver_log || "The solver log appears once PyPSA/Linopy has written the model."}
                  </pre>
                </details>
              </>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}

function QueuedRun({ request }: { request: RunRequest }) {
  return (
    <div className="flex flex-col gap-3 text-label-13">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <span>
          Request <code className="text-[12px]">#{request.id}</code>
        </span>
        {request.run_id && (
          <span>
            Run <code className="text-[12px]">{request.run_id}</code>
          </span>
        )}
        {request.claimed_by && <span className="text-gray-900">Computed on {request.claimed_by}</span>}
        {request.status === "done" && (
          <Link href="/" className="font-medium text-blue-900 hover:underline">
            View results →
          </Link>
        )}
      </div>
      {request.status === "queued" && (
        <Notice>
          Queued in Supabase. The model computer picks it up within a few seconds while its backend is running; the request waits
          until then.
        </Notice>
      )}
      {request.status === "failed" && <Notice tone="error">{request.message ?? "Run failed"}</Notice>}
      {request.status !== "failed" && request.message && <p className="text-gray-900">{request.message}</p>}
    </div>
  );
}

function RunBadge({ status, label }: { status: string; label: string }) {
  const tone =
    status === "running" || status === "queued"
      ? "bg-blue-100 text-blue-900"
      : status === "done"
        ? "bg-green-100 text-green-900"
        : "bg-red-100 text-red-900";
  const dot =
    status === "running" ? "bg-blue-700 animate-pulse" : status === "queued" ? "bg-blue-400" : status === "done" ? "bg-green-700" : "bg-red-700";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-label-12 font-medium ${tone}`}>
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
      {status === "running" ? label : status === "queued" ? "Queued" : status === "done" ? "Done" : "Failed"}
    </span>
  );
}
