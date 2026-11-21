"use client";

import { fmt } from "@/lib/model";

// HOMER-style curve preview for one generator: marginal cost against output, the
// marginal cost points as dots, and the Pmin–Pmax operating range shaded.
// `curve` is the cost the model will use; null where it is not defined yet.

const W = 520;
const H = 280;
const PAD = { l: 56, r: 16, t: 14, b: 44 };

function niceStep(span: number, target = 5) {
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n >= 5 ? 10 : n >= 2 ? 5 : n >= 1 ? 2 : 1) * mag;
}

function ticks(lo: number, hi: number) {
  const step = niceStep(hi - lo || 1);
  const out: number[] = [];
  // From the tick at or below lo to the tick at or above hi, so the data always fits.
  const end = Math.ceil(hi / step - 1e-9) * step;
  for (let v = Math.floor(lo / step + 1e-9) * step; v <= end + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

export function CostCurveChart({
  pMin,
  pMax,
  points,
  curve,
  emptyText,
}: {
  pMin: number | null;
  pMax: number | null;
  points: { x: number; y: number }[];
  curve: ((p: number) => number) | null;
  emptyText: string;
}) {
  const xMaxData = Math.max(pMax ?? 0, ...points.map((p) => p.x));
  if (!(xMaxData > 0)) {
    return <ChartFrame><p className="grid h-full place-items-center px-6 text-center text-copy-13 text-gray-900">{emptyText}</p></ChartFrame>;
  }
  const xTicks = ticks(0, xMaxData);
  const xHi = xTicks[xTicks.length - 1];

  const samples = curve ? Array.from({ length: 81 }, (_, i) => (xHi * i) / 80).map((x) => ({ x, y: curve(x) })) : [];
  const ys = [...points.map((p) => p.y), ...samples.map((s) => s.y)].filter(Number.isFinite);
  if (!ys.length) {
    return <ChartFrame><p className="grid h-full place-items-center px-6 text-center text-copy-13 text-gray-900">{emptyText}</p></ChartFrame>;
  }
  const yTicks = ticks(Math.min(0, ...ys), Math.max(...ys) * 1.05 || 1);
  const yLo = yTicks[0];
  const yHi = yTicks[yTicks.length - 1];

  const sx = (x: number) => PAD.l + ((W - PAD.l - PAD.r) * x) / xHi;
  const sy = (y: number) => H - PAD.b - ((H - PAD.t - PAD.b) * (y - yLo)) / (yHi - yLo || 1);
  const band = typeof pMin === "number" && typeof pMax === "number" && pMax > pMin ? [pMin, pMax] : null;
  const path = samples
    .filter((s) => Number.isFinite(s.y))
    .map((s, i) => `${i ? "L" : "M"}${sx(s.x).toFixed(1)},${sy(s.y).toFixed(1)}`)
    .join("");

  return (
    <ChartFrame>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Marginal cost against output power">
        {band && (
          <rect x={sx(band[0])} y={PAD.t} width={sx(band[1]) - sx(band[0])} height={H - PAD.t - PAD.b} className="fill-blue-700/12">
            <title>{`Operating range ${fmt(band[0])}–${fmt(band[1])} MW`}</title>
          </rect>
        )}
        {yTicks.map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} className="stroke-gray-alpha-400" strokeWidth={1} />
            <text x={PAD.l - 8} y={sy(v)} dy="0.32em" textAnchor="end" className="fill-gray-900 text-[11px] tabular-nums">
              {fmt(v)}
            </text>
          </g>
        ))}
        {xTicks.map((v) => (
          <text key={`x${v}`} x={sx(v)} y={H - PAD.b + 16} textAnchor="middle" className="fill-gray-900 text-[11px] tabular-nums">
            {fmt(v)}
          </text>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} className="stroke-gray-500" strokeWidth={1} />
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle" className="fill-gray-900 text-[12px]">
          Output power (MW)
        </text>
        <text transform={`translate(14 ${(PAD.t + H - PAD.b) / 2}) rotate(-90)`} textAnchor="middle" className="fill-gray-900 text-[12px]">
          Marginal cost ($/MWh)
        </text>
        {path && <path d={path} fill="none" className="stroke-blue-700" strokeWidth={2} strokeLinejoin="round" />}
        {points.map((p, i) => (
          <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3.5} className="fill-gray-1000 stroke-background-100" strokeWidth={1.5}>
            <title>{`${fmt(p.x)} MW · ${fmt(p.y)} $/MWh`}</title>
          </circle>
        ))}
      </svg>
    </ChartFrame>
  );
}

function ChartFrame({ children }: { children: React.ReactNode }) {
  return <div className="aspect-[52/28] w-full rounded-sm bg-background-100 shadow-border">{children}</div>;
}
