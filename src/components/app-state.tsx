"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, type RunState } from "@/lib/api";
import { cloud, hasLocalBackend, type RunRequest } from "@/lib/cloud";
import { EMPTY_FORM, toPayload, type Form } from "@/lib/model";
import { migrateForm, updateForm } from "@/lib/form-compatibility";

const STORAGE_KEY = "bess-dashboard-form-v1";

type Ctx = {
  form: Form;
  update: (fn: (f: Form) => Form) => void;
  replace: (saved: Partial<Form>) => void;
  reset: () => void;
  activeRun: RunState | null;
  runError: string | null;
  startRun: () => Promise<void>;
  selectedRunId: string | null;
  setSelectedRunId: (id: string | null) => void;
  // A run requested through the Supabase queue (dashboard not on the model computer).
  queuedRun: RunRequest | null;
};

const AppState = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [activeRun, setActiveRun] = useState<RunState | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [queuedRun, setQueuedRun] = useState<RunRequest | null>(null);
  const loaded = useRef(false);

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
    if (!loaded.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {}
  }, [form]);

  // Poll the running model until it finishes.
  useEffect(() => {
    if (activeRun?.status !== "running") return;
    const id = activeRun.run_id;
    const timer = setInterval(async () => {
      try {
        const next = await api.run(id);
        setActiveRun(next);
        if (next.status === "done") setSelectedRunId(id);
      } catch {}
    }, 1500);
    return () => clearInterval(timer);
  }, [activeRun?.status, activeRun?.run_id]);

  // Poll a queued request until the model computer has finished it.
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
    try {
      if (hasLocalBackend()) setActiveRun(await api.startRun(toPayload(form)));
      else setQueuedRun(await cloud.enqueue(toPayload(form)));
    } catch (e) {
      setRunError(e instanceof Error ? e.message : String(e));
    }
  }, [form]);

  const value = useMemo<Ctx>(
    () => ({
      form,
      update: (fn) => setForm((f) => updateForm(f, fn(f))),
      // Restore/import: take the saved form as it is (no edit tracking, which would
      // turn restored cost coefficients into "manual").
      replace: (saved) => setForm(migrateForm(saved)),
      reset: () => setForm(EMPTY_FORM),
      activeRun,
      runError,
      startRun,
      selectedRunId,
      setSelectedRunId,
      queuedRun,
    }),
    [form, activeRun, runError, startRun, selectedRunId, queuedRun],
  );

  return <AppState.Provider value={value}>{children}</AppState.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppState);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
