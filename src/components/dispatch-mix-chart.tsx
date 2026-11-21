"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { ExportMenu } from "@/components/chart-export";
import { CATEGORICAL, ZoomButton } from "@/components/pf-chart";
import { Field, Segmented, Select } from "@/components/ui";
import type { ResultSet } from "@/lib/api";
import { fmt } from "@/lib/model";

/*
 * Dispatch energy mix, laid out like the model's own plot_dispatch_mix():
 * stacked generation per interval, BESS discharge on top, BESS charge below zero,
 * load as a line, and the BESS state of charge underneath on the same time axis.
 * A second mode shows each interval as a 100 % share of the energy supplied.
 */

// Fixed per entity, never by rank. Validated order (dataviz validator): generators take
// slots 0,1,2,4,5 in run order; solar, BESS and load shedding keep their own hues.
const GENERATOR_SLOTS = [0, 1, 2, 4, 5].map((i) => CATEGORICAL[i]);
const EXTRA_GENERATOR = ["#6f6f6f", "#9a9a9a", "#4d4d4d", "#b5b5b5"];
const C = { solar: CATEGORICAL[3], bess: CATEGORICAL[6], shed: CATEGORICAL[7], load: "#171717" };
// BESS charge: the BESS hue, lighter, drawn below zero (same entity, opposite direction).
const CHARGE_OPACITY = 0.5;
const GRID = "#e0e0e0";
const FRAME = "#8f8f8f";
const MUTED = "#555555";
const M = { l: 60, r: 16, t: 12, b: 30 };

type Source = { key: string; label: string; color: string; values: number[] };
export type Scenario = { name: string; result: ResultSet };

// summary.csv values can arrive as text ("983.13"); read those as numbers too.
const num = (v: unknown, fallback = 0) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
const pct = (v: number) => `${fmt(v)} %`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A statistical daily profile is one typical day that the model stamps 1 Jan 2000; that
 * date is a placeholder, not a calendar day. Returns the label to show instead, or null
 * for a chronological run. Older runs without saved settings are recognised by the date.
 */
export function typicalDayLabel(result: ResultSet | null | undefined): string | null {
  if (!result) return null;
  const settings = (result.run_parameters as { input_settings?: { controls?: Record<string, unknown> } }).input_settings;
  const controls = settings?.controls;
  const binned = controls?.profile_mode === "Binned daily profile (most frequent)";
  const statistical = controls
    ? controls.profile_mode === "Statistical daily profile" || binned
    : result.dispatch.timestamp.length > 0 && result.dispatch.timestamp.every((t) => t.startsWith("2000-01-01"));
  if (!statistical) return null;
  if (binned) {
    const bins = Number(controls?.load_profile_bins);
    return `Typical day (most frequent of ${Number.isFinite(bins) ? bins : "—"} load bins)`;
  }
  const p = controls?.load_profile_percentile;
  const pText = typeof p === "number" || (typeof p === "string" && p.trim() !== "") ? `P${Number(p)} ` : "";
  return `Typical day (${pText}daily load profile)`;
}

// dispatch.csv timestamps are wall-clock times without a zone: keep them as written.
function parseTs(t: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(t);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN;
}
const dayLabel = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

function niceTicks(lo: number, hi: number, count: number) {
  const span = hi - lo || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(span / count)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step / 1e6; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

// `mounted` changes whenever the measured element is (re)created (data loaded, Chart view).
function useWidth(ref: React.RefObject<HTMLElement | null>, mounted: unknown) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, mounted]);
  return w;
}

// One <path> per series: every interval's bar is a sub-path, so a year of 30-minute
// intervals stays one element per series instead of 17,520 rectangles.
function barsPath(n: number, x: (i: number) => number, bw: number, y0: (i: number) => number, y1: (i: number) => number) {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = y0(i);
    const b = y1(i);
    if (Math.abs(a - b) < 0.05) continue;
    d += `M${x(i)},${a}V${b}h${bw}V${a}Z`;
  }
  return d;
}

