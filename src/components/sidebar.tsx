"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BatteryCharging,
  Factory,
  FileSpreadsheet,
  History,
  Landmark,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  SlidersHorizontal,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useAppState } from "@/components/app-state";
import { DefaultsMenu } from "@/components/defaults-menu";
import { stepStatus, type StepStatus } from "@/lib/progress";

const GROUPS: { title: string; items: { href: string; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "Model input",
    items: [
      { href: "/data", label: "Load Profile", icon: FileSpreadsheet },
      { href: "/pembangkit", label: "Generator Data", icon: Factory },
      { href: "/solar", label: "Solar PV Data", icon: Sun },
      { href: "/bess", label: "BESS Data", icon: BatteryCharging },
      { href: "/sensitivitas", label: "Sensitivity & Scenario", icon: SlidersHorizontal },
    ],
  },
  {
    title: "Run",
    items: [{ href: "/solver", label: "Run model", icon: Play }],
  },
  {
    title: "Results",
    items: [
      { href: "/", label: "Run results", icon: Activity },
      { href: "/riwayat", label: "Run history", icon: History },
      { href: "/kelayakan", label: "Feasibility analysis", icon: Landmark },
    ],
  },
];

// Numbered steps in order; Run model is the last step but has its own group.
const STEPS = ["/data", "/pembangkit", "/solar", "/bess", "/sensitivitas", "/solver"];

// Collapse/expand animation: the width eases, and everything inside keeps its place so
// nothing jumps. Text fades out quickly when collapsing and fades in once there is room.
const EASE = "ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none";
const fade = (collapsed: boolean) =>
  `transition-opacity ${EASE} ${collapsed ? "pointer-events-none opacity-0 duration-100" : "opacity-100 delay-100 duration-200"}`;

// Logo heights: 40px in the sidebar and mobile bar. The UP2M UI DTE logo is 146×195.
// In the sidebar the full PLN Indonesia Power logo switches to the 40px PLN emblem and UP2M fades out when collapsed.
function SidebarLogos({ collapsed }: { collapsed: boolean }) {
  // Both PLN logos stay mounted in the same spot and crossfade, while the sidebar's
  // width animation clips the wide one: no jump when the image is swapped.
  const swap = `transition-opacity duration-300 ${EASE}`;
  return (
    <div className="flex items-center gap-3" title={collapsed ? "PLN Indonesia Power" : undefined}>
      <div className="relative h-10 w-[162px] shrink-0">
        <Image
          src="/LOGO/Logo%20PLN%20Indonesia%20Power.svg"
          alt={collapsed ? "" : "PLN Indonesia Power"}
          aria-hidden={collapsed}
          width={162}
          height={40}
          priority
          className={`absolute inset-y-0 left-0 h-10 w-auto max-w-none object-contain ${swap} ${collapsed ? "opacity-0" : "opacity-100"}`}
        />
        <Image
          src="/LOGO/PLN.svg"
          alt={collapsed ? "PLN" : ""}
          aria-hidden={!collapsed}
          width={40}
          height={40}
          priority
          className={`absolute inset-y-0 left-0 size-10 object-contain ${swap} ${collapsed ? "opacity-100" : "opacity-0"}`}
        />
      </div>
      <Image
        src="/LOGO/UP2MUI%20DTE.svg"
        alt="UP2M DTE FT UI"
        width={30}
        height={40}
        priority
        className={`h-10 w-auto shrink-0 object-contain ${fade(collapsed)}`}
      />
    </div>
  );
}

function Logos({ size }: { size: number }) {
  const plnWidth = Math.round((size * 319) / 79);
  const up2mWidth = Math.round((size * 146) / 195);
  return (
    <div className="flex items-center gap-3">
      <Image
        src="/LOGO/Logo%20PLN%20Indonesia%20Power.svg"
        alt="PLN Indonesia Power"
        width={plnWidth}
        height={size}
        priority
        className="h-9 w-auto object-contain sm:h-10"
      />
      <Image
        src="/LOGO/UP2MUI%20DTE.svg"
        alt="UP2M DTE FT UI"
        width={up2mWidth}
        height={size}
        priority
        className="h-9 w-auto object-contain sm:h-10"
      />
    </div>
  );
}

