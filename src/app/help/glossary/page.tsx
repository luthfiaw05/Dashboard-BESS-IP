"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { CATEGORIES, GLOSSARY, type Category } from "../glossary-data";
import { CloseHelpButton, HelpTabs } from "../help-tabs";
import { scrollToElement } from "@/lib/smooth-scroll";

const SORTED = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const letterOf = (s: string) => {
  const c = s[0]?.toUpperCase() ?? "#";
  return /[A-Z]/.test(c) ? c : "#";
};

export default function GlossaryPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "All">("All");

  // Terms matching the search (term, abbreviation, definition) and the chosen category, grouped A–Z.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = SORTED.filter(
      (t) =>
        (category === "All" || t.category === category) &&
        (!q || `${t.term} ${t.abbr ?? ""} ${t.definition}`.toLowerCase().includes(q)),
    );
    const map = new Map<string, typeof hits>();
    for (const t of hits) map.set(letterOf(t.term), [...(map.get(letterOf(t.term)) ?? []), t]);
    return [...map.entries()];
  }, [query, category]);

  const letters = useMemo(() => new Set(groups.map(([l]) => l)), [groups]);
  const count = groups.reduce((n, [, ts]) => n + ts.length, 0);
  const go = (id: string) => scrollToElement(document.getElementById(id), 192);

  return (
    <>
      <header className="page-header flex flex-col gap-4 border-b border-gray-alpha-400 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 lg:flex-1">
          <p className="text-label-13 text-gray-900">PLN Indonesia Power / BESS / Help</p>
          <h1 className="mt-1.5 text-[28px] leading-9 font-semibold tracking-tight">Glossary</h1>
          <p className="mt-1.5 max-w-xl text-copy-14 text-gray-900">
            What the terms, abbreviations and formulas used in the dashboard mean.
          </p>
          <div className="mt-4">
            <HelpTabs />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <label className="relative block w-64 max-w-full">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-700" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search terms, e.g. CF"
              aria-label="Search the glossary"
              className="h-9 w-full rounded-sm bg-background-100 pr-3 pl-8 text-label-14 shadow-border outline-none focus-visible:shadow-focus"
            />
          </label>
          <CloseHelpButton />
        </div>
      </header>

      {/* Filters: category and A–Z */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Category">
          {(["All", ...CATEGORIES] as const).map((c) => {
            const on = category === c;
            const n = c === "All" ? GLOSSARY.length : GLOSSARY.filter((t) => t.category === c).length;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setCategory(c)}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-label-13 transition-colors ${
                  on ? "bg-blue-700 font-medium text-background-100" : "bg-background-100 text-gray-1000 shadow-border hover:bg-gray-100"
                }`}
              >
                {c}
                <span className={`tabular-nums ${on ? "text-background-100/80" : "text-gray-700"}`}>{n}</span>
              </button>
            );
          })}
        </div>
        <nav aria-label="Jump to letter" className="flex flex-wrap gap-0.5">
          {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((l) => {
            const has = letters.has(l);
            return (
              <button
                key={l}
                type="button"
                disabled={!has}
                onClick={() => go(`letter-${l}`)}
                className="grid size-7 cursor-pointer place-items-center rounded-sm text-label-13 font-medium text-gray-1000 tabular-nums transition-colors hover:bg-blue-100 hover:text-blue-900 disabled:cursor-default disabled:text-gray-500 disabled:hover:bg-transparent"
              >
                {l}
              </button>
            );
          })}
          <span className="ml-auto self-center text-label-13 text-gray-900 tabular-nums">
            {count} {count === 1 ? "term" : "terms"}
          </span>
        </nav>
      </div>

      {/* Terms */}
      <div className="flex flex-col gap-10 pb-24">
        {groups.length === 0 && (
          <p className="rounded-md px-4 py-8 text-center text-copy-14 text-gray-900 shadow-border">No matching terms.</p>
        )}
        {groups.map(([letter, terms]) => (
          <section key={letter} id={`letter-${letter}`} aria-label={letter} className="flex scroll-mt-48 flex-col gap-3">
            <h2 className="border-b border-gray-alpha-400 pb-2 text-heading-24 text-blue-900">{letter}</h2>
            <dl className="flex flex-col divide-y divide-gray-alpha-400 rounded-md bg-background-100 shadow-border">
              {terms.map((t) => (
                <div
                  key={t.term}
                  id={slug(t.term)}
                  className="grid scroll-mt-48 gap-x-6 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
                >
                  <dt className="flex flex-col gap-1.5">
                    <span className="text-heading-16">{t.term}</span>
                    {t.abbr && <span className="text-label-13 font-medium text-blue-900">{t.abbr}</span>}
                    <span className="w-fit rounded-full bg-gray-alpha-100 px-2 py-0.5 text-label-12 text-gray-900">{t.category}</span>
                  </dt>
                  <dd className="flex min-w-0 flex-col gap-2.5">
                    <p className="text-copy-14 text-gray-1000">{t.definition}</p>
                    {t.formula && (
                      <p className="w-fit max-w-full rounded-sm bg-background-200 px-3 py-2 font-mono text-[13px] text-gray-1000 shadow-border">
                        {t.formula}
                      </p>
                    )}
                    {t.example && (
                      <p className="text-copy-13 text-gray-900">
                        <span className="font-medium text-gray-1000">Example. </span>
                        {t.example}
                      </p>
                    )}
                    {(t.unit || t.see) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-label-13 text-gray-900">
                        {t.unit && (
                          <span>
                            Unit: <span className="font-medium text-gray-1000">{t.unit}</span>
                          </span>
                        )}
                        {t.see && (
                          <Link
                            href={`/help#${t.see}`}
                            className="inline-flex items-center gap-0.5 font-medium text-blue-900 underline-offset-2 hover:underline"
                          >
                            In the manual
                            <ArrowUpRight size={13} aria-hidden />
                          </Link>
                        )}
                      </div>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </>
  );
}