export function DispatchMixChart({ scenarios, runId }: { scenarios: Scenario[]; runId: string | null }) {
  const [scenarioName, setScenarioName] = useState("Base");
  const scenario = scenarios.find((s) => s.name === scenarioName) ?? scenarios[0];
  const base = scenario?.result;
  const days = useMemo(() => [...new Set(base?.dispatch.timestamp.map((t) => t.slice(0, 10)) ?? [])], [base]);
  const [dayPick, setDayPick] = useState("");
  const showAll = dayPick === "all";
  const day = days.includes(dayPick) ? dayPick : (days[0] ?? "");
  const [mode, setMode] = useState<"power" | "share">("power");
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hover, setHover] = useState<number | null>(null);
  const figureRef = useRef<HTMLElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const data = useMemo((): Data | null => {
    if (!base) return null;
    const ts = base.dispatch.timestamp;
    const idx = ts.map((_, i) => i).filter((i) => showAll || ts[i].startsWith(day));
    if (!idx.length) return null;
    const col = (name: string) => idx.map((i) => num(base.dispatch.columns[name]?.[i]));
    const p = base.run_parameters as {
      generators?: { id: string; p_max_mw?: number }[];
      solar_pv?: { id: string } | null;
      interval_minutes?: number;
      bess?: { overnight_cost_per_mwh?: number; initial_soc_pu?: number; cyclic_state_of_charge?: boolean } | null;
    };
    const times = idx.map((i) => parseTs(ts[i]));
    const intervalMin = num(p.interval_minutes, times.length > 1 ? (times[1] - times[0]) / 60_000 : 60);
    const sources: Source[] = [];
    (p.generators ?? []).forEach((g, i) => {
      if (!base.dispatch.columns[`${g.id}_mw`]) return;
      const color = GENERATOR_SLOTS[i] ?? EXTRA_GENERATOR[(i - GENERATOR_SLOTS.length) % EXTRA_GENERATOR.length];
      sources.push({ key: g.id, label: g.id, color, values: col(`${g.id}_mw`) });
    });
    if (p.solar_pv?.id && base.dispatch.columns[`${p.solar_pv.id}_mw`])
      sources.push({ key: p.solar_pv.id, label: p.solar_pv.id, color: C.solar, values: col(`${p.solar_pv.id}_mw`) });
    const discharge = col("bess_discharge_mw");
    const charge = col("bess_charge_mw");
    const hasBess = p.bess != null;
    if (hasBess) sources.push({ key: "bess_discharge", label: "BESS discharge", color: C.bess, values: discharge });
    const shed = col("load_shedding_mw");
    const hasShed = shed.some((v) => v > 1e-8);
    const supply = times.map((_, i) => sources.reduce((s, src) => s + Math.max(0, src.values[i]), 0));
    const s = base.summary;
    const energy = num(s.bess_energy_capacity_opt_mwh);
    const h = intervalMin / 60;
    const pltus = (p.generators ?? []).filter((g) => g.id.toUpperCase().includes("PLTU") && typeof g.p_max_mw === "number");
    return {
      times,
      intervalMin,
      sources,
      load: col("load_mw"),
      charge,
      shed,
      hasShed,
      hasBess,
      supply,
      soc: col("bess_soc_mwh"),
      energy,
      power: num(s.bess_power_capacity_opt_mw),
      overnight: p.bess?.overnight_cost_per_mwh,
      initialSoc: p.bess?.initial_soc_pu,
      cyclic: p.bess?.cyclic_state_of_charge,
      shedMwh: shed.reduce((a, v) => a + v, 0) * h,
      surplusMwh: col("surplus_mw").reduce((a, v) => a + v, 0) * h,
      chargeMwh: charge.reduce((a, v) => a + v, 0) * h,
      sourceMwh: sources.map((src) => src.values.reduce((a, v) => a + Math.max(0, v), 0) * h),
      pltuNote: pltus.map((g) => `${g.id} max ${fmt(g.p_max_mw as number)} MW`).join(" · "),
      typical: typicalDayLabel(base),
    };
  }, [base, day, showAll]);
  const width = useWidth(wrapRef, view === "chart" && data !== null);

  // Zoom: a window of interval indices [a, b) into the selection; reset when the selection changes.
  const fullN = data?.times.length ?? 0;
  const zoomKey = `${scenarioName}|${day}|${showAll}|${fullN}`;
  const [zoom, setZoom] = useState<{ key: string; a: number; b: number } | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const zA = zoom && zoom.key === zoomKey ? zoom.a : 0;
  const zB = zoom && zoom.key === zoomKey ? zoom.b : fullN;
  const zoomed = zB - zA < fullN;
  const vis = useMemo(() => (data ? sliceData(data, zA, zB) : null), [data, zA, zB]);

  const n = vis?.times.length ?? 0;
  const plotLeft = 8 + M.l;
  const slotPx = width > 0 && n > 0 ? (width - 16 - M.l - M.r) / n : 0;
  const indexAt = (clientX: number, clamp = false) => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r || slotPx <= 0) return null;
    const i = Math.floor((clientX - r.left - plotLeft) / slotPx);
    if (clamp) return Math.min(n - 1, Math.max(0, i));
    return i >= 0 && i < n ? i : null;
  };
  function setWindow(a: number, b: number) {
    const minSpan = Math.min(fullN, 4);
    let lo = Math.round(Math.min(a, b));
    let hi = Math.round(Math.max(a, b));
    if (hi - lo < minSpan) {
      const mid = (lo + hi) / 2;
      lo = Math.round(mid - minSpan / 2);
      hi = lo + minSpan;
    }
    if (lo < 0) [lo, hi] = [0, Math.min(fullN, hi - lo)];
    if (hi > fullN) [lo, hi] = [Math.max(0, lo - (hi - fullN)), fullN];
    setZoom(lo <= 0 && hi >= fullN ? null : { key: zoomKey, a: lo, b: hi });
  }
  function zoomBy(factor: number, center = (zA + zB) / 2) {
    setWindow(center - (center - zA) * factor, center + (zB - center) * factor);
  }
  // Ctrl + scroll zooms around the cursor; plain scroll keeps scrolling the page.
  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheelRef.current = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const i = indexAt(e.clientX, true);
      zoomBy(e.deltaY < 0 ? 0.7 : 1 / 0.7, i === null ? undefined : zA + i + 0.5);
    };
  });
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => wheelRef.current(e);
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  }, [view, data]);

  if (!scenarios.length) return null;
  const singleDay = !showAll || days.length <= 1;
  const title = data
    ? data.typical
      ? `Dispatch energy mix · ${data.typical}`
      : singleDay
      ? `Dispatch energy mix · ${dayLabel(data.times[0])}`
      : `Dispatch energy mix · ${dayLabel(data.times[0])} – ${dayLabel(data.times[fullN - 1])}`
    : "Dispatch energy mix";
  const totalMwh = vis ? vis.sourceMwh.reduce((a, v) => a + v, 0) : 0;

  const exportName = () =>
    `dispatch-energy-mix_${runId ?? "run"}_${scenarioName}_${data?.typical ? "typical-day" : showAll ? "all" : day}`.replace(/[^\w.-]+/g, "-");

  return (
    <figure ref={figureRef} className="overflow-hidden rounded-md border border-gray-alpha-400 bg-background-100">
      <header className="flex flex-col gap-3 border-b border-gray-alpha-400 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-heading-16">{title}</h2>
            <p className="mt-0.5 text-copy-13 text-gray-900">
              {data ? `${fmt(data.intervalMin)}-minute dispatch${data.pltuNote ? ` · ${data.pltuNote}` : ""}` : "dispatch.csv"}
              {scenarios.length > 1 ? ` · ${scenarioName}` : ""}
            </p>
          </div>
          <div data-export-ignore className="flex items-center gap-2">
          {view === "chart" && data && (
            <div role="group" aria-label="Zoom" className="flex items-center rounded-md shadow-border">
              <ZoomButton title="Zoom in" onClick={() => zoomBy(0.5)} disabled={n <= 4}>
                <ZoomIn size={14} aria-hidden />
              </ZoomButton>
              <ZoomButton title="Zoom out" onClick={() => zoomBy(2)} disabled={!zoomed}>
                <ZoomOut size={14} aria-hidden />
              </ZoomButton>
              <ZoomButton title="Show the whole range" onClick={() => setZoom(null)} disabled={!zoomed}>
                <RotateCcw size={14} aria-hidden />
              </ZoomButton>
            </div>
          )}
          <ExportMenu target={figureRef} baseName={exportName} disabled={!data} />
          </div>
        </div>
        <div data-export-ignore className="flex flex-wrap items-end gap-3">
          {scenarios.length > 1 && (
            <div className="w-48">
              <Field label="Scenario">
                <Select value={scenario.name} options={scenarios.map((s) => ({ value: s.name, label: s.name }))} onChange={setScenarioName} />
              </Field>
            </div>
          )}
          {days.length > 1 && (
            <div className="w-48">
              <Field label="Day">
                <Select
                  value={showAll ? "all" : day}
                  options={[...days.map((d) => ({ value: d, label: d })), { value: "all", label: "Whole horizon" }]}
                  onChange={setDayPick}
                />
              </Field>
            </div>
          )}
          <Field label="Show">
            <Segmented
              ariaLabel="Show power or share"
              value={mode}
              options={[
                { value: "power", label: "Power (MW)" },
                { value: "share", label: "Share of supply (%)" },
              ]}
              onChange={setMode}
            />
          </Field>
          <Field label="View">
            <Segmented
              ariaLabel="Chart or table"
              value={view}
              options={[
                { value: "chart", label: "Chart" },
                { value: "table", label: "Table" },
              ]}
              onChange={setView}
            />
          </Field>
        </div>
      </header>

      {!data || !vis ? (
        <p className="px-5 py-10 text-center text-copy-13 text-gray-900">No dispatch for this selection.</p>
      ) : (
        <>
          <Facts data={data} />
          <Legend data={data} mode={mode} />
          {view === "chart" ? (
            <div
              ref={wrapRef}
              className="relative px-2 pb-2 outline-none"
              style={{ cursor: "crosshair", touchAction: "pan-y" }}
              tabIndex={0}
              aria-label={`${title}. Use the left and right arrow keys to read each interval.`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                const i = indexAt(e.clientX);
                if (i === null) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ from: i, to: i });
              }}
              onPointerMove={(e) => {
                if (drag) {
                  const i = indexAt(e.clientX, true);
                  if (i !== null) setDrag({ ...drag, to: i });
                }
                setHover(indexAt(e.clientX));
              }}
              onPointerUp={() => {
                if (!drag) return;
                // Dragging across at least two intervals zooms to them; a plain click does nothing.
                if (drag.to !== drag.from) setWindow(zA + Math.min(drag.from, drag.to), zA + Math.max(drag.from, drag.to) + 1);
                setDrag(null);
              }}
              onPointerCancel={() => setDrag(null)}
              onDoubleClick={() => setZoom(null)}
              onPointerLeave={() => setHover(null)}
              onBlur={() => setHover(null)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
                if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
              }}
            >
              {width > 0 && (
                <>
                  <MixPanel data={vis} mode={mode} width={width - 16} hover={hover} singleDay={singleDay} />
                  {vis.hasBess &&
                    (vis.energy > 1e-6 ? (
                      <SocPanel data={vis} width={width - 16} hover={hover} singleDay={singleDay} />
                    ) : (
                      <p className="px-2 py-2 text-label-12 text-gray-900">
                        The optimizer built no BESS energy capacity in this case, so there is no state of charge to show.
                      </p>
                    ))}
                </>
              )}
              {drag && drag.to !== drag.from && (
                <div
                  className="pointer-events-none absolute top-0 bottom-2 bg-blue-700/10 shadow-[inset_0_0_0_1px_var(--color-blue-700)]"
                  style={{ left: plotLeft + Math.min(drag.from, drag.to) * slotPx, width: (Math.abs(drag.to - drag.from) + 1) * slotPx }}
                />
              )}
              {hover !== null && hover < n && width > 0 && !drag && <HoverCard data={vis} i={hover} width={width} />}
              <p data-export-ignore className="px-2 pt-1 text-label-12 text-gray-900">
                {zoomed
                  ? `Showing ${vis.typical ? "" : `${dayLabel(vis.times[0])} `}${clock(vis.times[0])} – ${vis.typical ? "" : `${dayLabel(vis.times[n - 1])} `}${clock(vis.times[n - 1] + vis.intervalMin * 60_000)} (${n} of ${fullN} intervals). Double-click to show all.`
                  : "Drag across the chart to zoom in · Ctrl + scroll to zoom · double-click to reset."}
              </p>
            </div>
          ) : (
            <MixTable data={data} />
          )}
          <ShareStrip data={vis} totalMwh={totalMwh} />
        </>
      )}
      <footer className="border-t border-gray-alpha-400 px-5 py-2 text-label-12 text-gray-900">
        Source: dispatch.csv · run {runId ?? "—"} · share = each source ÷ total supplied (generation + BESS discharge)
      </footer>
    </figure>
  );
}