function RunStatus({ collapsed }: { collapsed: boolean }) {
  const { queuedRun: run } = useAppState();
  const label = !run
    ? "No runs yet"
    : run.status === "queued"
      ? "Queued…"
      : run.status === "running"
        ? "Model running…"
        : run.status === "done"
          ? "Run completed"
          : run.status === "cancelled"
            ? "Run stopped"
            : "Run failed";
  const dot = !run
    ? "bg-gray-600"
    : run.status === "queued"
      ? "bg-blue-400"
      : run.status === "running"
        ? "bg-blue-700"
        : run.status === "done"
          ? "bg-green-700"
          : run.status === "cancelled"
            ? "bg-gray-600"
            : "bg-red-700";
  const id = run ? (run.run_id ?? `Request #${run.id}`) : null;

  // One card in both states: the status dot keeps its place; the text lines fold away.
  return (
    <div
      className="m-3 overflow-hidden rounded-md bg-background-200 px-3.5 py-3 shadow-border"
      title={collapsed ? `Model status: ${label}${id ? ` (${id})` : ""}` : undefined}
    >
      <div className={`grid transition-[grid-template-rows] duration-300 ${EASE} ${collapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"}`}>
        <p className={`min-h-0 overflow-hidden whitespace-nowrap text-label-12 text-gray-900 ${fade(collapsed)}`}>Model status</p>
      </div>
      <p className="flex items-center gap-2 whitespace-nowrap text-label-13 font-medium">
        <span className={`size-2.5 shrink-0 rounded-full ${dot} ${run?.status === "running" ? "animate-pulse" : ""}`} aria-hidden />
        <span className={`truncate ${fade(collapsed)}`}>{label}</span>
      </p>
      {id && (
        <div className={`grid transition-[grid-template-rows] duration-300 ${EASE} ${collapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"}`}>
          <p className={`min-h-0 overflow-hidden truncate whitespace-nowrap text-label-12 text-gray-900 ${fade(collapsed)}`}>{id}</p>
        </div>
      )}
    </div>
  );
}

// Page icon with the step number floating at its bottom-right corner; the
// number's color is the step's status (green complete, amber missing, grey off).
function StepIcon({
  icon: Icon,
  step,
  state,
  active,
  onAccent,
}: {
  icon: LucideIcon;
  step: number;
  state: StepStatus["state"];
  active: boolean;
  onAccent?: boolean;
}) {
  const tone =
    state === "done" ? "bg-green-700 text-background-100" : state === "todo" ? "bg-amber-700 text-background-100" : "bg-gray-500 text-background-100";
  const said = state === "done" ? "complete" : state === "todo" ? "inputs missing" : "off";
  return (
    <span className="relative shrink-0">
      <Icon size={16} strokeWidth={active ? 2 : 1.75} aria-hidden />
      <span
        className={`absolute -right-1.5 -bottom-1.5 grid size-3 place-items-center rounded-full text-[8px] leading-none font-bold tabular-nums ring-2 ${
          onAccent ? "ring-blue-700" : "ring-background-200"
        } ${tone}`}
        aria-label={`Step ${step}, ${said}`}
      >
        {step}
      </span>
    </span>
  );
}

function stepHint(step: number, label: string, progress: StepStatus) {
  if (progress.state === "done") return `Step ${step} · ${label}: complete`;
  if (progress.state === "off") return `Step ${step} · ${label}: optional, switched off`;
  return `Step ${step} · ${label}: missing ${progress.missing.join("; ")}`;
}

