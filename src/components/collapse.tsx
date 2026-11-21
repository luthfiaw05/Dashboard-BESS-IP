"use client";

import { createContext, useContext, useState } from "react";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from "lucide-react";

// Page-wide "collapse all / expand all": every titled card follows the latest command,
// and can still be opened or closed on its own afterwards.
type Command = { open: boolean; seq: number };
const CollapseAll = createContext<{ command: Command; setAll: (open: boolean) => void } | null>(null);

export function CollapseProvider({ children }: { children: React.ReactNode }) {
  const [command, setCommand] = useState<Command>({ open: true, seq: 0 });
  const setAll = (open: boolean) => setCommand((c) => ({ open, seq: c.seq + 1 }));
  return <CollapseAll.Provider value={{ command, setAll }}>{children}</CollapseAll.Provider>;
}

export function useCardOpen() {
  const ctx = useContext(CollapseAll);
  const seq = ctx?.command.seq ?? 0;
  const [local, setLocal] = useState({ open: true, seq });
  // A newer page-wide command overrides the card's own choice.
  const open = local.seq === seq ? local.open : (ctx?.command.open ?? true);
  const toggle = () => setLocal({ open: !open, seq });
  return [open, toggle] as const;
}

export function CollapseAllButton() {
  const ctx = useContext(CollapseAll);
  if (!ctx) return null;
  const allOpen = ctx.command.open;
  const Icon = allOpen ? ChevronsDownUp : ChevronsUpDown;
  const label = allOpen ? "Collapse all sections" : "Expand all sections";
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => ctx.setAll(!allOpen)}
      className="grid size-9 cursor-pointer place-items-center rounded-sm bg-background-100 text-gray-1000 shadow-border transition-colors duration-150 hover:bg-background-200"
    >
      <Icon size={16} aria-hidden />
    </button>
  );
}

export function CardToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      title={open ? "Collapse" : "Expand"}
      aria-label={open ? "Collapse section" : "Expand section"}
      onClick={onToggle}
      className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-sm text-gray-900 transition-colors duration-150 hover:bg-background-200 hover:text-gray-1000"
    >
      <ChevronDown size={16} aria-hidden className={`transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
    </button>
  );
}
