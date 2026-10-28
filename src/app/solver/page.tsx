"use client";

import Link from "next/link";
import { useAppState } from "@/components/app-state";
import { Card, EmptyState, Field, Notice, NumInput, PageHeader, Segmented, SettingRow } from "@/components/ui";
import { TARGET_NAMES, targetOf, useWorkers, workerOnline, type RunRequest, type Worker } from "@/lib/cloud";
import { annualizationFactor, fmt, fmtDateTime, type Form } from "@/lib/model";

// Availability of the solver chosen in the form: worker online, and solver usable on it.
function solverAvailability(solver: string, workers: Worker[] | null) {
  if (!solver || workers === null) return null;
  const target = targetOf(solver, workers);
  const online = workers.filter((w) => w.execution_target === target && workerOnline(w));
  const ready = online.find((w) => w.solvers[solver]?.ready);
  const reason = online.map((w) => w.solvers[solver]).find((r) => r && !r.ready);
  return { target, online: online.length > 0, ready: !!ready, worker: ready ?? online[0] ?? null, reason };
}

export default function SolverPage() {
  const { form, update, queuedRun, runError } = useAppState();
  const s = form.solver;
  const set = (patch: Partial<Form["solver"]>) => update((f) => ({ ...f, solver: { ...f.solver, ...patch } }));
  const rolling = form.optimization_mode === "rolling_horizon_fixed_bess";
  const warm = form.optimization_mode === "full_horizon_no_bess_mip_start";
  const annual = annualizationFactor(form);
  const { workers, error: workersError } = useWorkers();
  const availability = solverAvailability(s.solver, workers);
  const gurobiReady = solverAvailability("gurobi", workers)?.ready ?? false;

  return (
    <>
      <PageHeader
        crumb="Solver"
        title="Run model"
        description="Set the solver, then run the simulation. Runs are queued in Supabase: HiGHS and SCIP are computed on the model computer; Gurobi on the cloud worker, or on the model computer while it has a Gurobi license. Results are saved to Supabase."
      />
      {s.solver === "gurobi" && availability && !availability.ready && (
        <Notice tone="warning">
          <p className="font-medium">Gurobi is not available right now</p>
          <p>
            {availability.online
              ? (availability.reason?.detail ?? "The online computer cannot use Gurobi.")
              : "No computer with a Gurobi license is online."}{" "}
            Gurobi runs are refused until one is online; they are never switched to another solver. Choose HiGHS or SCIP to run now.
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
                    title: gurobiReady
                      ? "Licensed Gurobi online (cloud worker or model computer)."
                      : "Needs a computer with a Gurobi license online.",
                  },
                  { value: "scip", label: "SCIP", title: "Open source, no license. Runs on the model computer. Slower than Gurobi; no warm start." },
                  {
                    value: "highs",
                    label: "HiGHS",
                    title: "Open source, no license. Runs on the model computer. Quadratic costs are linearized, so it handles every cost method; no warm start.",
                  },
                ]}
                onChange={(v) => set({ solver: v })}
              />
            </SettingRow>
            <SettingRow
              label="Runs on"
              help={
                workersError
                  ? `Worker status unavailable: ${workersError}`
                  : availability && !availability.online
                    ? availability.target === "local"
                      ? "Offline. The run waits in the queue until the model computer is on."
                      : "Offline."
                    : availability?.worker
                      ? `${availability.worker.worker_id} · last seen ${fmtDateTime(availability.worker.heartbeat_at)}`
                      : undefined
              }
            >
              <span className="text-label-13 font-medium">
                {availability ? (
                  <>
                    <span className="capitalize">{TARGET_NAMES[availability.target]}</span>
                    {" · "}
                    <span className={availability.ready ? "text-green-900" : availability.online ? "text-amber-900" : "text-gray-900"}>
                      {availability.ready ? "online" : availability.online ? "solver not ready" : "offline"}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </span>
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
              {/* The engine requires energy = power × BESS duration (model.py), so this is derived, not entered. */}
              <Field label="Fixed BESS energy" param="fixed_bess_energy_mwh" help="= fixed power × BESS duration">
                <span className="flex h-8 items-center rounded-sm bg-background-200 px-2.5 text-label-13 tabular-nums shadow-border">
                  {s.fixed_bess_power_mw !== null && form.bess.max_hours !== null ? `${fmt(s.fixed_bess_power_mw * form.bess.max_hours)} MWh` : "—"}
                </span>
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
          aside={queuedRun && <RunBadge status={queuedRun.status} label={queuedRun.message ?? "Running"} />}
        >
          <div className="flex flex-col gap-4">
            {runError && <Notice tone="error">{runError}</Notice>}
            {!queuedRun && !runError && (
              <EmptyState title="No run in this session">Press “Run model” at the top right once every input is filled in.</EmptyState>
            )}
            {queuedRun && <QueuedRun request={queuedRun} />}
          </div>
        </Card>
      </div>
    </>
  );
}

// Solver outcome, kept apart from the job status (a finished job can be infeasible).
const SOLVER_STATUS: Record<string, string> = {
  optimal: "Optimal",
  feasible: "Feasible (not proven optimal)",
  time_limit_feasible: "Time limit reached · best solution found so far",
  time_limit_no_solution: "Time limit reached · no solution found",
  infeasible: "Infeasible",
  unbounded: "Unbounded",
  no_solution: "No solution",
};

function QueuedRun({ request }: { request: RunRequest }) {
  const target = request.execution_target;
  const where = target ? TARGET_NAMES[target] : "worker";
  return (
    <div className="flex flex-col gap-3 text-label-13">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <span>
          Request <code className="text-[12px]">#{request.id}</code>
        </span>
        {request.solver && (
          <span className="text-gray-900">
            {request.solver.toUpperCase()} · {where}
          </span>
        )}
        {request.run_id && (
          <span>
            Run <code className="text-[12px]">{request.run_id}</code>
          </span>
        )}
        {request.claimed_by && <span className="text-gray-900">Computed on {request.claimed_by}</span>}
        {request.attempt > 1 && (
          <span className="text-gray-900">
            Attempt {request.attempt} of {request.max_attempts}
          </span>
        )}
        {request.status === "done" && request.run_id && (
          <Link href="/" className="font-medium text-blue-900 hover:underline">
            View results →
          </Link>
        )}
      </div>
      {request.status === "queued" && (
        <Notice>
          Queued in Supabase. The {where} picks it up within a few seconds while it is online; until then the request waits.
        </Notice>
      )}
      {request.status === "running" && request.heartbeat_at && (
        <p className="text-gray-900">Last sign of life from the worker: {fmtDateTime(request.heartbeat_at)}</p>
      )}
      {request.solver_status && (
        <p>
          <span className="text-gray-900">Solver result: </span>
          <span className="font-medium">{SOLVER_STATUS[request.solver_status] ?? request.solver_status}</span>
        </p>
      )}
      {request.status === "failed" && (
        <Notice tone="error">
          {request.message ?? "Run failed"}
          {request.error_code && <span className="ml-1 text-gray-900">({request.error_code})</span>}
        </Notice>
      )}
      {request.status === "done" && !request.run_id && request.message && <Notice tone="warning">{request.message}</Notice>}
      {request.status !== "failed" && request.run_id && request.message && <p className="text-gray-900">{request.message}</p>}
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
