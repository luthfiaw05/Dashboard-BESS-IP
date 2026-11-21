"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { startTransition, useLayoutEffect, useRef, useState } from "react";
import { Loader2, Play, Square } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { CardToggle, CollapseAllButton, useCardOpen } from "@/components/collapse";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SimulationControl } from "@/components/simulation-control";
import type { Num } from "@/lib/model";

export function PageHeader({ crumb, title, description }: { crumb: string; title: string; description: string }) {
  // .page-header (globals.css) freezes this bar at the top on desktop. It is the
  // same on every page: text on the left, default settings and the model button
  // on the right. Page-specific controls belong in the page body.
  return (
    <header className="page-header flex flex-col gap-4 border-b border-gray-alpha-400 pb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 lg:flex-1">
        <p className="text-label-13 text-gray-900">PLN Indonesia Power / BESS / {crumb}</p>
        <h1 className="mt-1.5 text-[28px] leading-9 font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 max-w-xl text-copy-14 text-gray-900">{description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <CollapseAllButton />
        <ModelButton />
      </div>
    </header>
  );
}

// The model runs from one place only, like the original single "Run Simulation" button.
function ModelButton() {
  const pathname = usePathname();
  return pathname.startsWith("/solver") ? (
    <>
      <SimulationControl />
      <RunButton />
    </>
  ) : null;
}

// Run model; while a run is queued or running the same button stops it (after a confirmation).
export function RunButton() {
  const { queuedRun, startRun, stopRun } = useAppState();
  const router = useRouter();
  const [confirmStop, setConfirmStop] = useState(false);
  const active = queuedRun?.status === "queued" || queuedRun?.status === "running";
  const stopping = active && !!queuedRun?.cancel_requested_at;
  if (active) {
    return (
      <>
        <button
          type="button"
          disabled={stopping}
          onClick={() => setConfirmStop(true)}
          title={queuedRun?.status === "running" ? "Model running; click to stop it" : "Queued; click to cancel it"}
          className="group inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm bg-red-700 px-4 text-button-14 text-background-100 transition-colors duration-150 hover:bg-red-800 disabled:cursor-wait disabled:opacity-70"
        >
          {stopping ? (
            <Loader2 size={15} className="animate-spin" aria-hidden />
          ) : (
            <>
              <Loader2 size={15} className="animate-spin group-hover:hidden" aria-hidden />
              <Square size={13} fill="currentColor" className="hidden group-hover:block" aria-hidden />
            </>
          )}
          {stopping ? "Stopping…" : queuedRun?.status === "running" ? "Running · Stop" : "Queued · Stop"}
        </button>
        <ConfirmDialog
          open={confirmStop}
          danger
          title="Stop this run?"
          message="The model computation is stopped right away and its partial results are discarded. The inputs stay as they are, so you can run again."
          confirmLabel="Stop run"
          onCancel={() => setConfirmStop(false)}
          onConfirm={() => {
            setConfirmStop(false);
            void stopRun().then(() => router.push("/solver#status"));
          }}
        />
      </>
    );
  }
  return (
    <Button
      variant="primary"
      onClick={async () => {
        await startRun();
        router.push("/solver#status");
      }}
    >
      <Play size={14} aria-hidden />
      Run model
    </Button>
  );
}

// Pick one of the model's template files and load it into the form.
export function TemplatePicker({
  label,
  paths,
  onLoad,
}: {
  label: string;
  paths: string[];
  onLoad: (path: string) => void;
}) {
  const [path, setPath] = useState("");
  return (
    <div className="flex items-center gap-2">
      <div className="w-60 max-w-full">
        <Select
          ariaLabel={label}
          placeholder={paths.length ? "Template from model file…" : "No templates available"}
          value={path}
          options={paths.map((p) => ({ value: p, label: p }))}
          onChange={setPath}
        />
      </div>
      <Button size="sm" variant="accent" disabled={!path} onClick={() => onLoad(path)}>
        Load
      </Button>
    </div>
  );
}

// Heading for a group of cards, placed outside the cards.
// Shared layout for Section and Card headings: text (and source file) on the left,
// actions pinned to the right; they stack only on narrow screens.
function HeadingRow({
  heading,
  description,
  source,
  aside,
  className,
}: {
  heading: React.ReactNode;
  description?: React.ReactNode;
  source?: string;
  aside?: React.ReactNode;
  className: string;
}) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${className}`}>
      <div className="min-w-0 sm:flex-1">
        {heading}
        {description && <p className="mt-0.5 text-copy-13 text-gray-900">{description}</p>}
        {source && (
          <div className="mt-2">
            <SourceBadge path={source} />
          </div>
        )}
      </div>
      {aside && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{aside}</div>}
    </div>
  );
}

export function Section({
  title,
  description,
  source,
  aside,
}: {
  title: string;
  description?: string;
  source?: string;
  aside?: React.ReactNode;
}) {
  return (
    <HeadingRow
      className="-mb-2"
      heading={<h2 className="text-heading-16">{title}</h2>}
      description={description}
      source={source}
      aside={aside}
    />
  );
}

export function Card({
  title,
  description,
  source,
  aside,
  children,
  className = "",
  bodyClassName = "p-5",
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  source?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const [open, toggle] = useCardOpen();
  return (
    <section className={`flex flex-col overflow-hidden rounded-md border border-gray-alpha-400 bg-background-100 ${className}`}>
      {title && (
        <HeadingRow
          className={`px-5 py-4 ${open ? "border-b border-gray-alpha-400" : ""}`}
          heading={<h3 className="text-heading-16">{title}</h3>}
          description={description}
          source={source}
          aside={
            <>
              {open && aside}
              <CardToggle open={open} onToggle={toggle} />
            </>
          }
        />
      )}
      {/* Collapsed content stays mounted so inputs and charts keep their state; it is inert
          (no focus, no clicks) while closed. */}
      <div className="collapse-body flex-1" data-open={!title || open} inert={!!title && !open}>
        <div>
          <div className={bodyClassName}>{children}</div>
        </div>
      </div>
    </section>
  );
}

// A line that appears and disappears (a hint under a field): its height opens and closes
// smoothly instead of pushing the content below in one jump, and the last text stays
// visible while it closes. Text changes while open swap in place.
export function Reveal({ text, className = "" }: { text?: React.ReactNode; className?: string }) {
  const [kept, setKept] = useState<React.ReactNode>(text);
  const show = text !== undefined && text !== null && text !== false && text !== "";
  // Remember the last shown text (strings only: JSX is new every render).
  if (show && typeof text === "string" && text !== kept) setKept(text);
  const content = show ? text : kept;
  return (
    <span className="collapse-body" data-open={show} aria-hidden={!show}>
      <span>
        <span className={`block ${className}`}>{content}</span>
      </span>
    </span>
  );
}

// Friendly label with unit addon and a short hint; the model parameter name is a tooltip.
export function Field({
  label,
  param,
  hint,
  unit,
  help,
  children,
}: {
  label?: React.ReactNode;
  param?: string;
  /** Hover text explaining the field; the parameter name is appended. */
  hint?: string;
  unit?: string;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col">
      <span className="flex min-w-0 flex-col gap-1.5">
      {label && (
        <span
          className={`text-label-13 text-gray-1000 ${hint ? "cursor-help underline decoration-gray-500 decoration-dotted underline-offset-2" : ""}`}
          title={hint ? (param ? `${hint} (${param})` : hint) : param}
        >
          {label}
        </span>
      )}
      {unit ? (
        <span className="flex h-8 items-stretch overflow-hidden rounded-sm bg-background-100 shadow-border focus-within:shadow-focus *:rounded-none *:shadow-none">
          {children}
          <span className="flex shrink-0 items-center border-l border-gray-alpha-400 bg-background-200 px-2.5 text-label-12 whitespace-nowrap text-gray-900">
            {unit}
          </span>
        </span>
      ) : (
        children
      )}
      </span>
      <Reveal text={help} className="pt-1.5 text-label-12 text-gray-900" />
    </label>
  );
}

const inputClass =
  "h-8 w-full min-w-0 rounded-sm bg-background-100 px-2.5 text-label-13 tabular-nums shadow-border outline-none transition-shadow duration-150 placeholder:text-gray-700 focus-visible:shadow-focus disabled:bg-background-200 disabled:text-gray-700";

export function NumInput({
  value,
  onChange,
  disabled,
  min,
  max,
  step,
  ariaLabel,
  placeholder = "—",
}: {
  value: Num;
  onChange: (v: Num) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number | "any";
  ariaLabel?: string;
  placeholder?: string;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={ariaLabel}
      className={inputClass}
      value={value ?? ""}
      placeholder={placeholder}
      min={min}
      max={max}
      step={step ?? "any"}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    />
  );
}

export function TextInput({
  value,
  onChange,
  disabled,
  placeholder = "—",
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <input
      type="text"
      aria-label={ariaLabel}
      className={inputClass}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Select<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  placeholder = "Select…",
  ariaLabel,
}: {
  value: T | "" | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <select
      aria-label={ariaLabel}
      className={`${inputClass} cursor-pointer pr-7`}
      value={index < 0 ? "" : String(index)}
      disabled={disabled}
      onChange={(e) => onChange(options[Number(e.target.value)].value)}
    >
      <option value="" disabled>
        {placeholder}
      </option>
      {options.map((o, i) => (
        <option key={String(o.value)} value={String(i)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

// Short exclusive choices. An empty value selects nothing: nothing is chosen for the user.
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled,
  full,
}: {
  value: T | "";
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  full?: boolean;
}) {
  // One white indicator slides to the chosen option (measured from the button itself, so it
  // follows any label width and container resize). No slide on first paint.
  const group = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number; ready: boolean } | null>(null);
  // The click moves the indicator at once; the (possibly heavy) form update follows as a
  // non-urgent transition, so a slow page never delays the feedback.
  const [pending, setPending] = useState<{ index: number; from: T | "" } | null>(null);
  const committed = options.findIndex((o) => o.value === value);
  const index = pending && pending.from === value ? pending.index : committed;
  useLayoutEffect(() => {
    const root = group.current;
    if (!root) return;
    const measure = () => {
      const el = index >= 0 ? (root.children[index + 1] as HTMLElement | undefined) : undefined;
      setThumb((prev) => (el ? { x: el.offsetLeft, w: el.offsetWidth, ready: prev !== null } : null));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [index, options.length]);

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`${full ? "flex w-full" : "inline-flex"} relative h-8 shrink-0 rounded-sm bg-gray-100 p-0.5 ${disabled ? "opacity-50" : ""}`}
    >
      <span
        aria-hidden
        className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-[5px] bg-blue-700 shadow-[0_1px_3px_rgb(0_160_174/0.35)] ${
          thumb?.ready ? "transition-[transform,width] duration-200 ease-[cubic-bezier(0.2,0,0,1)]" : ""
        } ${thumb ? "opacity-100" : "opacity-0"}`}
        style={thumb ? { width: thumb.w, transform: `translateX(${thumb.x}px)` } : undefined}
      />
      {options.map((o, i) => {
        const active = i === index;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            disabled={disabled}
            onClick={() => {
              if (o.value === value) return;
              setPending({ index: i, from: value });
              startTransition(() => onChange(o.value));
            }}
            className={`relative flex-1 cursor-pointer rounded-[5px] px-3 text-label-13 whitespace-nowrap transition-colors duration-200 disabled:cursor-not-allowed ${
              active ? "font-medium text-background-100" : "text-gray-900 hover:text-gray-1000"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Label on the left, control on the right; rows stack with a divider.
export function SettingRow({
  label,
  param,
  help,
  children,
}: {
  label: string;
  param?: string;
  help?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3.5 first:pt-0 last:pb-0 [&+&]:border-t [&+&]:border-gray-alpha-400">
      <div className="min-w-0 flex-1">
        <p className="text-label-14 font-medium" title={param}>
          {label}
        </p>
        <Reveal text={help} className="pt-0.5 text-label-12 text-gray-900" />
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

// On/off switch. With `text`, the text sits on its left and is clickable too.
export function Switch({
  checked,
  onChange,
  label,
  text,
  param,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  text?: string;
  param?: string;
  disabled?: boolean;
}) {
  // One button for text and track, so a click toggles exactly once.
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={param}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-sm disabled:cursor-not-allowed disabled:opacity-50"
    >
      {text && <span className="text-label-13 text-gray-1000">{text}</span>}
      <span
        aria-hidden
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-blue-700" : "bg-gray-500"}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-background-100 shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
            checked ? "translate-x-4" : ""
          }`}
        />
      </span>
    </button>
  );
}

// On/off option row: text on the left, its value input (if any) and the switch on the right.
export function ToggleRow({
  checked,
  onChange,
  label,
  heading,
  description,
  param,
  help,
  disabled,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  /** Shown instead of label (label stays the accessible name), e.g. with subscripts. */
  heading?: React.ReactNode;
  /** One line under the heading saying what the rule does. */
  description?: string;
  param?: string;
  help?: React.ReactNode;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 [&+&]:border-t [&+&]:border-gray-alpha-400">
      <div className={`min-w-0 flex-1 ${disabled ? "opacity-60" : ""}`} title={param}>
        <p className="text-label-14 font-medium">{heading ?? label}</p>
        {description && <p className="mt-0.5 text-label-13 text-gray-1000">{description}</p>}
        <Reveal text={help} className="pt-0.5 text-label-12 text-gray-900" />
      </div>
      {children && <div className="w-44 shrink-0">{children}</div>}
      <Switch checked={checked} onChange={onChange} label={label} param={param} disabled={disabled} />
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  param,
  help,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  param?: string;
  help?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-blue-700"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0" title={param}>
        <span className="block text-label-14 font-medium">{label}</span>
        {help && <span className="block text-label-12 text-gray-900">{help}</span>}
      </span>
    </label>
  );
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  disabled,
  type = "button",
  size = "md",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "accent" | "secondary" | "tertiary";
  disabled?: boolean;
  type?: "button" | "submit";
  size?: "sm" | "md";
}) {
  const styles = {
    primary: "bg-gray-1000 text-background-100 hover:bg-gray-1000/85",
    // PLN teal (the blue tokens are remapped to teal in globals.css).
    accent: "bg-blue-700 text-background-100 hover:bg-blue-800",
    secondary: "bg-background-100 shadow-border hover:bg-gray-100",
    tertiary: "text-gray-900 hover:bg-gray-alpha-100 hover:text-gray-1000",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm text-button-14 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4"
      } ${styles}`}
    >
      {children}
    </button>
  );
}

export function SourceBadge({ path }: { path?: string }) {
  if (!path) return null;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-label-12 text-blue-900">
      <span className="shrink-0">Source:</span>
      <code className="truncate text-[11px]">{path}</code>
    </span>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "warning"; children: React.ReactNode }) {
  const styles = {
    info: "bg-blue-100 text-blue-1000 shadow-[0_0_0_1px_var(--color-blue-400)]",
    error: "bg-red-100 text-red-1000 shadow-[0_0_0_1px_var(--color-red-400)]",
    warning: "bg-amber-100 text-amber-1000 shadow-[0_0_0_1px_var(--color-amber-400)]",
  }[tone];
  return <div className={`rounded-md px-4 py-3 text-copy-13 ${styles}`}>{children}</div>;
}

// Dashed placeholder for content that appears after input or a run.
export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-gray-500 bg-background-200 px-6 py-10 text-center">
      <p className="text-heading-14">{title}</p>
      {children && <p className="max-w-md text-copy-13 text-gray-900">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="min-w-0 rounded-md border border-gray-alpha-400 bg-background-100 p-5">
      <p className="text-label-13 text-gray-900">{label}</p>
      {/* Long values (e.g. costs) push the unit onto the next line instead of out of the card. */}
      <p className="mt-3 flex flex-wrap items-baseline gap-x-1.5 text-[28px] leading-9 font-semibold tracking-tight tabular-nums">
        <span className="min-w-0 break-all">{value}</span>
        {unit && <span className="text-heading-14 whitespace-nowrap text-gray-900">{unit}</span>}
      </p>
      {note && <p className="mt-2 text-label-12 break-words text-gray-900">{note}</p>}
    </div>
  );
}

export function NeedsInput({ text, href, cta }: { text: string; href: string; cta: string }) {
  return (
    <>
      {text}{" "}
      <Link href={href} className="font-medium text-blue-900 underline-offset-2 hover:underline">
        {cta}
      </Link>
    </>
  );
}

export function Grid({ cols = 3, children }: { cols?: 2 | 3 | 4; children: React.ReactNode }) {
  const c = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[cols];
  return <div className={`grid gap-4 ${c}`}>{children}</div>;
}

// Group label inside a card ("Teknis", "Komersial").
export function SubLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-label-12 font-medium text-gray-900">{children}</p>;
}
