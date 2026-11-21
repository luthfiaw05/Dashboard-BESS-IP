"use client";

import { useCallback, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, BookA, X } from "lucide-react";

/**
 * Leaves the help pages and returns to the page the manual was opened from (or the start
 * page when opened directly). Esc does the same, unless the cursor is in a text field.
 */
export function CloseHelpButton() {
  const router = useRouter();
  const close = useCallback(() => {
    // Opened from within the app: go back past any manual/glossary pages; otherwise home.
    const from = sessionStorage.getItem("bess-help-return");
    router.push(from && !from.startsWith("/help") ? from : "/");
  }, [router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "Escape" || t?.closest("input, textarea, select, [contenteditable]")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <button
      type="button"
      onClick={close}
      title="Close the manual and go back to your page (Esc)"
      className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-blue-700 pr-2 pl-4 text-button-14 font-medium text-background-100 shadow-[0_6px_18px_rgb(0_160_174/0.3)] transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-blue-800 focus-visible:shadow-focus"
    >
      <X size={17} strokeWidth={2.25} aria-hidden />
      Close manual
      <kbd className="ml-1 rounded-sm bg-background-100/20 px-1.5 py-0.5 font-sans text-label-12 text-background-100">Esc</kbd>
    </button>
  );
}

const TABS = [
  { href: "/help", label: "User manual", icon: BookOpen },
  { href: "/help/glossary", label: "Glossary", icon: BookA },
];

/** Switch between the user manual and the glossary. */
export function HelpTabs() {
  const pathname = usePathname();
  return (
    <div role="tablist" aria-label="Help" className="inline-flex gap-1 rounded-md bg-gray-alpha-100 p-1">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            role="tab"
            aria-selected={active}
            className={`inline-flex h-8 items-center gap-1.5 rounded-sm px-3 text-button-14 transition-colors ${
              active ? "bg-background-100 font-medium text-gray-1000 shadow-border" : "text-gray-900 hover:text-gray-1000"
            }`}
          >
            <Icon size={15} aria-hidden />
            {label}
          </Link>
        );
      })}
    </div>
  );
}
