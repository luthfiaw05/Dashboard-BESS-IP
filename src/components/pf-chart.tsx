"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { ImageDown, LineChart, RotateCcw, Table2, ZoomIn, ZoomOut } from "lucide-react";
import { fmt } from "@/lib/model";

/*
 * Line chart styled after DIgSILENT PowerFactory plots: framed plot area,
 * dotted grid, inward ticks, "[unit]" axis titles, stacked subplots sharing
 * the x-axis, legend under each subplot and a title block footer.
 */

export type Series = {
  key: string;
  label: string;
  color: string;
  values: number[];
  dashed?: boolean;
};

export type Plot = {
  title: string;
  unit: string;
  series: Series[];
  yMin?: number;
  yMax?: number;
};

type Props = {
  title: string;
  description?: string;
  x: number[];
  xLabel: string;
  xUnit: string;
  plots: Plot[];
  plotHeight?: number;
  titleBlock: { middle: string; right: string };
  // When set, the chart has no data yet: frames and legends render with this message.
  empty?: React.ReactNode;
  // Zoom on the x-axis: drag to select a range, Ctrl + scroll, or the +/− buttons.
  zoomable?: boolean;
};

type Range = [number, number];

// Chart-series palette, validated for CVD separation on white (see dataviz skill).
export const SERIES = {
  blue: "#2a78d6",
  orange: "#eb6834",
  aqua: "#1baf7a",
  ink: "#171717",
  blueLight: "#86b6ef",
  blueDark: "#104281",
};

// Categorical order validated for adjacent CVD separation (dataviz reference palette).
export const CATEGORICAL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];

const M = { l: 64, r: 112, t: 10, b: 34 };
// Direct labels at the line ends must fit in the right margin (11px text ≈ 6.3px per character).
const LABEL_CHARS = Math.floor((M.r - 19) / 6.3);
const fitLabel = (s: string) => (s.length > LABEL_CHARS ? `${s.slice(0, LABEL_CHARS - 1)}…` : s);
const GRID = "#c9c9c9";
const FRAME = "#171717";
const MUTED = "#666666";

