"use client";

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
  return (
    <Link
      href={`/help#${helpSectionFor(pathname)}`}
      aria-label="Help: user manual for this page"
      title="Help · user manual"
      className="grid size-9 shrink-0 place-items-center rounded-sm bg-background-100 text-gray-900 shadow-border transition-colors duration-150 hover:bg-gray-100 hover:text-gray-1000"
    >
      <CircleHelp size={16} aria-hidden />
    </Link>
  );
}
