"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Download, Eraser, History, Settings, SlidersHorizontal, TriangleAlert, Upload } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ApiError, api } from "@/lib/api";
import { loadRunForm, useRunList } from "@/lib/cloud";
import { migrateForm } from "@/lib/form-compatibility";
import type { Form } from "@/lib/model";
import { missingInputs } from "@/lib/progress";
import { applySettings, clearSettings, useTemplates } from "@/lib/templates";

const SETTINGS_FILE = "simulation_settings.json";

// Settings menu in every page header: project defaults, clear, export/import the
// form as simulation_settings.json, and restore the inputs of a past run.
export function DefaultsMenu({ labelClassName = "" }: { labelClassName?: string }) {
  const { form, update, replace, reset } = useAppState();
  const { data: templates, error } = useTemplates();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; bottom?: number; top?: number } | null>(null);
  const [view, setView] = useState<"menu" | "restore">("menu");
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const cancelClear = useCallback(() => setConfirmClear(false), []);
  const root = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const loaded = form.sources.settings;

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

  const finish = (text: string) => {
    setNotice({ tone: "ok", text });
    setView("menu");
  };

  // Load saved inputs (import or restore), then say honestly whether they are complete.
  // Partial snapshots are kept as they are: nothing is filled in with made-up defaults.
  const loadSaved = (saved: Partial<Form>, source: string, extra = "") => {
    replace(saved);
    const missing = missingInputs(migrateForm(saved));
    setView("menu");
    if (!missing.length) {
      setNotice({ tone: "ok", text: `Loaded from ${source}.${extra ? ` ${extra}` : ""}` });
      return;
    }
    const shown = missing.slice(0, 3).join("; ");
    setNotice({
      tone: "warn",
      text: `Partly loaded from ${source}: ${missing.length} input${missing.length > 1 ? "s" : ""} still missing (${shown}${
        missing.length > 3 ? "; …" : ""
      }). Steps with an orange number need attention.${extra ? ` ${extra}` : ""}`,
    });
  };

  const exportSettings = () => {
    const blob = new Blob([JSON.stringify({ app: "bess-ip-dashboard", version: 1, exported_at: new Date().toISOString(), form }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: SETTINGS_FILE });
    a.click();
    URL.revokeObjectURL(url);
    finish(`Exported ${SETTINGS_FILE}`);
  };

  // Accepts this dashboard's export, or a Streamlit share_03 file (simulation_settings.json
  // with controls/generator_rows/load_csv, or run_parameters.json), which the backend converts.
  const importSettings = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const share03 =
        data && typeof data === "object" && (data.schema === "pln_dispatch_settings" || "input_settings" in data || Array.isArray(data.generators));
      if (share03) {
        const { form: converted, notices } = await api.importShare03(text);
        loadSaved(converted as Partial<Form>, `${file.name} (share_03)`, notices.join(" "));
        return;
      }
      const imported = data && typeof data === "object" && "form" in data ? data.form : data;
      if (!imported || typeof imported !== "object" || !("load" in imported) || !("solver" in imported)) {
        throw new Error("This file has no dashboard or share_03 settings.");
      }
      loadSaved(imported as Partial<Form>, file.name);
    } catch (e) {
      const text =
        e instanceof SyntaxError
          ? "The file is not valid JSON."
          : e instanceof ApiError && e.offline
            ? "Importing a share_03 file needs the model computer to be connected."
            : String((e as Error).message ?? e);
      setNotice({ tone: "error", text });
    }
  };

  return (
    <div ref={root} className="relative">
      <ConfirmDialog
        open={confirmClear}
        danger
        title="Clear the whole form?"
        message="Every input on every page will be emptied. Export your settings first if you may need them again."
        confirmLabel="Clear form"
        onCancel={cancelClear}
        onConfirm={() => {
          reset();
          setConfirmClear(false);
          setNotice({ tone: "ok", text: "Form cleared" });
        }}
      />
      <button
        type="button"
        aria-label="Settings"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Settings"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          // Sidebar (bottom of screen): open beside the button, upward. Mobile header: open below it.
          const left = Math.max(8, Math.min(r.right + 8, window.innerWidth - 328));
          setPos(r.top > window.innerHeight / 2 ? { left, bottom: Math.max(8, window.innerHeight - r.bottom) } : { left, top: r.bottom + 8 });
          setOpen((v) => !v);
          setView("menu");
          setNotice(null);
        }}
        className="flex h-9 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-sm px-3 text-label-14 whitespace-nowrap text-gray-900 transition-colors duration-150 hover:bg-gray-alpha-100 hover:text-gray-1000"
      >
        <Settings size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
        <span className={labelClassName}>Settings</span>
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) importSettings(file);
        }}
      />
      {open && (
        <div className="animate-pop fixed z-50 w-80 rounded-md bg-background-100 p-2 shadow-menu [transform-origin:bottom_left]" style={pos ?? undefined}>
          {view === "menu" ? (
            <div role="menu" aria-label="Settings" className="flex flex-col">
              <MenuItem
                icon={<SlidersHorizontal size={15} />}
                label="Load project defaults"
                hint={templates ? (loaded ? `Loaded from ${loaded}` : "config/settings.toml") : (error ?? "Model computer not connected")}
                done={Boolean(loaded)}
                disabled={!templates}
                onClick={() => {
                  if (templates) update((f) => applySettings(f, templates));
                  finish("Project defaults loaded");
                }}
              />
              {loaded && (
                <MenuItem
                  icon={<Eraser size={15} />}
                  label="Clear project defaults"
                  hint="Empty only the fields the defaults filled"
                  onClick={() => {
                    update(clearSettings);
                    finish("Project defaults cleared");
                  }}
                />
              )}
              <MenuItem
                icon={<Eraser size={15} />}
                label="Clear form"
                hint="Empty every input on every page"
                onClick={() => {
                  setOpen(false);
                  setConfirmClear(true);
                }}
              />
              <div className="my-1 border-t border-gray-alpha-400" />
              <MenuItem icon={<Download size={15} />} label="Export settings" hint={`Download ${SETTINGS_FILE}`} onClick={exportSettings} />
              <MenuItem
                icon={<Upload size={15} />}
                label="Import settings"
                hint={`Load ${SETTINGS_FILE}`}
                onClick={() => fileInput.current?.click()}
              />
              <MenuItem
                icon={<History size={15} />}
                label="Restore from a past run"
                hint="Refill the form with a run's inputs"
                onClick={() => {
                  setNotice(null);
                  setView("restore");
                }}
              />
            </div>
          ) : (
            <RestorePanel
              onBack={() => setView("menu")}
              onRestore={(runId, restored) => loadSaved(restored as Partial<Form>, runId)}
            />
          )}
          {notice && (
            <p
              role="status"
              className={`mx-2 mt-1 mb-1 flex items-start gap-1.5 text-label-12 ${
                notice.tone === "ok" ? "text-green-900" : notice.tone === "warn" ? "text-amber-900" : "text-red-900"
              }`}
            >
              {notice.tone === "ok" && <Check size={13} className="mt-px shrink-0" aria-hidden />}
              {notice.tone === "warn" && <TriangleAlert size={13} className="mt-px shrink-0" aria-hidden />}
              <span>{notice.text}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon,
  label,
  hint,
  done,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  done?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full cursor-pointer items-start gap-3 rounded-sm px-2 py-2 text-left hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="mt-0.5 shrink-0 text-gray-900" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-label-13 font-medium text-gray-1000">{label}</span>
        {hint && <span className="block truncate text-label-12 text-gray-900">{hint}</span>}
      </span>
      {done && <Check size={14} className="mt-0.5 shrink-0 text-green-900" aria-hidden />}
    </button>
  );
}

// Lists finished runs (local and Supabase); restoring needs the form saved with the run.
function RestorePanel({ onBack, onRestore }: { onBack: () => void; onRestore: (runId: string, form: unknown) => void }) {
  const { entries, cloudError } = useRunList("restore");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runs = (entries ?? []).filter((r) => r.status === "done");

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={onBack}
        className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-label-13 font-medium hover:bg-gray-100"
      >
        <ArrowLeft size={14} aria-hidden /> Restore from a past run
      </button>
      <div className="mt-1 max-h-72 overflow-y-auto">
        {entries === null && <p className="px-2 py-2 text-label-12 text-gray-900">Loading runs…</p>}
        {entries !== null && runs.length === 0 && <p className="px-2 py-2 text-label-12 text-gray-900">No finished runs yet.</p>}
        {runs.map((r) => (
          <button
            key={r.run_id}
            type="button"
            disabled={busy !== null}
            onClick={async () => {
              setBusy(r.run_id);
              setError(null);
              const restored = await loadRunForm(r.run_id);
              setBusy(null);
              if (restored && typeof restored === "object") onRestore(r.run_id, restored);
              else setError(`${r.run_id} was run before inputs were saved with runs, so it can't be restored.`);
            }}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-left hover:bg-gray-100 disabled:cursor-wait"
          >
            <span className="min-w-0">
              <span className="block truncate text-label-13 font-medium">{r.run_id}</span>
              <span className="block truncate text-label-12 text-gray-900">
                {r.load_source ?? "—"} · {r.termination_condition ?? "—"}
              </span>
            </span>
            {busy === r.run_id && <span className="shrink-0 text-label-12 text-gray-900">Loading…</span>}
          </button>
        ))}
      </div>
      {(error ?? cloudError) && <p className="mx-2 mt-1 text-label-12 text-red-900">{error ?? cloudError}</p>}
    </div>
  );
}
