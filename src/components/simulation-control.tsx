"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { Field, Notice, NumInput, Segmented } from "@/components/ui";
import { targetOf, useWorkers, workerOnline, type Worker } from "@/lib/cloud";
import { fmt, type Form } from "@/lib/model";

// Solver choice and stopping limits, kept out of the way: users rarely change them, so they
// live in a small panel behind one button next to "Run model" instead of two cards.

const NAMES: Record<string, string> = { gurobi: "Gurobi", scip: "SCIP", highs: "HiGHS" };

// Availability of a solver: worker online, and solver usable on it.
export function solverAvailability(solver: string, workers: Worker[] | null) {
  if (!solver || workers === null) return null;
  const target = targetOf(solver, workers);
  const online = workers.filter((w) => w.execution_target === target && workerOnline(w));
  const ready = online.find((w) => w.solvers[solver]?.ready);
  const reason = online.map((w) => w.solvers[solver]).find((r) => r && !r.ready);
  return { target, online: online.length > 0, ready: !!ready, worker: ready ?? online[0] ?? null, reason };
}

export function SimulationControl() {
  const { form, update } = useAppState();
  const s = form.solver;
  const set = (patch: Partial<Form["solver"]>) => update((f) => ({ ...f, solver: { ...f.solver, ...patch } }));
  const { workers, error: workersError } = useWorkers();
  const availability = solverAvailability(s.solver, workers);
  const gurobiReady = solverAvailability("gurobi", workers)?.ready ?? false;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const gap = s.mip_gap === null ? null : Number((s.mip_gap * 100).toPrecision(12));
  const time = s.time_limit_seconds;
  const summary = [
    NAMES[s.solver] ?? "No solver",
    typeof time === "number" && time > 0 ? `${fmt(time)} s` : "no time limit",
    // An empty gap is a missing input (Run model lists it), not a default.
    gap === null ? "gap not set" : `gap ${fmt(gap)} %`,
  ].join(" · ");
  const problem = Boolean(workersError || (availability && !availability.ready));

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`Simulation control: ${summary}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-sm bg-background-100 px-3 text-label-13 text-gray-1000 shadow-border transition-colors duration-150 hover:bg-gray-100"
      >
        <SlidersHorizontal size={15} aria-hidden className="shrink-0" />
        <span className="hidden sm:inline">{summary}</span>
        {problem && <span aria-label="Solver problem" className="size-2 rounded-full bg-amber-700" />}
      </button>
      {open && (
        <div role="dialog" aria-label="Simulation control" className="animate-pop absolute right-0 top-11 z-30 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-4 rounded-md bg-background-100 p-4 shadow-menu">
          <div>
            <p className="text-heading-14">Simulation control</p>
            <p className="text-label-12 text-gray-900">Solver and when it stops looking for a better solution.</p>
          </div>
          <Field label="Solver" param="solver">
            <Segmented
              full
              ariaLabel="Solver"
              value={s.solver}
              options={[
                { value: "gurobi", label: "Gurobi", title: gurobiReady ? "Licensed Gurobi on this computer." : "Needs a Gurobi license on this computer." },
                { value: "scip", label: "SCIP", title: "Open source, no license. Slower than Gurobi." },
                { value: "highs", label: "HiGHS", title: "Open source, no license. Quadratic costs are linearized, so it handles every cost method." },
              ]}
              onChange={(v) => set({ solver: v })}
            />
          </Field>
          {problem && (
            <Notice tone="warning">
              {workersError ? `Solver status unavailable: ${workersError}` : `${NAMES[s.solver] ?? "This solver"} is not ready on this computer.`}
            </Notice>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Time limit" param="time_limit_seconds" unit="s" help="0 = no limit">
              <NumInput value={s.time_limit_seconds} min={0} max={7200} step={1} onChange={(v) => set({ time_limit_seconds: v })} />
            </Field>
            {/* Entered in %, stored as the solver's fraction (0.05 % → 0.0005). */}
            <Field label="Relative MIP gap" param="mip_gap" unit="%" help="Default 0.05 %">
              <NumInput
                value={gap}
                min={0}
                max={100}
                step={0.01}
                placeholder="0.05"
                onChange={(v) => set({ mip_gap: v === null ? null : Number((v / 100).toPrecision(12)) })}
              />
            </Field>
          </div>
        </div>
      )}
    </div>
  );
}
