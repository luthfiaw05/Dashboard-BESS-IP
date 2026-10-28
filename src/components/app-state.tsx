"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cloud, QueueError, type RunRequest } from "@/lib/cloud";
import { EMPTY_FORM, toPayload, type Form } from "@/lib/model";
import { migrateForm, updateForm } from "@/lib/form-compatibility";
import { missingInputs } from "@/lib/progress";

const STORAGE_KEY = "bess-dashboard-form-v1";

type Ctx = {
  form: Form;
  update: (fn: (f: Form) => Form) => void;
  replace: (saved: Partial<Form>) => void;
  reset: () => void;
  runError: string | null;
  startRun: () => Promise<void>;
  // Stops the queued or running request of this session.
  stopRun: () => Promise<void>;
  selectedRunId: string | null;
  setSelectedRunId: (id: string | null) => void;
  // The run request of this session (Supabase queue); the database picks the worker.
  queuedRun: RunRequest | null;
};

const AppState = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [runError, setRunError] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [queuedRun, setQueuedRun] = useState<RunRequest | null>(null);
  const loaded = useRef(false);
  // Kept after a failed submit, so pressing Run again after a network error cannot queue a duplicate.
  const submitKey = useRef<string | null>(null);

  // Restore the viewer's own entries (never sample data) once hydration is done,
  // so the prerendered empty form and the first client render match.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        setForm(migrateForm(saved ? JSON.parse(saved) : null));
      } catch {}
      loaded.current = true;
    });
  }, []);

  useEffect(() => {
    submitKey.current = null; // a changed form is a new run
    if (!loaded.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {}
  }, [form]);

  // Poll a queued request until its worker has finished it.
  const queuedId = queuedRun?.id;
  const queuedOpen = queuedRun?.status === "queued" || queuedRun?.status === "running";
  useEffect(() => {
    if (queuedId === undefined || !queuedOpen) return;
    const id = queuedId;
    const timer = setInterval(async () => {
      try {
        const next = await cloud.request(id);
        if (!next) return;
        setQueuedRun(next);
        if (next.status === "done" && next.run_id) setSelectedRunId(next.run_id);
      } catch {}
    }, 4000);
    return () => clearInterval(timer);
  }, [queuedId, queuedOpen]);

  const startRun = useCallback(async () => {
    setRunError(null);
    // Same checks as the sidebar steps: never queue a run the worker would reject.
    const missing = missingInputs(form);
    if (missing.length) {
      setRunError(`Complete these inputs first: ${missing.join(", ")}.`);
      return;
    }
    submitKey.current ??= crypto.randomUUID();
    try {
      setQueuedRun(await cloud.enqueue(toPayload(form), submitKey.current));
      submitKey.current = null;
    } catch (e) {
      // A refusal (e.g. Gurobi not ready) is final; a network error keeps the key for the retry.
      if (e instanceof QueueError) submitKey.current = null;
      setRunError(e instanceof Error ? e.message : String(e));
    }
  }, [form]);

  const stopRun = useCallback(async () => {
    if (!queuedRun) return;
    setRunError(null);
    try {
      setQueuedRun(await cloud.cancel(queuedRun.id));
    } catch (e) {
      setRunError(e instanceof Error ? e.message : String(e));
    }
  }, [queuedRun]);

  const value = useMemo<Ctx>(
    () => ({
      form,
      update: (fn) => setForm((f) => updateForm(f, fn(f))),
      // Restore/import: take the saved form as it is (no edit tracking, which would
      // turn restored cost coefficients into "manual").
      replace: (saved) => setForm(migrateForm(saved)),
      reset: () => setForm(EMPTY_FORM),
      runError,
      startRun,
      stopRun,
      selectedRunId,
      setSelectedRunId,
      queuedRun,
    }),
    [form, runError, startRun, stopRun, selectedRunId, queuedRun],
  );

  return <AppState.Provider value={value}>{children}</AppState.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppState);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
