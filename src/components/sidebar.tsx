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

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const items = GROUPS.flatMap((g) => g.items);

  // Restore collapsed preference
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

  const { activeRun } = useAppState();
  const runLabel = !activeRun
    ? "Belum ada run"
    : activeRun.status === "running"
      ? "Model berjalan…"
      : activeRun.status === "done"
        ? "Run selesai"
        : "Run gagal";
  const runDot = !activeRun
    ? "bg-gray-400"
    : activeRun.status === "running"
      ? "bg-blue-600"
      : activeRun.status === "done"
        ? "bg-emerald-600"
        : "bg-red-600";

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-gray-alpha-400 bg-background-200 lg:flex transition-[width] duration-300 ease-in-out select-none ${
          isCollapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {/* Header with Anchored Logos & Toggle Button */}
        <div className="flex h-16 items-center justify-between border-b border-gray-alpha-400 px-3.5 overflow-hidden">
          <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
            <Image
              src="/LOGO/PLN.svg"
              alt="PLN"
              width={34}
              height={34}
              priority
              className="size-8.5 shrink-0 object-contain"
            />
            <div
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                isCollapsed ? "max-w-0 opacity-0" : "max-w-[120px] opacity-100"
              }`}
            >
              <Image
                src="/LOGO/UP2M.svg"
                alt="UP2M"
                width={26}
                height={32}
                priority
                className="h-8 w-auto shrink-0 object-contain"
              />
            </div>
          </div>

          <button
            onClick={toggleSidebar}
            title={isCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-alpha-200 hover:text-gray-900 transition-colors cursor-pointer"
            aria-label={isCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
          >
            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-3.5 overflow-y-auto overflow-x-hidden p-2.5">
          {GROUPS.map((group, groupIdx) => (
            <div key={group.title} className="flex flex-col gap-1">
              {/* Group Title or subtle divider */}
              <div className="overflow-hidden">
                <p
                  className={`px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 whitespace-nowrap transition-all duration-300 ease-in-out ${
                    isCollapsed ? "max-h-0 opacity-0 my-0" : "max-h-6 opacity-100 pb-0.5"
                  }`}
                >
                  {group.title}
                </p>
                {isCollapsed && groupIdx > 0 && (
                  <div className="my-1.5 mx-auto h-px w-7 bg-gray-alpha-400" />
                )}
              </div>

              {group.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    title={isCollapsed ? label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex h-10 w-full items-center rounded-lg px-3 text-sm transition-colors duration-150 ${
                      active
                        ? "bg-blue-100 font-semibold text-blue-900 shadow-xs"
                        : "text-gray-700 hover:bg-gray-alpha-100 hover:text-gray-1000 font-normal"
                    }`}
                  >
                    <Icon
                      size={18}
                      strokeWidth={active ? 2.2 : 1.8}
                      className="shrink-0 transition-transform duration-150 group-hover:scale-105"
                      aria-hidden
                    />
                    <span
                      className={`ml-3 overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                        isCollapsed ? "max-w-0 opacity-0" : "max-w-[180px] opacity-100"
                      }`}
                    >
                      {label}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Model Status Indicator */}
        <div className="mx-2.5 my-2 overflow-hidden rounded-lg border border-gray-alpha-400 bg-background-100 transition-all duration-300">
          <div
            className="flex items-center gap-2.5 p-2.5"
            title={isCollapsed ? `Status: ${runLabel}${activeRun ? ` (${activeRun.run_id})` : ""}` : undefined}
          >
            <div className="flex size-6 shrink-0 items-center justify-center">
              <span className={`size-2.5 rounded-full ${runDot} ${activeRun?.status === "running" ? "animate-pulse" : ""}`} />
            </div>
            <div
              className={`overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                isCollapsed ? "max-w-0 opacity-0" : "max-w-[170px] opacity-100"
              }`}
            >
              <p className="text-[11px] font-medium text-gray-500">Status model</p>
              <p className="text-xs font-semibold text-gray-900 truncate">{runLabel}</p>
              {activeRun && <p className="text-[10px] text-gray-400 truncate">{activeRun.run_id}</p>}
            </div>
          </div>
        </div>

        {/* User Profile & Logout */}
        <div className="border-t border-gray-alpha-400 p-2.5">
          <div className="flex items-center justify-between rounded-lg bg-background-100 p-2 shadow-xs transition-all duration-300">
            <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
              <div
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-900 font-semibold text-xs"
                title="Pengguna: admin"
              >
                <User size={14} />
              </div>
              <span
                className={`overflow-hidden whitespace-nowrap text-xs font-medium text-gray-900 transition-all duration-300 ease-in-out ${
                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[80px] opacity-100"
                }`}
              >
                admin
              </span>
            </div>
            <button
              onClick={handleLogout}
              title="Keluar"
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
              aria-label="Keluar"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header (kept clean and unchanged for small screens) */}
      <header className="sticky top-0 z-20 border-b border-gray-alpha-400 bg-background-100 lg:hidden">
        <div className="flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Image src="/LOGO/PLN.svg" alt="PLN" width={32} height={32} priority className="h-8 w-auto object-contain" />
            <Image src="/LOGO/UP2M.svg" alt="UP2M" width={26} height={32} priority className="h-8 w-auto object-contain" />
          </div>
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
