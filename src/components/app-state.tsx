"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, api, type RunState } from "@/lib/api";
import { cloud, saveRunToCloud } from "@/lib/cloud";
import { EMPTY_FORM, toPayload, type Form } from "@/lib/model";

const STORAGE_KEY = "bess-dashboard-form-v1";

type Ctx = {
  form: Form;
  update: (fn: (f: Form) => Form) => void;
  reset: () => void;
  activeRun: RunState | null;
  runError: string | null;
  startRun: () => Promise<void>;
  selectedRunId: string | null;
  setSelectedRunId: (id: string | null) => void;
  cloudSave: CloudSave | null;
};

export type CloudSave = { runId: string; status: "saving" | "saved" | "failed"; error?: string };

const AppState = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [activeRun, setActiveRun] = useState<RunState | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [cloudSave, setCloudSave] = useState<CloudSave | null>(null);
  const loaded = useRef(false);

  // Restore the viewer's own entries (never sample data) once hydration is done,
  // so the prerendered empty form and the first client render match.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) setForm({ ...EMPTY_FORM, ...JSON.parse(saved) });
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
        if (next.status === "done") {
          setSelectedRunId(id);
          if (cloud.configured) {
            setCloudSave({ runId: id, status: "saving" });
            saveRunToCloud(id)
              .then(() => setCloudSave({ runId: id, status: "saved" }))
              .catch((e) => setCloudSave({ runId: id, status: "failed", error: e instanceof Error ? e.message : String(e) }));
          }
        }
      } catch {}
    }, 1500);
    return () => clearInterval(timer);
  }, [activeRun?.status, activeRun?.run_id]);

  const startRun = useCallback(async () => {
    setRunError(null);
    try {
      setActiveRun(await api.startRun(toPayload(form)));
    } catch (e) {
      setRunError(e instanceof ApiError ? e.message : String(e));
    }
  }, [form]);

  const value = useMemo<Ctx>(
    () => ({
      form,
      update: (fn) => setForm((f) => fn(f)),
      reset: () => setForm(EMPTY_FORM),
      activeRun,
      runError,
      startRun,
      selectedRunId,
      setSelectedRunId,
      cloudSave,
    }),
    [form, activeRun, runError, startRun, selectedRunId, cloudSave],
  );

  return <AppState.Provider value={value}>{children}</AppState.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppState);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
