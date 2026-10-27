"use client";

import Link from "next/link";
import type { Num } from "@/lib/model";

export function PageHeader({
  crumb,
  title,
  description,
  actions,
}: {
  crumb: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-alpha-400 pb-6">
      <div className="min-w-0">
        <p className="text-label-13 text-gray-900">{crumb}</p>
        <h1 className="mt-1 text-heading-32">{title}</h1>
        <p className="mt-1.5 max-w-2xl text-copy-14 text-gray-900">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  description,
  aside,
  children,
  className = "",
  bodyClassName = "p-5",
}: {
  title?: string;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`overflow-hidden rounded-lg bg-background-100 shadow-card ${className}`}>
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-alpha-400 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-heading-16">{title}</h2>
            {description && <p className="mt-0.5 text-copy-13 text-gray-900">{description}</p>}
          </div>
          {aside}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

// Model label, model parameter name and unit, exactly as in the model.
export function Field({
  label,
  param,
  unit,
  help,
  children,
}: {
  label: string;
  param?: string;
  unit?: string;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-label-13 font-medium text-gray-1000">{label}</span>
      {children}
      {(param || help) && (
        <span className="text-label-12 text-gray-900">
          {param && <code className="text-[11px]">{param}</code>}
          {param && unit && " · "}
          {unit}
          {help && <span className="block">{help}</span>}
        </span>
      )}
    </label>
  );
}

const inputClass =
  "h-9 w-full min-w-0 rounded-sm bg-background-100 px-3 text-label-14 tabular-nums shadow-border outline-none transition-shadow duration-150 placeholder:text-gray-700 focus-visible:shadow-focus disabled:bg-background-200 disabled:text-gray-700";

export function NumInput({
  value,
  onChange,
  disabled,
  min,
  max,
  step,
  ariaLabel,
}: {
  value: Num;
  onChange: (v: Num) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number | "any";
  ariaLabel?: string;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={ariaLabel}
      className={inputClass}
      value={value ?? ""}
      placeholder="—"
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
  placeholder = "Pilih…",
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
      className={`${inputClass} cursor-pointer pr-8`}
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
      <span className="min-w-0">
        <span className="block text-label-14 font-medium">{label}</span>
        {(param || help) && (
          <span className="block text-label-12 text-gray-900">
            {param && <code className="text-[11px]">{param}</code>}
            {param && help && " · "}
            {help}
          </span>
        )}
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
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "tertiary";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const styles = {
    primary: "bg-gray-1000 text-background-100 hover:bg-gray-1000/90",
    secondary: "bg-background-100 shadow-border hover:bg-gray-100",
    tertiary: "text-gray-900 hover:bg-gray-alpha-100 hover:text-gray-1000",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm px-3.5 text-button-14 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${styles}`}
    >
      {children}
    </button>
  );
}

export function SourceBadge({ path }: { path?: string }) {
  if (!path) return null;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-label-12 text-blue-900">
      <span className="shrink-0">Sumber:</span>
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

export function Stat({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="rounded-lg bg-background-100 p-5 shadow-card">
      <p className="text-label-13 text-gray-900">{label}</p>
      <p className="mt-2 text-heading-24 tabular-nums">
        {value}
        {unit && value !== "—" && <span className="ml-1 text-heading-14 text-gray-900">{unit}</span>}
      </p>
      {note && <p className="mt-1 text-label-12 text-gray-900">{note}</p>}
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
