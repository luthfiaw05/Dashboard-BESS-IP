"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";

// Manual chapter for each page; the help button opens the manual at the current page's chapter.
const SECTION_FOR_PATH: [string, string][] = [
  ["/data", "load-data"],
  ["/pembangkit", "generators"],
  ["/solar", "solar-pv"],
  ["/bess", "bess"],
  ["/sensitivitas", "sensitivity"],
  ["/solver", "run-model"],
  ["/riwayat", "run-history"],
  ["/kelayakan", "feasibility"],
];

export function helpSectionFor(pathname: string) {
  if (pathname === "/") return "run-results";
  return SECTION_FOR_PATH.find(([p]) => pathname.startsWith(p))?.[1] ?? "getting-started";
}

export function HelpButton() {
  const pathname = usePathname();
  // Remember the last app page, so "Close manual" returns to it.
  useEffect(() => {
    if (!pathname.startsWith("/help")) sessionStorage.setItem("bess-help-return", pathname);
  }, [pathname]);
  if (pathname.startsWith("/help")) return null;
  return (
    <Link
      href={`/help#${helpSectionFor(pathname)}`}
      aria-label="Manual: user manual for this page"
      title="Open the user manual for this page"
      className="fixed right-5 bottom-5 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-blue-700 pr-5 pl-4 text-button-14 font-medium text-background-100 shadow-[0_8px_24px_rgb(0_160_174/0.35),0_2px_6px_rgb(0_0_0/0.12)] transition-[background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:bg-blue-800 hover:shadow-[0_12px_28px_rgb(0_160_174/0.45),0_2px_6px_rgb(0_0_0/0.12)] focus-visible:shadow-focus sm:right-6 sm:bottom-6"
    >
      <CircleHelp size={20} strokeWidth={2} aria-hidden />
      Manual
    </Link>
  );
}