export function Sidebar() {
  const pathname = usePathname();
  const { form } = useAppState();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const items = GROUPS.flatMap((g) => g.items);

  // Restore collapsed state from localStorage after hydration, so the server
  // render (expanded) and the first client render match.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem("bess_sidebar_collapsed");
        if (saved !== null) setIsCollapsed(saved === "true");
      } catch {}
    });
  }, []);

  const toggleSidebar = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("bess_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  return (
    <>
      {/* Desktop Sidebar. Collapsed width 64px = 12px padding + 40px items, so every icon
          (12px into its item) sits exactly in the middle without moving. */}
      <aside
        className={`sticky top-0 z-10 hidden h-screen shrink-0 border-r border-gray-alpha-400 bg-background-200 lg:block transition-[width] duration-300 ${EASE} ${
          isCollapsed ? "w-16" : "w-64"
        }`}
      >
        {/* Toggle on the edge: it stays in place while the sidebar resizes. */}
        <button
          onClick={toggleSidebar}
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!isCollapsed}
          className="absolute top-24 -right-3 z-10 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-background-100 text-gray-900 shadow-border transition-colors hover:bg-blue-700 hover:text-background-100"
        >
          {isCollapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
        </button>

        <div className="flex h-full flex-col overflow-hidden">
          <div className="flex h-24 shrink-0 items-center border-b border-gray-alpha-400 px-3">
            <SidebarLogos collapsed={isCollapsed} />
          </div>

          {/* Navigation Items */}
          {/* Scrollbar hidden (still scrollable on short screens) so the narrow bar stays clean;
              groups sit closer when collapsed, where titles become thin dividers. */}
          <nav
            aria-label="Main navigation"
            style={{ scrollbarWidth: "none" }}
            className={`flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-3 no-scrollbar transition-[gap] duration-300 ${EASE} ${
              isCollapsed ? "gap-1" : "gap-5"
            }`}
          >
            {GROUPS.map((group, groupIdx) => (
              <div key={group.title} className="flex flex-col gap-0.5">
                {/* Same height in both states: the title fades into a divider line. */}
                <div className="relative h-6 shrink-0">
                  <p className={`absolute inset-x-0 top-0 truncate px-3 text-label-12 font-medium whitespace-nowrap text-gray-900 ${fade(isCollapsed)}`}>
                    {group.title}
                  </p>
                  {groupIdx > 0 && (
                    <div
                      className={`absolute top-2 left-2 h-px w-6 bg-gray-alpha-400 transition-opacity duration-200 ${EASE} ${
                        isCollapsed ? "opacity-100 delay-100" : "opacity-0"
                      }`}
                    />
                  )}
                </div>

                {group.items.map(({ href, label, icon: Icon }) => {
                  const active = isActive(href);
                  // Input steps (and Run model) are numbered and show whether their inputs are complete.
                  const step = STEPS.indexOf(href) + 1 || null;
                  const progress = step ? stepStatus(form, href) : null;
                  const hint = progress ? stepHint(step!, label, progress) : undefined;
                  const run = href === "/solver";
                  const tone = run
                    ? active
                      ? "bg-blue-800 font-medium text-background-100 shadow-[0_0_0_2px_var(--color-blue-400)]"
                      : "bg-blue-700 font-medium text-background-100 hover:bg-blue-800"
                    : active
                      ? "bg-blue-100 font-medium text-blue-900"
                      : "text-gray-900 hover:bg-gray-alpha-100 hover:text-gray-1000";
                  return (
                    <Link
                      key={href}
                      href={href}
                      title={isCollapsed ? (hint ?? label) : hint}
                      aria-current={active ? "page" : undefined}
                      className={`flex h-9 items-center gap-2.5 overflow-hidden rounded-sm px-3 text-label-14 whitespace-nowrap transition-colors duration-150 ${tone}`}
                    >
                      {step && progress ? (
                        <StepIcon icon={Icon} step={step} state={progress.state} active={active} onAccent={run} />
                      ) : (
                        <Icon size={16} strokeWidth={active ? 2 : 1.75} aria-hidden className="shrink-0" />
                      )}
                      <span className={`min-w-0 flex-1 truncate ${fade(isCollapsed)}`}>{label}</span>
                      {progress?.state === "off" && <span className={`shrink-0 text-label-12 text-gray-700 ${fade(isCollapsed)}`}>Off</span>}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Model Status Widget */}
          <RunStatus collapsed={isCollapsed} />

          {/* Settings (the manual is the floating button, bottom right) */}
          <div className="flex flex-col gap-0.5 border-t border-gray-alpha-400 p-3">
            <DefaultsMenu labelClassName={fade(isCollapsed)} />
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-20 border-b border-gray-alpha-400 bg-background-100 lg:hidden">
        <div className="flex h-16 items-center justify-between px-4">
          <Logos size={40} />
          <div className="flex items-center gap-1">
            <DefaultsMenu labelClassName="sr-only" />
          </div>
        </div>
        <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto px-3 pb-2">
          {items.map(({ href, label }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-8 shrink-0 items-center rounded-sm px-3 text-label-13 ${
                  active ? "bg-blue-100 font-medium text-blue-900" : "text-gray-900"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </header>
    </>
  );
}
