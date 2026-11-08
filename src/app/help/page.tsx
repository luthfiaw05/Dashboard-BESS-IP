"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { EDITION } from "@/lib/edition";
import { MANUAL } from "./manual";

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

// Every chapter gets a running number (1, 2, …) across parts; topics are numbered 1.1, 1.2, …
const NUMBERED = (() => {
  let n = 0;
  return MANUAL.map((part, p) => ({
    ...part,
    roman: ROMAN[p],
    chapters: part.chapters.map((c) => {
      n += 1;
      return { ...c, no: n, topics: c.topics.map((t, i) => ({ ...t, anchor: `${c.id}--${t.id}`, no: `${n}.${i + 1}` })) };
    }),
  }));
})();
const ANCHORS = NUMBERED.flatMap((p) => p.chapters.flatMap((c) => [c.id, ...c.topics.map((t) => t.anchor)]));

export default function HelpPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string>(ANCHORS[0]);

  // Table of contents filtered by the search box (chapter and topic titles, chapter summaries).
  const toc = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NUMBERED;
    return NUMBERED.map((p) => ({
      ...p,
      chapters: p.chapters
        .map((c) => {
          const chapterHit = `${c.title} ${c.summary}`.toLowerCase().includes(q);
          const topics = c.topics.filter((t) => chapterHit || t.title.toLowerCase().includes(q));
          return topics.length || chapterHit ? { ...c, topics } : null;
        })
        .filter((c) => c !== null),
    })).filter((p) => p.chapters.length);
  }, [query]);

  // Opened from a page's help button: go to that chapter once the content is laid out.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, []);

  // Highlight the section being read: the last heading above the upper part of the window.
  useEffect(() => {
    const onScroll = () => {
      let current = ANCHORS[0];
      for (const id of ANCHORS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 220) current = id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const go = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
  };
  const activeChapter = active.split("--")[0];

  return (
    <>
      <header className="page-header flex flex-col gap-4 border-b border-gray-alpha-400 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 lg:flex-1">
          <p className="text-label-13 text-gray-900">PLN Indonesia Power / BESS / Help</p>
          <h1 className="mt-1.5 text-[28px] leading-9 font-semibold tracking-tight">User manual</h1>
          <p className="mt-1.5 max-w-xl text-copy-14 text-gray-900">
            How to use every page of {EDITION === "desktop" ? "BESS IP Desktop" : "the BESS dashboard"}, step by step.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <label className="relative block w-64 max-w-full">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-700" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the manual"
              aria-label="Search the manual"
              className="h-9 w-full rounded-sm bg-background-100 pr-3 pl-8 text-label-14 shadow-border outline-none focus-visible:shadow-focus"
            />
          </label>
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-sm bg-background-100 px-3 text-button-14 shadow-border hover:bg-gray-100"
          >
            <ArrowLeft size={15} aria-hidden />
            Back
          </button>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Contents */}
        <nav aria-label="Manual contents" className="lg:sticky lg:top-44 lg:max-h-[calc(100vh-12rem)] lg:self-start lg:overflow-y-auto">
          <p className="px-2 text-label-12 font-medium text-gray-900 uppercase">Contents</p>
          {toc.length === 0 && <p className="mt-3 px-2 text-label-13 text-gray-900">No matching sections.</p>}
          <div className="mt-2 flex flex-col gap-4">
            {toc.map((part) => (
              <div key={part.title}>
                <p className="px-2 text-label-12 text-gray-700">
                  Part {part.roman} · {part.title}
                </p>
                <ul className="mt-1 flex flex-col">
                  {part.chapters.map((c) => {
                    const open = query.trim() !== "" || activeChapter === c.id;
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => go(c.id)}
                          className={`flex w-full cursor-pointer gap-2 rounded-sm px-2 py-1.5 text-left text-label-13 transition-colors ${
                            activeChapter === c.id ? "bg-blue-100 font-medium text-blue-900" : "text-gray-1000 hover:bg-gray-alpha-100"
                          }`}
                        >
                          <span className="w-4 shrink-0 tabular-nums text-gray-900">{c.no}</span>
                          {c.title}
                        </button>
                        {open && (
                          <ul className="my-0.5 ml-[18px] flex flex-col border-l border-gray-alpha-400">
                            {c.topics.map((t) => (
                              <li key={t.anchor}>
                                <button
                                  type="button"
                                  onClick={() => go(t.anchor)}
                                  className={`-ml-px w-full cursor-pointer border-l py-1 pr-2 pl-3 text-left text-label-12 transition-colors ${
                                    active === t.anchor ? "border-blue-700 font-medium text-blue-900" : "border-transparent text-gray-900 hover:text-gray-1000"
                                  }`}
                                >
                                  {t.title}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        {/* Manual */}
        <article className="flex min-w-0 flex-col gap-12 pb-24">
          {NUMBERED.map((part) => (
            <div key={part.title} className="flex flex-col gap-10">
              <p className="border-b border-gray-alpha-400 pb-2 text-label-13 font-medium tracking-wide text-gray-900 uppercase">
                Part {part.roman} · {part.title}
              </p>
              {part.chapters.map((c) => (
                <section key={c.id} id={c.id} aria-labelledby={`${c.id}-title`} className="flex scroll-mt-48 flex-col gap-6">
                  <div>
                    <h2 id={`${c.id}-title`} className="flex items-baseline gap-3 text-heading-24">
                      <span className="text-gray-700 tabular-nums">{c.no}</span>
                      {c.title}
                    </h2>
                    <p className="mt-1 text-copy-14 text-gray-900">{c.summary}</p>
                  </div>
                  {c.topics.map((t) => (
                    <div key={t.anchor} id={t.anchor} className="flex scroll-mt-48 flex-col gap-3">
                      <h3 className="flex items-baseline gap-2.5 text-heading-16">
                        <span className="text-gray-700 tabular-nums">{t.no}</span>
                        {t.title}
                      </h3>
                      {t.body}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          ))}
          <p className="border-t border-gray-alpha-400 pt-4 text-label-12 text-gray-900">
            BESS Optimization for the Flexibility of Coal PP · PLN Indonesia Power · UP2M DTE FT UI
          </p>
        </article>
      </div>
    </>
  );
}
