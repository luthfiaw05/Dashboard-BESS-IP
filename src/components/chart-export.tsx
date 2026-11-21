"use client";

import { useEffect, useRef, useState } from "react";
import { toJpeg, toPng, toSvg } from "html-to-image";
import { Check, ChevronDown, ImageDown } from "lucide-react";

// Export a chart figure as shown (title, chart or table, legend, footer) in the format the
// user picks. Elements marked data-export-ignore (on-screen controls) are left out.

export type ImageFormat = "png" | "svg" | "jpg";

const FORMATS: { value: ImageFormat; label: string; hint: string }[] = [
  { value: "png", label: "PNG", hint: "Sharp image, 2× resolution" },
  { value: "svg", label: "SVG", hint: "Vector, scales without blur" },
  { value: "jpg", label: "JPG", hint: "Smaller file, white background" },
];

const LAST = "bess-chart-export-format";

export async function exportFigure(node: HTMLElement, format: ImageFormat, baseName: string) {
  const options = {
    backgroundColor: "#ffffff",
    filter: (n: Node) => !(n instanceof HTMLElement && n.dataset.exportIgnore !== undefined),
  };
  const url =
    format === "svg"
      ? await toSvg(node, options)
      : format === "jpg"
        ? await toJpeg(node, { ...options, pixelRatio: 2, quality: 0.95 })
        : await toPng(node, { ...options, pixelRatio: 2 });
  Object.assign(document.createElement("a"), { href: url, download: `${baseName}.${format}` }).click();
}

export function ExportMenu({
  target,
  baseName,
  disabled,
}: {
  target: React.RefObject<HTMLElement | null>;
  /** File name without extension. */
  baseName: () => string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<ImageFormat | null>(null);
  const [last, setLast] = useState<ImageFormat>(() => {
    try {
      const v = localStorage.getItem(LAST);
      return v === "svg" || v === "jpg" ? v : "png";
    } catch {
      return "png";
    }
  });
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function run(format: ImageFormat) {
    if (!target.current) return;
    setOpen(false);
    setBusy(format);
    setLast(format);
    try {
      localStorage.setItem(LAST, format);
    } catch {}
    try {
      await exportFigure(target.current, format, baseName());
    } finally {
      setBusy(null);
    }
  }

  return (
    <div ref={root} className="relative" data-export-ignore>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled || busy !== null}
        onClick={() => setOpen((v) => !v)}
        title="Download this chart as an image"
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-label-13 text-gray-900 shadow-border hover:bg-gray-100 hover:text-gray-1000 disabled:cursor-wait disabled:opacity-60"
      >
        <ImageDown size={14} aria-hidden />
        {busy ? `Exporting ${busy.toUpperCase()}…` : "Export"}
        <ChevronDown size={13} aria-hidden className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" aria-label="Export format" className="animate-pop absolute right-0 top-9 z-30 w-60 rounded-md bg-background-100 p-1 shadow-menu">
          {FORMATS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="menuitem"
              onClick={() => run(f.value)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-sm px-2.5 py-2 text-left hover:bg-gray-100"
            >
              <span className="w-9 text-label-13 font-semibold">{f.label}</span>
              <span className="min-w-0 flex-1 text-label-12 text-gray-900">{f.hint}</span>
              {f.value === last && <Check size={14} className="text-blue-700" aria-label="Last used" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
