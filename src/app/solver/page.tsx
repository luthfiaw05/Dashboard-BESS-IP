"use client";

import Link from "next/link";
import { ArrowRight, Boxes, Check, Clock, Cpu, Database, FileText, Save, SlidersHorizontal, X, type LucideIcon } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { solverAvailability } from "@/components/simulation-control";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { TARGET_NAMES, useWorkers, type RunRequest } from "@/lib/cloud";
import { fmt, fmtDateTime } from "@/lib/model";

export default function SolverPage() {
  const { form, queuedRun, runError } = useAppState();
  const s = form.solver;
  const { workers } = useWorkers();
  const availability = solverAvailability(s.solver, workers);

  return (
    <>
      <PageHeader
        crumb="Solver"
        title="Run model"
        description="Run the model; solver settings are under Simulation control."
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

      <div id="status" className="scroll-mt-48">
        <Card
          title="Run status"
          description="Progress of the current run. Input errors appear here."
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

const STEPS: { key: string; label: string; icon: LucideIcon; weight: number }[] = [
  { key: "queued", label: "Queued", icon: Clock, weight: 0.04 },
  { key: "prepare", label: "Preparing data", icon: Database, weight: 0.1 },
  { key: "build", label: "Building model", icon: Boxes, weight: 0.16 },
  { key: "solve", label: "Solving", icon: Cpu, weight: 0.5 },
  { key: "sensitivity", label: "Sensitivity", icon: SlidersHorizontal, weight: 0.2 },
  { key: "results", label: "Writing results", icon: FileText, weight: 0.12 },
  { key: "save", label: "Saving", icon: Save, weight: 0.08 },
];

const duration = (s: number) => {
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m ? `${m} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`;
};

// Steps of the run with an overall progress bar and, while solving, the solver's latest
// figures (written by the worker from the solver log every few seconds).
function ProgressTracker({ request }: { request: RunRequest }) {
  const p = request.progress;
  // Sensitivity is only a step when the run reaches it.
  const steps = STEPS.filter((s) => s.key !== "sensitivity" || p?.step === "sensitivity");
  const done = request.status === "done" || p?.step === "done";
  const current = request.status === "queued" ? 0 : done ? steps.length : Math.max(1, steps.findIndex((s) => s.key === p?.step));
  const ended = request.status === "failed" || request.status === "cancelled";
  const solver = p?.solver;
  const solving = request.status === "running" && (p?.step === "solve" || p?.step === "sensitivity");

  // How far the solve is: the closer of "gap reaching its target" and "time reaching its
  // limit" — both read from the solver, nothing simulated.
  const gapShare =
    solver?.gap_pct != null && p ? (solver.gap_pct <= 0 ? 1 : Math.min(1, p.mip_gap_target_pct / solver.gap_pct)) : 0;
  const timeShare = p && p.time_limit_s > 0 && solver?.time_s != null ? Math.min(1, solver.time_s / p.time_limit_s) : 0;
  const within = solving ? Math.max(gapShare, timeShare) : 0;
  const total = steps.reduce((s, x) => s + x.weight, 0);
  const reached = steps.slice(0, Math.min(current, steps.length)).reduce((s, x) => s + x.weight, 0) + (steps[current]?.weight ?? 0) * within;
  const pct = done ? 100 : Math.min(99, Math.round((100 * reached) / total));
  const tone = done ? "done" : request.status === "failed" ? "failed" : request.status === "cancelled" ? "stopped" : "active";
  const fill = { done: "bg-blue-700", failed: "bg-red-700", stopped: "bg-gray-600", active: "bg-blue-700" }[tone];
  const headline = done
    ? "Run complete"
    : request.status === "failed"
      ? "Run failed"
      : request.status === "cancelled"
        ? "Run stopped"
        : request.status === "queued"
          ? "Waiting to start"
          : (steps[current]?.label ?? "Working");

  return (
    <div className="flex flex-col gap-6 rounded-lg bg-background-200 p-5 shadow-border sm:p-6">
      {/* Overall progress */}
      <div className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-label-12 font-medium tracking-wide text-gray-900">Progress</p>
            <p key={headline} className="animate-fade truncate text-heading-20 font-semibold">
              {headline}
            </p>
          </div>
          <div className="flex shrink-0 items-baseline gap-1">
            <span className={`text-[40px] leading-none font-semibold tabular-nums ${done ? "text-blue-900" : "text-gray-1000"}`}>{pct}</span>
            <span className="text-heading-16 text-gray-900">%</span>
          </div>
        </div>
        <div
          className="relative h-3 overflow-hidden rounded-full bg-gray-alpha-200"
          role="progressbar"
          aria-label="Run progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className={`progress-fill relative h-full rounded-full ${fill} transition-[width,background-color] duration-700 ease-[cubic-bezier(0.2,0,0,1)] ${
              tone === "active" ? "progress-stripes" : ""
            }`}
            style={{ width: `${Math.max(pct, 3)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-label-13 text-gray-900">
          {p && (
            <span>
              Elapsed <span className="font-medium text-gray-1000 tabular-nums">{duration(p.elapsed_s)}</span>
            </span>
          )}
          {request.status === "running" && p?.phase && <span className="min-w-0 truncate">{p.phase}</span>}
          {solving && <span>Solve progress from the solver&apos;s gap and time limit</span>}
        </div>
      </div>

      {/* Steps */}
      <ol className="grid gap-y-4" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label="Run steps">
        {steps.map((s, i) => {
          const state = i < current ? "done" : i === current ? (ended ? "stopped" : done ? "done" : "active") : "todo";
          const Icon = s.icon;
          const lineDone = i < current;
          return (
            <li key={s.key} className="relative flex flex-col items-center gap-2 text-center" aria-current={state === "active" ? "step" : undefined}>
              {/* connector to the next step, filled once this step is done */}
              {i < steps.length - 1 && (
                <span className="absolute top-5 left-[calc(50%+24px)] h-0.5 w-[calc(100%-48px)] overflow-hidden rounded-full bg-gray-alpha-400" aria-hidden>
                  <span
                    className={`block h-full rounded-full ${tone === "failed" && i + 1 === current ? "bg-red-700" : "bg-blue-700"} transition-[width] duration-500 ease-out`}
                    style={{ width: lineDone ? "100%" : "0%" }}
                  />
                </span>
              )}
              <span className="relative grid size-10 place-items-center">
                {state === "active" && <span className="step-halo absolute inset-0 rounded-full bg-blue-700/25" aria-hidden />}
                <span
                  className={`relative grid size-10 place-items-center rounded-full transition-colors duration-300 ${
                    state === "done"
                      ? "bg-blue-700 text-background-100"
                      : state === "active"
                        ? "bg-background-100 text-blue-900 shadow-[0_0_0_2px_var(--color-blue-700)]"
                        : state === "stopped"
                          ? request.status === "failed"
                            ? "bg-red-100 text-red-900 shadow-[0_0_0_2px_var(--color-red-700)]"
                            : "bg-gray-100 text-gray-900 shadow-border"
                          : "bg-background-100 text-gray-700 shadow-border"
                  }`}
                >
                  {state === "done" ? (
                    <Check key="done" size={18} strokeWidth={2.5} className="step-pop" aria-hidden />
                  ) : state === "stopped" && request.status === "failed" ? (
                    <X size={18} strokeWidth={2.5} aria-hidden />
                  ) : (
                    <Icon size={17} strokeWidth={state === "active" ? 2.25 : 1.75} className={state === "active" && s.key === "solve" ? "animate-spin [animation-duration:3s]" : ""} aria-hidden />
                  )}
                </span>
              </span>
              <span className={`text-label-12 ${state === "todo" ? "text-gray-700" : "font-medium text-gray-1000"}`}>{s.label}</span>
            </li>
          );
        })}
      </ol>

      {solving && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SolverFigure label="Best solution so far" value={solver?.incumbent != null ? `${fmt(solver.incumbent)} USD` : "—"} />
          <SolverFigure label="Lower bound" value={solver?.bound != null ? `${fmt(solver.bound)} USD` : "—"} />
          <SolverFigure
            label="Gap"
            value={solver?.gap_pct != null ? `${solver.gap_pct.toFixed(2)} %` : "—"}
            note={`stops at ${p!.mip_gap_target_pct.toFixed(2)} %`}
            bar={solver?.gap_pct != null ? gapShare : null}
          />
          <SolverFigure
            label="Solver time"
            value={solver?.time_s != null ? duration(solver.time_s) : "—"}
            note={p!.time_limit_s > 0 ? `limit ${duration(p!.time_limit_s)}` : `no time limit${solver?.nodes != null ? ` · ${fmt(solver.nodes)} nodes` : ""}`}
            bar={p!.time_limit_s > 0 && solver?.time_s != null ? timeShare : null}
          />
          {!solver && (
            <p className="text-label-12 text-gray-900 sm:col-span-2 xl:col-span-4">
              The solver is preparing the model (presolve, first relaxation); figures appear once the search starts.
            </p>
          )}
        </div>
      )}

      {done && request.run_id && (
        <div className="step-pop flex flex-wrap items-center justify-between gap-3 rounded-md bg-blue-100 px-4 py-3 shadow-[0_0_0_1px_var(--color-blue-400)]">
          <div>
            <div>
              <p className="text-label-14 font-semibold text-blue-1000">Results are ready</p>
              <p className="text-label-12 text-blue-900">
                Run {request.run_id}
                {p ? ` · ${duration(p.elapsed_s)}` : ""}
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-blue-700 px-4 text-button-14 text-background-100 hover:bg-blue-800"
          >
            View results
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}

function SolverFigure({ label, value, note, bar }: { label: string; value: string; note?: string; bar?: number | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md bg-background-100 p-3 shadow-border">
      <span className="text-label-12 text-gray-900">{label}</span>
      <span className="truncate text-heading-16 tabular-nums">{value}</span>
      {bar != null && (
        <span className="h-1 overflow-hidden rounded-full bg-gray-alpha-200" aria-hidden>
          <span className="block h-full rounded-full bg-blue-700 transition-[width] duration-500" style={{ width: `${bar * 100}%` }} />
        </span>
      )}
      {note && <span className="text-label-12 text-gray-700">{note}</span>}
    </div>
  );
}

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
      </div>
      <ProgressTracker request={request} />
      {request.status === "queued" && (
        <Notice>
          Starting on {where}…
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
      {request.status === "running" && request.cancel_requested_at && (
        <Notice tone="warning">Stopping: the worker ends the computation within a few seconds.</Notice>
      )}
      {request.status === "cancelled" && <Notice>{request.message ?? "Stopped by the user."} The inputs are unchanged; you can run again.</Notice>}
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
        ? "bg-blue-100 text-blue-900"
        : status === "cancelled"
          ? "bg-gray-100 text-gray-900"
          : "bg-red-100 text-red-900";
  const dot =
    status === "running"
      ? "bg-blue-700 animate-pulse"
      : status === "queued"
        ? "bg-blue-400"
        : status === "done"
          ? "bg-blue-700"
          : status === "cancelled"
            ? "bg-gray-600"
            : "bg-red-700";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-label-12 font-medium ${tone}`}>
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
      {status === "running" ? label : status === "queued" ? "Queued" : status === "done" ? "Done" : status === "cancelled" ? "Stopped" : "Failed"}
    </span>
  );
}
