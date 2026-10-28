"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { ImageDown, LineChart, Table2 } from "lucide-react";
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
};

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
}: Props) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hover, setHover] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const figureRef = useRef<HTMLElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const width = useWidth(wrapRef, !empty && view === "chart");

  const innerW = Math.max(0, width - M.l - M.r);
  const innerH = plotHeight - M.t - M.b;
  const x0 = x[0];
  const x1 = x[x.length - 1];
  const sx = (v: number) => M.l + ((v - x0) / (x1 - x0 || 1)) * innerW;
  const xTicks = useMemo(
    () => niceTicks(x0, x1, Math.max(4, Math.floor(innerW / 60))).filter((t) => t >= x0 && t <= x1),
    [x0, x1, innerW],
  );

  function indexAt(clientX: number) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || innerW <= 0) return null;
    const v = x0 + ((clientX - rect.left - M.l) / innerW) * (x1 - x0);
    if (v < x0 - 0.5 || v > x1 + 0.5) return null;
    let best = 0;
    x.forEach((xv, i) => {
      if (Math.abs(xv - v) < Math.abs(x[best] - v)) best = i;
    });
    return best;
  }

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
          onPointerMove={(e) => setHover(indexAt(e.clientX))}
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
                  />
                )}
              </div>
              <Legend series={plot.series} />
            </div>
          ))}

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
}) {
  const values = plot.series.flatMap((s) => s.values);
  const lo = Math.min(plot.yMin ?? Infinity, ...values);
  const hi = Math.max(plot.yMax ?? -Infinity, ...values);
  const yTicks = niceTicks(lo, hi === lo ? lo + 1 : hi, 5);
  const y0 = yTicks[0];
  const y1 = yTicks[yTicks.length - 1];
  const sy = (v: number) => M.t + innerH - ((v - y0) / (y1 - y0 || 1)) * innerH;
  const labels = directLabels(plot.series, sy, M.t, M.t + innerH);

  return (
    <svg width={width} height={height} role="img" aria-label={`${plot.title} versus ${xLabel}`}>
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

      {plot.series.map((s) => (
        <polyline
          key={s.key}
          points={s.values.map((v, i) => `${sx(x[i])},${sy(v)}`).join(" ")}
          fill="none"
          stroke={s.color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={s.dashed ? "6 4" : undefined}
        />
      ))}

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