export function PfChart({
  title,
  description,
  x,
  xLabel,
  xUnit,
  plots,
  plotHeight = 240,
  titleBlock,
  empty,
  zoomable = false,
}: Props) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hover, setHover] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const figureRef = useRef<HTMLElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const width = useWidth(wrapRef, !empty && view === "chart");

  const innerW = Math.max(0, width - M.l - M.r);
  const innerH = plotHeight - M.t - M.b;
  const fullX0 = x[0];
  const fullX1 = x[x.length - 1];
  // Zoomed x-range; reset whenever the data's span changes (new file, mode, period).
  const [zoom, setZoom] = useState<{ key: string; range: Range } | null>(null);
  const dataKey = `${x.length}:${fullX0}:${fullX1}`;
  const range = zoom && zoom.key === dataKey ? zoom.range : null;
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const x0 = range ? range[0] : fullX0;
  const x1 = range ? range[1] : fullX1;
  const sx = (v: number) => M.l + ((v - x0) / (x1 - x0 || 1)) * innerW;
  const xTicks = useMemo(
    () => niceTicks(x0, x1, Math.max(4, Math.floor(innerW / 60))).filter((t) => t >= x0 && t <= x1),
    [x0, x1, innerW],
  );

  // Visible index window (one point beyond each edge so lines reach the frame).
  const [i0, i1] = useMemo(() => {
    if (!x.length) return [0, -1];
    const lo = Math.max(0, lowerBound(x, x0) - 1);
    const hi = Math.min(x.length - 1, lowerBound(x, x1));
    return [lo, hi];
  }, [x, x0, x1]);

  function valueAt(clientX: number) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || innerW <= 0) return null;
    return x0 + ((clientX - rect.left - M.l) / innerW) * (x1 - x0);
  }

  function indexAt(clientX: number) {
    const v = valueAt(clientX);
    if (v === null || v < x0 - 0.5 || v > x1 + 0.5) return null;
    const i = Math.min(x.length - 1, Math.max(0, lowerBound(x, v)));
    return i > 0 && Math.abs(x[i - 1] - v) < Math.abs(x[i] - v) ? i - 1 : i;
  }

  function setRange(a: number, b: number) {
    const span = fullX1 - fullX0;
    // Smallest window: about 4 data steps.
    const minSpan = x.length > 1 ? (4 * span) / (x.length - 1) : span;
    let lo = Math.min(a, b);
    let hi = Math.max(a, b);
    if (hi - lo < minSpan) {
      const mid = (lo + hi) / 2;
      lo = mid - minSpan / 2;
      hi = mid + minSpan / 2;
    }
    if (lo < fullX0) [lo, hi] = [fullX0, Math.min(fullX1, hi + (fullX0 - lo))];
    if (hi > fullX1) [lo, hi] = [Math.max(fullX0, lo - (hi - fullX1)), fullX1];
    setZoom(hi - lo >= span * 0.999 ? null : { key: dataKey, range: [lo, hi] });
  }

  function zoomBy(factor: number, center = (x0 + x1) / 2) {
    setRange(center - (center - x0) * factor, center + (x1 - center) * factor);
  }

  // Ctrl + scroll zooms around the cursor (plain scroll keeps scrolling the page).
  const zoomRef = useRef(zoomBy);
  const valueRef = useRef(valueAt);
  useEffect(() => {
    zoomRef.current = zoomBy;
    valueRef.current = valueAt;
  });
  useEffect(() => {
    const el = wrapRef.current;
    if (!zoomable || !el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const v = valueRef.current(e.clientX);
      zoomRef.current(e.deltaY < 0 ? 0.7 : 1 / 0.7, v ?? undefined);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomable, view, empty]);

  const allSeries = plots.flatMap((p, pi) => p.series.map((s) => ({ ...s, key: `${pi}:${s.key}`, unit: p.unit })));

  // Save the figure as shown (title, plots or table, legend, footer) as a 2× PNG;
  // the on-screen controls are left out of the image.
  async function exportPng() {
    if (!figureRef.current) return;
    setExporting(true);
    try {
      const url = await toPng(figureRef.current, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        filter: (node) => !(node instanceof HTMLElement && node.dataset.exportIgnore !== undefined),
      });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
      const name = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}_${stamp}.png`;
      Object.assign(document.createElement("a"), { href: url, download: name }).click();
    } finally {
      setExporting(false);
    }
  }

  return (
    <figure ref={figureRef} className="overflow-hidden rounded-md border border-gray-alpha-400 bg-background-100">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-alpha-400 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-heading-16">{title}</h2>
          {description && <p className="mt-0.5 text-copy-13 text-gray-900">{description}</p>}
        </div>
        <div data-export-ignore className={`flex items-center gap-2 ${empty ? "hidden" : ""}`}>
          {zoomable && view === "chart" && (
            <div role="group" aria-label="Zoom" className="flex items-center rounded-md shadow-border">
              <ZoomButton title="Zoom in" onClick={() => zoomBy(0.5)}>
                <ZoomIn size={14} aria-hidden />
              </ZoomButton>
              <ZoomButton title="Zoom out" onClick={() => zoomBy(2)} disabled={!range}>
                <ZoomOut size={14} aria-hidden />
              </ZoomButton>
              <ZoomButton title="Show the whole range" onClick={() => setZoom(null)} disabled={!range}>
                <RotateCcw size={14} aria-hidden />
              </ZoomButton>
            </div>
          )}
          <button
            type="button"
            onClick={exportPng}
            disabled={exporting}
            title="Download this chart as a PNG image"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-label-13 text-gray-900 shadow-border transition-colors hover:bg-gray-100 hover:text-gray-1000 disabled:cursor-wait disabled:opacity-60"
          >
            <ImageDown size={14} aria-hidden />
            {exporting ? "Exporting…" : "PNG"}
          </button>
          <div role="group" aria-label="View" className="flex rounded-md bg-gray-100 p-0.5">
            <ViewButton active={view === "chart"} onClick={() => setView("chart")} icon={<LineChart size={14} />}>
              Chart
            </ViewButton>
            <ViewButton active={view === "table"} onClick={() => setView("table")} icon={<Table2 size={14} />}>
              Table
            </ViewButton>
          </div>
        </div>
      </header>

      {empty ? (
        <div className="px-1 pt-3">
          {plots.map((plot) => (
            <div key={plot.title} className="pb-3">
              <p className="px-4 text-label-12 font-medium text-gray-1000">{plot.title}</p>
              <div className="relative" style={{ height: plotHeight }}>
                <span
                  className="absolute text-[11px] text-[#444444]"
                  style={{ left: 14, top: "50%", transform: "translate(-50%, -50%) rotate(-90deg)" }}
                >
                  [{plot.unit}]
                </span>
                <div
                  className="absolute flex items-center justify-center border border-gray-1000 bg-[repeating-linear-gradient(0deg,transparent_0,transparent_39px,#e6e6e6_39px,#e6e6e6_40px)] px-4 text-center text-copy-13 text-gray-900"
                  style={{ left: M.l, right: M.r, top: M.t, bottom: M.b }}
                >
                  <span className="rounded-sm bg-background-100 px-3 py-1.5">{empty}</span>
                </div>
                <span className="absolute text-[11px] text-[#444444]" style={{ right: M.r, bottom: 4 }}>
                  {xLabel} [{xUnit}]
                </span>
              </div>
              <Legend series={plot.series} />
            </div>
          ))}
        </div>
      ) : view === "chart" ? (
        <div
          ref={wrapRef}
          className="relative px-1 pt-3 outline-none"
          tabIndex={0}
          aria-label={`${title}. Use the left/right arrow keys to read values.`}
          style={zoomable ? { cursor: "crosshair", touchAction: "pan-y" } : undefined}
          onPointerDown={(e) => {
            if (!zoomable || e.button !== 0) return;
            const v = valueAt(e.clientX);
            if (v === null || v < x0 || v > x1) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag({ from: v, to: v });
          }}
          onPointerMove={(e) => {
            if (drag) {
              const v = valueAt(e.clientX);
              if (v !== null) setDrag({ ...drag, to: Math.min(x1, Math.max(x0, v)) });
            }
            setHover(indexAt(e.clientX));
          }}
          onPointerUp={() => {
            if (!drag) return;
            // A drag wider than ~6 px selects a range; a plain click does nothing.
            if (Math.abs(sx(drag.to) - sx(drag.from)) > 6) setRange(drag.from, drag.to);
            setDrag(null);
          }}
          onPointerCancel={() => setDrag(null)}
          onDoubleClick={() => zoomable && setZoom(null)}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover((h) => h ?? x.length - 1)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setHover((h) => Math.min(x.length - 1, (h ?? -1) + 1));
            if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? x.length) - 1));
          }}
        >
          {plots.map((plot) => (
            <div key={plot.title} className="pb-3">
              <div className="flex items-baseline justify-between px-4 text-label-12 text-gray-900">
                <span className="font-medium text-gray-1000">{plot.title}</span>
              </div>
              <div style={{ height: plotHeight }}>
                {width > 0 && (
                  <PlotSvg
                    plot={plot}
                    x={x}
                    width={width}
                    height={plotHeight}
                    innerW={innerW}
                    innerH={innerH}
                    sx={sx}
                    xTicks={xTicks}
                    xLabel={xLabel}
                    xUnit={xUnit}
                    hover={hover}
                    i0={i0}
                    i1={i1}
                    selection={drag ? [sx(drag.from), sx(drag.to)] : null}
                  />
                )}
              </div>
              <Legend series={plot.series} />
            </div>
          ))}
          {zoomable && (
            <p data-export-ignore className="px-4 pb-2 text-label-12 text-gray-900">
              {range
                ? `Showing ${fmt(x0)}–${fmt(x1)} ${xUnit} of ${fmt(fullX0)}–${fmt(fullX1)} ${xUnit}. Double-click to show all.`
                : "Drag across the chart to zoom in · Ctrl + scroll to zoom · double-click to reset."}
            </p>
          )}

          {hover !== null && width > 0 && (
            <Tooltip
              left={sx(x[hover])}
              width={width}
              heading={`${xLabel} = ${fmt(x[hover])} ${xUnit}`}
              rows={allSeries.map((s) => ({
                key: s.key,
                label: s.label,
                color: s.color,
                value: `${fmt(s.values[hover])} ${s.unit}`,
              }))}
            />
          )}
        </div>
      ) : (
        <DataTable x={x} xLabel={`${xLabel} [${xUnit}]`} series={allSeries} />
      )}

      <footer className="grid grid-cols-1 border-t border-gray-1000/80 text-[11px] leading-4 text-gray-900 sm:grid-cols-[1.5fr_1fr]">
        <span className="border-gray-1000/80 px-3 py-1.5 sm:border-r">{titleBlock.middle}</span>
        <span className="px-3 py-1.5">{titleBlock.right}</span>
      </footer>
    </figure>
  );
}

function PlotSvg({
  plot,
  x,
  width,
  height,
  innerW,
  innerH,
  sx,
  xTicks,
  xLabel,
  xUnit,
  hover,
  i0 = 0,
  i1 = x.length - 1,
  selection = null,
}: {
  plot: Plot;
  x: number[];
  width: number;
  height: number;
  innerW: number;
  innerH: number;
  sx: (v: number) => number;
  xTicks: number[];
  xLabel: string;
  xUnit: string;
  hover: number | null;
  i0?: number;
  i1?: number;
  selection?: [number, number] | null;
}) {
  // y-range of the visible part only, so a zoomed window fills the plot height.
  let lo = plot.yMin ?? Infinity;
  let hi = plot.yMax ?? -Infinity;
  for (const s of plot.series)
    for (let i = i0; i <= i1; i++) {
      const v = s.values[i];
      if (Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) [lo, hi] = [0, 1];
  const yTicks = niceTicks(lo, hi === lo ? lo + 1 : hi, 5);
  const y0 = yTicks[0];
  const y1 = yTicks[yTicks.length - 1];
  const sy = (v: number) => M.t + innerH - ((v - y0) / (y1 - y0 || 1)) * innerH;
  const visible = plot.series.map((s) => ({ ...s, values: s.values.slice(i0, i1 + 1) }));
  const labels = directLabels(visible, sy, M.t, M.t + innerH);
  const clipId = useId();

  return (
    <svg width={width} height={height} role="img" aria-label={`${plot.title} versus ${xLabel}`}>
      <defs>
        <clipPath id={clipId}>
          <rect x={M.l} y={M.t} width={innerW} height={innerH} />
        </clipPath>
      </defs>
      <rect x={M.l} y={M.t} width={innerW} height={innerH} fill="#ffffff" />

      {yTicks.map((t) => (
        <g key={`y${t}`}>
          <line x1={M.l} x2={M.l + innerW} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeDasharray="1 3" />
          <line x1={M.l} x2={M.l + 5} y1={sy(t)} y2={sy(t)} stroke={FRAME} />
          <text x={M.l - 6} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={MUTED} className="tabular-nums">
            {fmt(t)}
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <g key={`x${t}`}>
          <line x1={sx(t)} x2={sx(t)} y1={M.t} y2={M.t + innerH} stroke={GRID} strokeDasharray="1 3" />
          <line x1={sx(t)} x2={sx(t)} y1={M.t + innerH} y2={M.t + innerH - 5} stroke={FRAME} />
          <text x={sx(t)} y={M.t + innerH + 14} textAnchor="middle" fontSize={11} fill={MUTED} className="tabular-nums">
            {fmt(t)}
          </text>
        </g>
      ))}

      {y0 < 0 && y1 > 0 && (
        <line x1={M.l} x2={M.l + innerW} y1={sy(0)} y2={sy(0)} stroke="#8f8f8f" />
      )}

      <g clipPath={`url(#${clipId})`}>
        {plot.series.map((s) => (
          <polyline
            key={s.key}
            points={linePoints(x, s.values, i0, i1, sx, sy)}
            fill="none"
            stroke={s.color}
            strokeWidth={i1 - i0 > innerW ? 1.25 : 2}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={s.dashed ? "6 4" : undefined}
          />
        ))}
      </g>

      {selection && (
        <rect
          x={Math.min(...selection)}
          y={M.t}
          width={Math.abs(selection[1] - selection[0])}
          height={innerH}
          fill="#2a78d6"
          fillOpacity={0.12}
          stroke="#2a78d6"
          strokeDasharray="3 2"
          pointerEvents="none"
        />
      )}

      <rect x={M.l} y={M.t} width={innerW} height={innerH} fill="none" stroke={FRAME} />

      {labels.map((l) => (
        <g key={l.key}>
          <line x1={M.l + innerW + 4} x2={M.l + innerW + 12} y1={l.y} y2={l.y} stroke={l.color} strokeWidth={2} />
          <text x={M.l + innerW + 15} y={l.y} dy="0.32em" fontSize={11} fill="#444444">
            <title>{l.label}</title>
            {fitLabel(l.label)}
          </text>
        </g>
      ))}

      {hover !== null && (
        <g pointerEvents="none">
          <line x1={sx(x[hover])} x2={sx(x[hover])} y1={M.t} y2={M.t + innerH} stroke="#171717" strokeWidth={1} />
          {plot.series.map((s) => (
            <circle
              key={s.key}
              cx={sx(x[hover])}
              cy={sy(s.values[hover])}
              r={4}
              fill={s.color}
              stroke="#ffffff"
              strokeWidth={2}
            />
          ))}
        </g>
      )}

      <text
        transform={`translate(14 ${M.t + innerH / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={11}
        fill="#444444"
      >
        [{plot.unit}]
      </text>
      <text x={M.l + innerW} y={height - 4} textAnchor="end" fontSize={11} fill="#444444">
        {xLabel} [{xUnit}]
      </text>
    </svg>
  );
}

// First index with x[i] >= v (x is ascending).
function lowerBound(x: number[], v: number) {
  let lo = 0;
  let hi = x.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (x[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Polyline points for x[i0..i1]. With more points than pixels, each pixel column keeps its
// first, min, max and last value (M4), so peaks and dips stay visible at any zoom level.
function linePoints(
  x: number[],
  values: number[],
  i0: number,
  i1: number,
  sx: (v: number) => number,
  sy: (v: number) => number,
) {
  const out: string[] = [];
  const push = (i: number) => Number.isFinite(values[i]) && out.push(`${sx(x[i]).toFixed(1)},${sy(values[i]).toFixed(1)}`);
  if (i1 < i0) return "";
  const width = sx(x[i1]) - sx(x[i0]);
  if (i1 - i0 < width * 4) {
    for (let i = i0; i <= i1; i++) push(i);
    return out.join(" ");
  }
  let col = Math.floor(sx(x[i0]));
  let first = i0;
  let last = i0;
  let min = i0;
  let max = i0;
  const flush = () => {
    const picks = [first, min, max, last].filter((v, k, a) => a.indexOf(v) === k).sort((a, b) => a - b);
    picks.forEach(push);
  };
  for (let i = i0; i <= i1; i++) {
    const c = Math.floor(sx(x[i]));
    if (c !== col) {
      flush();
      col = c;
      first = min = max = i;
    }
    last = i;
    if (values[i] < values[min]) min = i;
    if (values[i] > values[max]) max = i;
  }
  flush();
  return out.join(" ");
}

function ZoomButton({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-gray-900 transition-colors first:rounded-l-md last:rounded-r-md hover:bg-gray-100 hover:text-gray-1000 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 px-4 pt-1">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-2 text-label-12 text-gray-900">
          <svg width="20" height="8" aria-hidden>
            <line
              x1="1"
              x2="19"
              y1="4"
              y2="4"
              stroke={s.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={s.dashed ? "5 3" : undefined}
            />
          </svg>
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function Tooltip({
  left,
  width,
  heading,
  rows,
}: {
  left: number;
  width: number;
  heading: string;
  rows: { key: string; label: string; color: string; value: string }[];
}) {
  const flip = left > width / 2;
  return (
    <div
      className="pointer-events-none absolute top-8 z-10 min-w-44 rounded-md bg-background-100 px-3 py-2 shadow-menu"
      style={flip ? { right: width - left + 12 } : { left: left + 12 }}
    >
      <p className="mb-1 text-label-12 text-gray-900">{heading}</p>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-4 text-label-12">
            <span className="flex items-center gap-1.5 text-gray-900">
              <span className="inline-block h-0.5 w-3 rounded-full" style={{ background: r.color }} />
              {r.label}
            </span>
            <span className="tabular-nums text-gray-1000">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DataTable({
  x,
  xLabel,
  series,
}: {
  x: number[];
  xLabel: string;
  series: (Series & { unit: string })[];
}) {
  return (
    <div className="max-h-[480px] overflow-auto">
      <table className="w-full min-w-[480px] border-collapse text-label-13">
        <thead className="sticky top-0 bg-background-200">
          <tr>
            <th className="px-4 py-2 text-left text-heading-14 text-gray-900">{xLabel}</th>
            {series.map((s) => (
              <th key={s.key} className="px-4 py-2 text-right text-heading-14 text-gray-900">
                {s.label} [{s.unit}]
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {x.map((xv, i) => (
            <tr key={xv} className="border-t border-gray-alpha-400 hover:bg-gray-100">
              <td className="px-4 py-1.5 tabular-nums">{fmt(xv)}</td>
              {series.map((s) => (
                <td key={s.key} className="px-4 py-1.5 text-right tabular-nums">
                  {fmt(s.values[i])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ViewButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-button-14 transition-colors duration-150 ${
        active ? "bg-background-100 text-gray-1000 shadow-border" : "text-gray-900 hover:text-gray-1000"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

// Labels at the line ends, nudged apart so they never overlap.
function directLabels(series: Series[], sy: (v: number) => number, top: number, bottom: number) {
  const items = series
    .map((s) => ({ key: s.key, label: s.label, color: s.color, y: sy(s.values[s.values.length - 1]) }))
    .sort((a, b) => a.y - b.y);
  const gap = 13;
  for (let i = 1; i < items.length; i++) {
    items[i].y = Math.max(items[i].y, items[i - 1].y + gap);
  }
  const overflow = items.length ? items[items.length - 1].y - bottom : 0;
  if (overflow > 0) items.forEach((it) => (it.y -= overflow));
  items.forEach((it) => (it.y = Math.max(it.y, top + 4)));
  return items;
}

function niceTicks(lo: number, hi: number, count: number) {
  const span = hi - lo || 1;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? 10 * mag;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

// `mounted` changes whenever the measured element is (re)created: the chart area only
// exists once data is there and while the Chart view is shown.
function useWidth(ref: React.RefObject<HTMLElement | null>, mounted: unknown) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, mounted]);
  return w;
}