type Data = {
    times: number[];
    intervalMin: number;
    sources: Source[];
    load: number[];
    charge: number[];
    shed: number[];
    hasShed: boolean;
    hasBess: boolean;
    supply: number[];
    soc: number[];
    energy: number;
    power: number;
    overnight?: number;
    initialSoc?: number;
    cyclic?: boolean;
    shedMwh: number;
    surplusMwh: number;
    chargeMwh: number;
    sourceMwh: number[];
    pltuNote: string;
    // Set for a statistical daily profile: shown instead of its placeholder date.
    typical: string | null;
};

function Facts({ data }: { data: Data }) {
  const items: [string, string][] = [];
  if (data.hasBess) {
    items.push(["BESS capacity", `${fmt(data.power)} MW / ${fmt(data.energy)} MWh`]);
    if (typeof data.overnight === "number") items.push(["Overnight cost", `$${fmt(data.overnight / 1000)}/kWh`]);
    if (typeof data.initialSoc === "number") items.push([data.cyclic ? "Initial SOC (cyclic)" : "Initial SOC", pct(100 * data.initialSoc)]);
    items.push(["BESS charged", `${fmt(data.chargeMwh)} MWh`]);
  } else items.push(["BESS", "not in this run"]);
  items.push(["Load shed", `${fmt(data.shedMwh)} MWh`], ["Surplus", `${fmt(data.surplusMwh)} MWh`]);
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1 px-5 pt-3 text-label-13">
      {items.map(([k, v]) => (
        <div key={k} className="flex gap-1.5">
          <dt className="text-gray-900">{k}</dt>
          <dd className="font-medium tabular-nums text-gray-1000">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Legend({ data, mode }: { data: Data; mode: "power" | "share" }) {
  const items = [
    ...data.sources.map((s) => ({ key: s.key, label: s.label, color: s.color, kind: "box" as const })),
    ...(mode === "power" && data.hasBess ? [{ key: "charge", label: "BESS charge (below zero)", color: C.bess, kind: "hatch" as const }] : []),
    ...(mode === "power" && data.hasShed ? [{ key: "shed", label: "Load shedding", color: C.shed, kind: "box" as const }] : []),
    ...(mode === "power" ? [{ key: "load", label: "Load", color: C.load, kind: "line" as const }] : []),
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 px-5 pt-2 pb-1">
      {items.map((it) => (
        <li key={it.key} className="flex items-center gap-2 text-label-12 text-gray-1000">
          <svg width="16" height="10" aria-hidden>
            {it.kind === "line" ? (
              <>
                <line x1="0" x2="16" y1="5" y2="5" stroke={it.color} strokeWidth={2} />
                <circle cx="8" cy="5" r="2.5" fill={it.color} />
              </>
            ) : (
              <rect width="16" height="10" rx="2" fill={it.color} opacity={it.kind === "hatch" ? CHARGE_OPACITY : 1} />
            )}
          </svg>
          {it.label}
        </li>
      ))}
    </ul>
  );
}

// The zoomed window of the selection; totals for the share strip follow the window.
function sliceData(d: Data, a: number, b: number): Data {
  if (a <= 0 && b >= d.times.length) return d;
  const s = <T,>(arr: T[]) => arr.slice(a, b);
  const sources = d.sources.map((src) => ({ ...src, values: s(src.values) }));
  const h = d.intervalMin / 60;
  return {
    ...d,
    times: s(d.times),
    sources,
    load: s(d.load),
    charge: s(d.charge),
    shed: s(d.shed),
    supply: s(d.supply),
    soc: s(d.soc),
    sourceMwh: sources.map((src) => src.values.reduce((acc, v) => acc + Math.max(0, v), 0) * h),
  };
}

function timeTicks(data: Data, singleDay: boolean) {
  const t0 = data.times[0];
  const span = data.times[data.times.length - 1] - t0;
  const hour = 3_600_000;
  // Up to two days in view: clock ticks every 1–12 h (and 15/30 min when zoomed far in).
  if (singleDay || span <= 48 * hour) {
    const stepMin = [15, 30, 60, 120, 180, 360, 720].find((m) => span / (m * 60_000) <= 12) ?? 720;
    const ticks: number[] = [];
    for (let i = 0; i < data.times.length; i++) {
      const d = new Date(data.times[i]);
      if ((d.getUTCHours() * 60 + d.getUTCMinutes()) % stepMin === 0) ticks.push(i);
    }
    return {
      ticks,
      label: (i: number) => (!singleDay && clock(data.times[i]) === "00:00" ? dayLabel(data.times[i]).slice(0, 6) : clock(data.times[i])),
    };
  }
  const days = Math.max(1, Math.round(span / (24 * hour)));
  const every = Math.max(1, Math.ceil(days / 8));
  const ticks: number[] = [];
  let lastDay = -1;
  for (let i = 0; i < data.times.length; i++) {
    const d = Math.floor((data.times[i] - t0) / (24 * hour));
    if (d !== lastDay && d % every === 0 && clock(data.times[i]) === "00:00") ticks.push(i);
    if (clock(data.times[i]) === "00:00") lastDay = d;
  }
  return { ticks, label: (i: number) => dayLabel(data.times[i]).slice(0, 6) };
}

function MixPanel({ data, mode, width, hover, singleDay }: { data: Data; mode: "power" | "share"; width: number; hover: number | null; singleDay: boolean }) {
  const height = 340;
  const n = data.times.length;
  const innerW = width - M.l - M.r;
  const innerH = height - M.t - M.b;
  const slot = innerW / n;
  const gap = n <= 200 ? Math.min(2, slot * 0.12) : 0;
  const bw = Math.max(0.5, slot - gap);
  const x = (i: number) => M.l + i * slot + gap / 2;
  const share = mode === "share";

  const stacked = data.sources.map((s) => (share ? s.values.map((v, i) => (data.supply[i] > 0 ? (100 * Math.max(0, v)) / data.supply[i] : 0)) : s.values.map((v) => Math.max(0, v))));
  const tops = data.times.map((_, i) => stacked.reduce((a, s) => a + s[i], 0));
  const hi = share ? 100 : Math.max(1, ...tops.map((t, i) => t + (data.hasShed ? data.shed[i] : 0)), ...data.load) * 1.08;
  const lo = share ? 0 : -Math.max(0, ...data.charge) * 1.1;
  // Round the axis out to whole ticks so the tallest and deepest bars keep visible headroom.
  const rough = niceTicks(lo, hi, 6);
  const step = rough.length > 1 ? rough[1] - rough[0] : hi - lo || 1;
  const y0 = share ? 0 : Math.floor(lo / step - 1e-9) * step;
  const y1 = share ? 100 : Math.ceil(hi / step + 1e-9) * step;
  const yTicks = niceTicks(y0, y1, Math.round((y1 - y0) / step)).filter((t) => t >= y0 - 1e-9 && t <= y1 + 1e-9);
  const sy = (v: number) => M.t + innerH - ((v - y0) / (y1 - y0 || 1)) * innerH;
  const { ticks, label } = timeTicks(data, singleDay);

  const cum = data.times.map(() => 0);
  const paths = stacked.map((vals, si) => {
    const below = [...cum];
    vals.forEach((v, i) => (cum[i] += v));
    return { key: data.sources[si].key, color: data.sources[si].color, d: barsPath(n, x, bw, (i) => sy(below[i]), (i) => sy(below[i] + vals[i])) };
  });

  return (
    <svg width={width} height={height} role="img" aria-label={share ? "Share of supplied energy per interval" : "Dispatch power per interval"} className="block">
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={M.l} x2={M.l + innerW} y1={sy(t)} y2={sy(t)} stroke={GRID} />
          <text x={M.l - 6} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={MUTED} className="tabular-nums">
            {fmt(t)}
          </text>
        </g>
      ))}
      {hover !== null && <rect x={M.l + hover * slot} y={M.t} width={slot} height={innerH} fill="#000" opacity={0.06} />}
      {paths.map((p) => (
        <path key={p.key} d={p.d} fill={p.color} />
      ))}
      {!share && data.hasBess && <path d={barsPath(n, x, bw, () => sy(0), (i) => sy(-data.charge[i]))} fill={C.bess} opacity={CHARGE_OPACITY} />}
      {!share && data.hasShed && (
        <path d={barsPath(n, (i) => x(i) + bw * 0.25, bw * 0.5, (i) => sy(tops[i]), (i) => sy(tops[i] + data.shed[i]))} fill={C.shed} />
      )}
      {!share && y0 < 0 && <line x1={M.l} x2={M.l + innerW} y1={sy(0)} y2={sy(0)} stroke="#444" />}
      {!share && (
        <>
          <polyline
            points={data.load.map((v, i) => `${x(i) + bw / 2},${sy(v)}`).join(" ")}
            fill="none"
            stroke="#ffffff"
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <polyline points={data.load.map((v, i) => `${x(i) + bw / 2},${sy(v)}`).join(" ")} fill="none" stroke={C.load} strokeWidth={2} strokeLinejoin="round" />
          {n <= 96 && data.load.map((v, i) => <circle key={i} cx={x(i) + bw / 2} cy={sy(v)} r={2.5} fill={C.load} stroke="#fff" strokeWidth={1} />)}
        </>
      )}
      <line x1={M.l} x2={M.l} y1={M.t} y2={M.t + innerH} stroke={FRAME} />
      <line x1={M.l} x2={M.l + innerW} y1={M.t + innerH} y2={M.t + innerH} stroke={FRAME} />
      {ticks.map((i) => (
        <text key={i} x={M.l + i * slot} y={M.t + innerH + 16} textAnchor="middle" fontSize={11} fill={MUTED} className="tabular-nums">
          {label(i)}
        </text>
      ))}
      <text transform={`translate(13 ${M.t + innerH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fill={MUTED}>
        {share ? "Share of supply [%]" : "Power [MW]"}
      </text>
    </svg>
  );
}

function SocPanel({ data, width, hover, singleDay }: { data: Data; width: number; hover: number | null; singleDay: boolean }) {
  const height = 150;
  const n = data.times.length;
  const innerW = width - M.l - M.r;
  const innerH = height - M.t - M.b;
  const slot = innerW / n;
  const cx = (i: number) => M.l + (i + 0.5) * slot;
  const socPct = data.soc.map((v) => (data.energy > 0 ? (100 * v) / data.energy : 0));
  const sy = (v: number) => M.t + innerH - (v / 100) * innerH;
  const line = socPct.map((v, i) => `${cx(i)},${sy(v)}`).join(" ");
  const { ticks, label } = timeTicks(data, singleDay);
  return (
    <div>
      <p className="px-2 pt-2 text-label-12 font-medium text-gray-1000">
        BESS state of charge · % of {fmt(data.energy)} MWh
      </p>
      <svg width={width} height={height} role="img" aria-label="BESS state of charge" className="block">
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line x1={M.l} x2={M.l + innerW} y1={sy(t)} y2={sy(t)} stroke={GRID} />
            <text x={M.l - 6} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={MUTED}>
              {t}
            </text>
          </g>
        ))}
        {hover !== null && <rect x={M.l + hover * slot} y={M.t} width={slot} height={innerH} fill="#000" opacity={0.06} />}
        <polygon points={`${cx(0)},${sy(0)} ${line} ${cx(n - 1)},${sy(0)}`} fill={C.bess} opacity={0.15} />
        <polyline points={line} fill="none" stroke={C.bess} strokeWidth={2} strokeLinejoin="round" />
        {hover !== null && <circle cx={cx(hover)} cy={sy(socPct[hover])} r={4} fill={C.bess} stroke="#fff" strokeWidth={2} />}
        <line x1={M.l} x2={M.l} y1={M.t} y2={M.t + innerH} stroke={FRAME} />
        <line x1={M.l} x2={M.l + innerW} y1={M.t + innerH} y2={M.t + innerH} stroke={FRAME} />
        {ticks.map((i) => (
          <text key={i} x={M.l + i * slot} y={M.t + innerH + 16} textAnchor="middle" fontSize={11} fill={MUTED}>
            {label(i)}
          </text>
        ))}
        <text transform={`translate(13 ${M.t + innerH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fill={MUTED}>
          SOC [%]
        </text>
      </svg>
    </div>
  );
}

function HoverCard({ data, i, width }: { data: Data; i: number; width: number }) {
  const left = M.l + 8 + ((i + 0.5) / data.times.length) * (width - 16 - M.l - M.r);
  const flip = left > width / 2;
  const supply = data.supply[i];
  return (
    <div
      className="pointer-events-none absolute top-2 z-10 min-w-60 rounded-md bg-background-100 px-3 py-2 shadow-menu"
      style={flip ? { right: width - left + 14 } : { left: left + 14 }}
    >
      <p className="mb-1 text-label-12 text-gray-900">
        {data.typical ? "" : `${dayLabel(data.times[i])} · `}
        {clock(data.times[i])}–{clock(data.times[i] + data.intervalMin * 60_000)}
      </p>
      <table className="w-full text-label-12 tabular-nums">
        <tbody>
          <tr>
            <td className="pr-3 text-gray-900">Load</td>
            <td className="text-right text-gray-1000">{fmt(data.load[i])} MW</td>
            <td />
          </tr>
          {data.sources.map((s) => (
            <tr key={s.key}>
              <td className="pr-3 text-gray-900">
                <span className="mr-1.5 inline-block size-2 rounded-[2px] align-middle" style={{ background: s.color }} />
                {s.label}
              </td>
              <td className="text-right text-gray-1000">{fmt(s.values[i])} MW</td>
              <td className="pl-3 text-right text-gray-900">{supply > 0 ? pct((100 * Math.max(0, s.values[i])) / supply) : "—"}</td>
            </tr>
          ))}
          {data.hasBess && (
            <>
              <tr>
                <td className="pr-3 text-gray-900">BESS charge</td>
                <td className="text-right text-gray-1000">{fmt(data.charge[i])} MW</td>
                <td />
              </tr>
              <tr>
                <td className="pr-3 text-gray-900">SOC</td>
                <td className="text-right text-gray-1000">{fmt(data.soc[i])} MWh</td>
                <td className="pl-3 text-right text-gray-900">{data.energy > 0 ? pct((100 * data.soc[i]) / data.energy) : "—"}</td>
              </tr>
            </>
          )}
          {data.hasShed && (
            <tr>
              <td className="pr-3 text-gray-900">Load shed</td>
              <td className="text-right text-gray-1000">{fmt(data.shed[i])} MW</td>
              <td />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// Energy over the selected window, each source's share of everything supplied.
function ShareStrip({ data, totalMwh }: { data: Data; totalMwh: number }) {
  return (
    <section aria-label="Energy share over the selection" className="border-t border-gray-alpha-400 px-5 py-4">
      <p className="mb-2 text-label-13 font-medium text-gray-1000">Energy supplied over this selection · {fmt(totalMwh)} MWh</p>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-sm">
        {data.sources.map((s, i) =>
          data.sourceMwh[i] > 0 ? (
            <div key={s.key} title={`${s.label}: ${fmt(data.sourceMwh[i])} MWh`} style={{ width: `${(100 * data.sourceMwh[i]) / (totalMwh || 1)}%`, background: s.color }} />
          ) : null,
        )}
      </div>
      <table className="mt-3 w-full max-w-xl text-label-13 tabular-nums">
        <tbody>
          {data.sources.map((s, i) => (
            <tr key={s.key} className="border-t border-gray-alpha-400 first:border-t-0">
              <td className="py-1 pr-3">
                <span className="mr-2 inline-block size-2.5 rounded-[2px] align-middle" style={{ background: s.color }} />
                {s.label}
              </td>
              <td className="py-1 text-right">{fmt(data.sourceMwh[i])} MWh</td>
              <td className="w-24 py-1 text-right text-gray-900">{totalMwh > 0 ? pct((100 * data.sourceMwh[i]) / totalMwh) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function MixTable({ data }: { data: Data }) {
  return (
    <div className="max-h-[520px] overflow-auto">
      <table className="w-full min-w-[720px] border-collapse text-label-13 tabular-nums">
        <thead className="sticky top-0 bg-background-200 text-gray-900">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Time</th>
            <th className="px-3 py-2 text-right font-medium">Load [MW]</th>
            {data.sources.map((s) => (
              <th key={s.key} className="px-3 py-2 text-right font-medium">
                {s.label} [MW · %]
              </th>
            ))}
            {data.hasBess && <th className="px-3 py-2 text-right font-medium">BESS charge [MW]</th>}
            {data.hasBess && <th className="px-3 py-2 text-right font-medium">SOC [%]</th>}
          </tr>
        </thead>
        <tbody>
          {data.times.map((t, i) => (
            <tr key={t} className="border-t border-gray-alpha-400 hover:bg-gray-100">
              <td className="px-3 py-1.5">
                {data.typical ? clock(t) : `${dayLabel(t)} ${clock(t)}`}
              </td>
              <td className="px-3 py-1.5 text-right">{fmt(data.load[i])}</td>
              {data.sources.map((s) => (
                <td key={s.key} className="px-3 py-1.5 text-right">
                  {fmt(s.values[i])}
                  <span className="ml-1.5 text-gray-900">{data.supply[i] > 0 ? pct((100 * Math.max(0, s.values[i])) / data.supply[i]) : "—"}</span>
                </td>
              ))}
              {data.hasBess && <td className="px-3 py-1.5 text-right">{fmt(data.charge[i])}</td>}
              {data.hasBess && <td className="px-3 py-1.5 text-right">{data.energy > 0 ? fmt((100 * data.soc[i]) / data.energy) : "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
