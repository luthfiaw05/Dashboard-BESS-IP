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
  User,
  type LucideIcon,
} from "lucide-react";
import { useAppState } from "@/components/app-state";

const GROUPS: { title: string; items: { href: string; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "Input model",
    items: [
      { href: "/data", label: "Data beban & periode", icon: FileSpreadsheet },
      { href: "/pembangkit", label: "Pembangkit & biaya", icon: Factory },
      { href: "/solar", label: "Solar PV", icon: Sun },
      { href: "/bess", label: "BESS & PLTU pasangan", icon: BatteryCharging },
      { href: "/sensitivitas", label: "Sensitivitas", icon: SlidersHorizontal },
      { href: "/solver", label: "Jalankan model", icon: Play },
    ],
  },
  {
    title: "Hasil",
    items: [
      { href: "/", label: "Hasil run", icon: Activity },
      { href: "/riwayat", label: "Riwayat run", icon: History },
    ],
  },
];

function Logos({ size, collapsed }: { size: number; collapsed?: boolean }) {
  if (collapsed) {
    return (
      <div className="flex items-center justify-center" title="PLN Indonesia Power">
        <Image src="/LOGO/PLN.svg" alt="PLN" width={34} height={34} priority className="h-8.5 w-8.5 object-contain" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Image src="/LOGO/PLN.svg" alt="PLN" width={size} height={size} priority className="h-12 w-auto object-contain" />
      <Image src="/LOGO/UP2M.svg" alt="UP2M DTE FT UI" width={Math.round((size * 79) / 101)} height={size} priority className="h-12 w-auto object-contain" />
    </div>
  );
}

function RunStatus({ collapsed }: { collapsed?: boolean }) {
  const { activeRun } = useAppState();
  const label = !activeRun
    ? "Belum ada run"
    : activeRun.status === "running"
      ? "Model berjalan…"
      : activeRun.status === "done"
        ? "Run selesai"
        : "Run gagal";
  const dot = !activeRun
    ? "bg-gray-600"
    : activeRun.status === "running"
      ? "bg-blue-700"
      : activeRun.status === "done"
        ? "bg-green-700"
        : "bg-red-700";

  if (collapsed) {
    return (
      <div
        className="my-2 mx-auto flex size-10 items-center justify-center rounded-md bg-background-100 shadow-border cursor-help"
        title={`Status model: ${label}${activeRun ? ` (${activeRun.run_id})` : ""}`}
      >
        <span className={`size-2.5 rounded-full ${dot} ${activeRun?.status === "running" ? "animate-ping" : ""}`} aria-hidden />
      </div>
    );
  }

  return (
    <div className="m-3 rounded-md bg-background-200 p-3 shadow-border">
      <p className="text-label-12 text-gray-900">Status model</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-label-13 font-medium">
        <span className={`size-2 rounded-full ${dot}`} aria-hidden />
        {label}
      </p>
      {activeRun && <p className="mt-0.5 truncate text-label-12 text-gray-900">{activeRun.run_id}</p>}
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const items = GROUPS.flatMap((g) => g.items);

  // Restore collapsed state from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("bess_sidebar_collapsed");
      if (saved !== null) {
        setIsCollapsed(saved === "true");
      }
    } catch {}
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

  const handleLogout = () => {
    document.cookie = "bess_session=; path=/; max-age=0; SameSite=Lax";
    try {
      localStorage.removeItem("bess_session");
    } catch {}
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
        {/* Header with Logos & Toggle Button */}
        <div
          className={`flex h-20 items-center border-b border-gray-alpha-400 ${
            isCollapsed ? "justify-center px-2 flex-col gap-2 py-3" : "justify-between px-4"
          }`}
        >
          <Logos size={48} collapsed={isCollapsed} />
          <button
            onClick={toggleSidebar}
            title={isCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
            className="flex size-8 items-center justify-center rounded-md text-gray-700 hover:bg-gray-alpha-200 hover:text-gray-1000 transition-colors cursor-pointer"
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden p-2.5">
          {GROUPS.map((group, groupIdx) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              {!isCollapsed ? (
                <p className="px-2.5 pb-1 text-label-12 font-medium text-gray-900 truncate">{group.title}</p>
              ) : groupIdx > 0 ? (
                <div className="my-1.5 mx-auto h-px w-8 bg-gray-alpha-300" />
              ) : null}

              {group.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    title={isCollapsed ? label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center rounded-md transition-colors duration-150 ${
                      isCollapsed
                        ? "size-10 justify-center mx-auto"
                        : "h-9 gap-2.5 px-3 text-label-14"
                    } ${
                      active
                        ? "bg-blue-100 font-medium text-blue-900"
                        : "text-gray-900 hover:bg-gray-alpha-100 hover:text-gray-1000"
                    }`}
                  >
                    <Icon size={isCollapsed ? 18 : 16} strokeWidth={active ? 2 : 1.75} aria-hidden className="shrink-0" />
                    {!isCollapsed && <span className="truncate">{label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Model Status Indicator */}
        <RunStatus collapsed={isCollapsed} />

        {/* User Profile & Logout */}
        <div className="border-t border-gray-alpha-400 p-2.5">
          {!isCollapsed ? (
            <div className="flex items-center justify-between rounded-md bg-background-100 px-3 py-2 shadow-sm">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-900">
                  <User size={14} />
                </div>
                <span className="truncate text-label-13 font-medium text-gray-1000">admin</span>
              </div>
              <button
                onClick={handleLogout}
                title="Keluar"
                className="flex shrink-0 items-center gap-1 text-label-12 text-gray-700 hover:text-red-600 transition-colors cursor-pointer"
              >
                <LogOut size={14} />
                <span>Keluar</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div
                className="flex size-8 items-center justify-center rounded-full bg-blue-100 text-blue-900 cursor-default"
                title="Pengguna: admin"
              >
                <User size={15} />
              </div>
              <button
                onClick={handleLogout}
                title="Keluar"
                className="flex size-8 items-center justify-center rounded-md text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                aria-label="Keluar"
              >
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-20 border-b border-gray-alpha-400 bg-background-100 lg:hidden">
        <div className="flex h-16 items-center justify-between px-4">
          <Logos size={40} />
          <button
            onClick={handleLogout}
            title="Keluar"
            className="flex items-center gap-1.5 rounded-md border border-gray-alpha-400 px-2.5 py-1 text-label-12 text-gray-900 hover:text-red-600 cursor-pointer"
          >
            <LogOut size={13} />
            <span>Keluar</span>
          </button>
        </div>
        <nav aria-label="Navigasi utama" className="flex gap-1 overflow-x-auto px-3 pb-2">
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
