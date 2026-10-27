"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Settings } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { applySettings, clearSettings, useTemplates } from "@/lib/templates";

// Gear menu in every page header: fills the form with the model's default
// settings (config/settings.toml: load file and columns, solver, PLTU pairing).
export function DefaultsMenu() {
  const { form, update } = useAppState();
  const { data: templates, error } = useTemplates();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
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

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="Default settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Default settings"
        onClick={() => setOpen((v) => !v)}
        className="grid size-9 cursor-pointer place-items-center rounded-sm bg-background-100 text-gray-900 shadow-border transition-colors duration-150 hover:bg-gray-100 hover:text-gray-1000"
      >
        <Settings size={16} aria-hidden />
      </button>
      {open && (
        <div role="dialog" aria-label="Default settings" className="absolute right-0 top-11 z-20 w-72 rounded-md bg-background-100 p-4 shadow-menu">
          <p className="text-heading-14">Default settings</p>
          <p className="mt-1 text-copy-13 text-gray-900">
            Fill the load file, columns, solver and PLTU pairing from the model&apos;s <code className="text-[12px]">config/settings.toml</code>.
          </p>
          {loaded && (
            <p className="mt-2 flex items-center gap-1.5 text-label-12 text-green-900">
              <Check size={13} aria-hidden /> Loaded from {loaded}
            </p>
          )}
          {error && <p className="mt-2 text-label-12 text-red-900">{error}</p>}
          <button
            type="button"
            disabled={!templates}
            onClick={() => {
              if (templates) update((f) => applySettings(f, templates));
              setOpen(false);
            }}
            className="mt-3 inline-flex h-8 w-full cursor-pointer items-center justify-center rounded-sm bg-gray-1000 px-3 text-button-14 text-background-100 hover:bg-gray-1000/85 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {templates ? (loaded ? "Load defaults again" : "Load defaults") : "Model computer not connected"}
          </button>
          {loaded && (
            <button
              type="button"
              onClick={() => {
                update(clearSettings);
                setOpen(false);
              }}
              className="mt-2 inline-flex h-8 w-full cursor-pointer items-center justify-center rounded-sm px-3 text-button-14 text-gray-900 shadow-border hover:bg-gray-100 hover:text-gray-1000"
            >
              Clear defaults
            </button>
          )}
        </div>
      )}
    </div>
  );
}
