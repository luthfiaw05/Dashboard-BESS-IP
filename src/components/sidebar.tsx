"use client";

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

// Logo heights: 56px in the sidebar, 40px in the mobile bar. UP2M is 79×101.
function Logos({ size }: { size: number }) {
  return (
    <div className="flex items-center gap-4">
      <Image src="/LOGO/PLN.svg" alt="PLN" width={size} height={size} priority />
      <Image src="/LOGO/UP2M.svg" alt="UP2M DTE FT UI" width={Math.round((size * 79) / 101)} height={size} priority />
    </div>
  );
}

function RunStatus() {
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
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const items = GROUPS.flatMap((g) => g.items);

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
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-gray-alpha-400 bg-background-200 lg:flex">
        <div className="flex h-24 items-center border-b border-gray-alpha-400 px-5">
          <Logos size={56} />
        </div>
        <nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-5 overflow-y-auto p-3">
          {GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-0.5">
              <p className="px-3 pb-1.5 text-label-12 font-medium text-gray-900">{group.title}</p>
              {group.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-9 items-center gap-2.5 rounded-sm px-3 text-label-14 transition-colors duration-150 ${
                      active
                        ? "bg-blue-100 font-medium text-blue-900"
                        : "text-gray-900 hover:bg-gray-alpha-100 hover:text-gray-1000"
                    }`}
                  >
                    <Icon size={16} strokeWidth={active ? 2 : 1.75} aria-hidden />
                    {label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <RunStatus />
        <div className="border-t border-gray-alpha-400 p-3">
          <div className="flex items-center justify-between rounded-md bg-background-100 px-3 py-2">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-full bg-blue-100 text-blue-900">
                <User size={14} />
              </div>
              <span className="text-label-13 font-medium text-gray-1000">admin</span>
            </div>
            <button
              onClick={handleLogout}
              title="Keluar"
              className="flex items-center gap-1 text-label-12 text-gray-700 hover:text-red-600 transition-colors cursor-pointer"
            >
              <LogOut size={14} />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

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
