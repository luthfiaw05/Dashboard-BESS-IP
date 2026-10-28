"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BatteryCharging,
  Factory,
  FileSpreadsheet,
  History,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  SlidersHorizontal,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useAppState } from "@/components/app-state";
import { stepStatus, type StepStatus } from "@/lib/progress";

const GROUPS: { title: string; items: { href: string; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "Model input",
    items: [
      { href: "/data", label: "Load data & period", icon: FileSpreadsheet },
      { href: "/pembangkit", label: "Generators & costs", icon: Factory },
      { href: "/solar", label: "Solar PV", icon: Sun },
      { href: "/bess", label: "BESS & paired plant", icon: BatteryCharging },
      { href: "/sensitivitas", label: "Sensitivity", icon: SlidersHorizontal },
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
    ],
  },
];

// Numbered steps in order; Run model is the last step but has its own group.
const STEPS = ["/data", "/pembangkit", "/solar", "/bess", "/sensitivitas", "/solver"];

// Logo heights: 56px in the sidebar, 40px in the mobile bar. The UP2M UI DTE logo is 146×195.
function Logos({ size, collapsed }: { size: number; collapsed?: boolean }) {
  if (collapsed) {
    return (
      <div className="flex items-center justify-center" title="PLN Indonesia Power">
        <Image src="/LOGO/PLN.svg" alt="PLN" width={36} height={36} priority className="h-9 w-9 object-contain" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <Image src="/LOGO/PLN.svg" alt="PLN" width={size} height={size} priority className="h-14 w-auto object-contain" />
      <Image
        src="/LOGO/UP2MUI%20DTE.svg"
        alt="UP2M DTE FT UI"
        width={Math.round((size * 146) / 195)}
        height={size}
        priority
        className="h-14 w-auto object-contain"
      />
    </div>
  );
}

function RunStatus({ collapsed }: { collapsed?: boolean }) {
  const { queuedRun: run } = useAppState();
  const label = !run
    ? "No runs yet"
    : run.status === "queued"
      ? "Queued…"
      : run.status === "running"
        ? "Model running…"
        : run.status === "done"
          ? "Run completed"
          : "Run failed";
  const dot = !run
    ? "bg-gray-600"
    : run.status === "queued"
      ? "bg-blue-400"
      : run.status === "running"
        ? "bg-blue-700"
        : run.status === "done"
          ? "bg-green-700"
          : "bg-red-700";
  const id = run ? (run.run_id ?? `Request #${run.id}`) : null;

  if (collapsed) {
    return (
      <div
        className="my-3 mx-auto flex size-10 items-center justify-center rounded-md bg-background-200 p-2 shadow-border cursor-help"
        title={`Model status: ${label}${id ? ` (${id})` : ""}`}
      >
        <span className={`size-2.5 rounded-full ${dot} ${run?.status === "running" ? "animate-pulse" : ""}`} aria-hidden />
      </div>
    );
  }

  return (
    <div className="m-3 rounded-md bg-background-200 p-3 shadow-border">
      <p className="text-label-12 text-gray-900">Model status</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-label-13 font-medium">
        <span className={`size-2 rounded-full ${dot}`} aria-hidden />
        {label}
      </p>
      {id && <p className="mt-0.5 truncate text-label-12 text-gray-900">{id}</p>}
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
  const router = useRouter();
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

  const handleLogout = async () => {
    await fetch("/auth", { method: "DELETE" }).catch(() => null);
    router.push("/login");
    router.refresh();
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-gray-alpha-400 bg-background-200 lg:flex transition-[width] duration-200 ease-in-out ${
          isCollapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {/* Header with original height (h-24) */}
        <div
          className={`flex h-24 items-center border-b border-gray-alpha-400 ${
            isCollapsed ? "flex-col justify-center py-2 gap-1.5 px-2" : "justify-between px-5"
          }`}
        >
          <Logos size={56} collapsed={isCollapsed} />
          <button
            onClick={toggleSidebar}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-8 items-center justify-center rounded-sm text-gray-700 hover:bg-gray-alpha-100 hover:text-gray-1000 transition-colors cursor-pointer"
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-5 overflow-y-auto p-3">
          {GROUPS.map((group, groupIdx) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              {!isCollapsed ? (
                <p className="px-3 pb-1.5 text-label-12 font-medium text-gray-900">{group.title}</p>
              ) : groupIdx > 0 ? (
                <div className="my-1.5 mx-auto h-px w-8 bg-gray-alpha-300" />
              ) : null}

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
                    className={`flex items-center rounded-sm transition-colors duration-150 ${
                      isCollapsed
                        ? "h-9 w-9 justify-center mx-auto"
                        : "h-9 gap-2.5 px-3 text-label-14"
                    } ${tone}`}
                  >
                    {step && progress ? (
                      <StepIcon icon={Icon} step={step} state={progress.state} active={active} onAccent={run} />
                    ) : (
                      <Icon size={16} strokeWidth={active ? 2 : 1.75} aria-hidden className="shrink-0" />
                    )}
                    {!isCollapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                    {!isCollapsed && progress?.state === "off" && <span className="shrink-0 text-label-12 text-gray-700">Off</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Model Status Widget */}
        <RunStatus collapsed={isCollapsed} />

        {/* Sign Out Button */}
        <div className="border-t border-gray-alpha-400 p-3">
          {!isCollapsed ? (
            <button
              onClick={handleLogout}
              className="flex h-9 w-full items-center gap-2.5 rounded-sm px-3 text-label-14 text-gray-900 hover:bg-gray-alpha-100 hover:text-red-600 transition-colors cursor-pointer"
            >
              <LogOut size={16} strokeWidth={1.75} aria-hidden />
              <span>Sign out</span>
            </button>
          ) : (
            <button
              onClick={handleLogout}
              title="Sign out"
              className="flex size-9 items-center justify-center mx-auto rounded-sm text-gray-900 hover:bg-gray-alpha-100 hover:text-red-600 transition-colors cursor-pointer"
              aria-label="Sign out"
            >
              <LogOut size={16} strokeWidth={1.75} aria-hidden />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-20 border-b border-gray-alpha-400 bg-background-100 lg:hidden">
        <div className="flex h-16 items-center justify-between px-4">
          <Logos size={40} />
          <button
            onClick={handleLogout}
            title="Sign out"
            className="flex items-center gap-1.5 rounded-sm border border-gray-alpha-400 px-2.5 py-1 text-label-12 text-gray-900 hover:text-red-600 cursor-pointer"
          >
            <LogOut size={13} />
            <span>Sign out</span>
          </button>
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
