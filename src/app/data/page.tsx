"use client";

import { useEffect, useState } from "react";
import { Upload } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Card, Field, Notice, NumInput, PageHeader, Segmented, Select, SettingRow, TextInput } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { OPTIMIZATION_MODES, annualizationFactor, fmt, type Form, type OptimizationMode } from "@/lib/model";
import { useTemplates } from "@/lib/templates";
import { useLoadFile } from "@/lib/use-load-file";

const MODE_TEXT: Record<OptimizationMode, { title: string; help: string }> = {
  full_horizon_bess_sizing: {
    title: "Optimize BESS capacity",
    help: "Single solve across the entire period; optimizer determines BESS power & capacity.",
  },
  rolling_horizon_fixed_bess: {
    title: "Fixed BESS capacity",
    help: "Dispatch per time window (rolling horizon) with fixed BESS capacity you specify.",
  },
  full_horizon_no_bess_mip_start: {
    title: "Warm start without BESS",
    help: "Solve without BESS first as an initial point, then optimize BESS capacity.",
  },
};

const DELIMITERS = [
  { value: ";", label: "; semicolon" },
  { value: ",", label: ", comma" },
  { value: "\t", label: "Tab" },
];

export default function DataPage() {
  const { form, update } = useAppState();
  const { data: templates, error: templateError } = useTemplates();
  const file = useLoadFile(form);
  const l = form.load;
  const setLoad = (patch: Partial<Form["load"]>) => update((f) => ({ ...f, load: { ...f.load, ...patch } }));
  const columns = file.info?.columns.map((c, i) => ({ value: i, label: `${i}: ${c}` })) ?? [];
  const statistical = l.profile_mode === "daily_percentile";
  const annual = annualizationFactor(form);
  const knownDelimiter = DELIMITERS.some((d) => d.value === l.delimiter);

  return (
    <>
      <PageHeader
        crumb="Load data"
        title="Load data & period"
        description="Select simulation method, load profile file, columns read by the model, and simulation timeframe."
      />
      {templateError && <Notice tone="error">{templateError}</Notice>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Simulation method" description="Determines whether BESS capacity is optimized or fixed.">
          <div role="radiogroup" aria-label="Optimization mode" className="flex flex-col gap-2">
            {OPTIMIZATION_MODES.map((m) => {
              const active = form.optimization_mode === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={`optimization_mode = ${m.value}`}
                  onClick={() => update((f) => ({ ...f, optimization_mode: m.value }))}
                  className={`flex cursor-pointer items-start gap-3 rounded-md px-4 py-3 text-left transition-colors duration-150 ${
                    active ? "bg-blue-100 shadow-[0_0_0_1px_var(--color-blue-700)]" : "shadow-border hover:bg-background-200"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ${
                      active ? "bg-blue-700" : "bg-background-100 shadow-[inset_0_0_0_1px_var(--color-gray-500)]"
                    }`}
                  >
                    {active && <span className="size-1.5 rounded-full bg-background-100" />}
                  </span>
                  <span>
                    <span className="block text-label-14 font-medium">{MODE_TEXT[m.value].title}</span>
                    <span className="mt-0.5 block text-label-12 text-gray-900">{MODE_TEXT[m.value].help}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card title="Load data source" description="CSV file with load time-series. The model only reads the columns you select.">
          <div className="flex flex-col gap-5">
            <SettingRow label="File source" param="load.source">
              <Segmented
                ariaLabel="File source"
                value={l.source}
                options={[
                  { value: "project", label: "Model folder" },
                  { value: "upload", label: "Upload CSV" },
                ]}
                onChange={(v) => setLoad({ source: v })}
              />
            </SettingRow>
            {l.source === "project" && (
              <Field label="Load file" param="files.load">
                <Select
                  value={l.project_path}
                  options={(templates?.load_files ?? []).map((p) => ({ value: p, label: p }))}
                  placeholder={templates ? "Select file…" : "File list not available"}
                  onChange={(v) => setLoad({ project_path: v })}
                />
              </Field>
            )}
            {l.source === "upload" && <UploadBox onUploaded={(u) => setLoad(u)} current={l.upload_name} />}
            <Field label="Delimiter" param="load.delimiter">
              <div className="flex flex-wrap items-center gap-3">
                <Segmented
                  ariaLabel="Delimiter"
                  value={knownDelimiter ? l.delimiter : ""}
                  options={DELIMITERS}
                  onChange={(v) => setLoad({ delimiter: v })}
                />
                {!knownDelimiter && l.delimiter && (
                  <div className="w-20">
                    <TextInput ariaLabel="Custom delimiter" value={l.delimiter} onChange={(v) => setLoad({ delimiter: v })} />
                  </div>
                )}
              </div>
            </Field>
            {file.error && <Notice tone="error">{file.error}</Notice>}
            {file.info && (
              <p className="text-label-12 text-gray-900">
                Parsed {file.info.row_count.toLocaleString("en-US")} rows · {file.info.columns.length} columns
              </p>
            )}
          </div>
        </Card>

        <Card title="Load profile" description="Columns to read and how the profile is formed.">
          <div className="flex flex-col gap-5">
            <SettingRow
              label="Profile type"
              param="load.profile_mode"
              help={
                statistical
                  ? "Same percentile for each hour across all days: one representative day."
                  : l.profile_mode === "chronological"
                    ? "Time-series as-is matching the simulation period."
                    : undefined
              }
            >
              <Segmented
                ariaLabel="Profile type"
                value={l.profile_mode}
                options={[
                  { value: "chronological", label: "Chronological" },
                  { value: "daily_percentile", label: "Daily percentile" },
                ]}
                onChange={(v) => setLoad({ profile_mode: v })}
              />
            </SettingRow>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Timestamp column" param="load.timestamp_column">
                <Select
                  value={l.timestamp_column}
                  options={columns}
                  disabled={!columns.length}
                  placeholder={columns.length ? "Select…" : "Select file first"}
                  onChange={(v) => setLoad({ timestamp_column: v })}
                />
              </Field>
              <Field label="Load column (MW)" param="load.load_column">
                <Select
                  value={l.load_column}
                  options={columns}
                  disabled={!columns.length}
                  placeholder={columns.length ? "Select…" : "Select file first"}
                  onChange={(v) => setLoad({ load_column: v })}
                />
              </Field>
              <Field label="Data interval" param="load.interval_minutes" unit="min">
                <NumInput value={l.interval_minutes} min={1} max={1440} step={1} onChange={(v) => setLoad({ interval_minutes: v })} />
              </Field>
              {statistical && (
                <Field label="Load percentile" param="load.profile_percentile" unit="P%" help="90 = P90">
                  <NumInput value={l.profile_percentile} min={0} max={100} onChange={(v) => setLoad({ profile_percentile: v })} />
                </Field>
              )}
            </div>
          </div>
        </Card>

        <Card title="Simulation period" description="Model time range and cost annualization factor.">
          <div className="flex flex-col gap-5">
            {statistical ? (
              <p className="text-copy-13 text-gray-900">Daily percentile profile always models exactly 24 hours.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Start" param="load.start" help="Empty = first row of file">
                  <input
                    type="datetime-local"
                    className="h-8 w-full rounded-sm bg-background-100 px-2.5 text-label-13 shadow-border outline-none focus-visible:shadow-focus"
                    value={l.start ? l.start.replace(" ", "T").slice(0, 16) : ""}
                    onChange={(e) => setLoad({ start: e.target.value ? e.target.value.replace("T", " ") + ":00" : "" })}
                  />
                </Field>
                <Field label="Duration" param="load.duration_hours" unit="hours" help="Empty = entire file length">
                  <TextInput value={l.duration_hours} onChange={(v) => setLoad({ duration_hours: v })} />
                </Field>
              </div>
            )}
            <div className="flex items-center justify-between rounded-md bg-background-200 px-4 py-3 shadow-border">
              <div>
                <p className="text-label-13 font-medium" title="annualization_factor">
                  Annualization factor
                </p>
                <p className="text-label-12 text-gray-900">Automatic: 365 × 24 ÷ duration (hours)</p>
              </div>
              <p className="text-heading-20 tabular-nums">{annual === null ? "—" : `${fmt(annual)}×`}</p>
            </div>
          </div>
        </Card>
      </div>

      {file.info && <Preview info={file.info} name={l.source === "upload" ? l.upload_name : l.project_path} />}
      {statistical && <DailyProfilePreview form={form} />}
    </>
  );
}

function UploadBox({
  current,
  onUploaded,
}: {
  current: string;
  onUploaded: (u: { upload_id: string; upload_name: string }) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-dashed border-gray-500 px-4 py-3.5 hover:bg-background-200">
        <span className="min-w-0">
          <span className="block truncate text-label-14 font-medium">{current || "Load profile"}</span>
          <span className="block text-label-12 text-gray-900">
            {current ? "Uploaded. Click to replace file." : ".csv format, one row per time step"}
          </span>
        </span>
        <span className="inline-flex h-8 shrink-0 items-center gap-2 rounded-sm bg-background-100 px-3 text-button-14 shadow-border">
          <Upload size={14} aria-hidden />
          {busy ? "Uploading…" : "Upload file"}
        </span>
        <input
          type="file"
          accept=".csv"
          disabled={busy}
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            setError(null);
            try {
              onUploaded(await api.upload(f));
            } catch (err) {
              setError(errorText(err));
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function Preview({ info, name }: { info: { columns: string[]; row_count: number; preview: unknown[][] }; name: string }) {
  return (
    <Card
      title="Data preview"
      description={`${name} · ${info.row_count.toLocaleString("en-US")} rows · ${info.columns.length} columns · first 8 rows`}
      bodyClassName="p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-label-12">
          <thead className="bg-background-200 text-gray-900">
            <tr>
              {info.columns.map((c, i) => (
                <th key={i} className="px-4 py-2 text-left font-medium whitespace-nowrap">
                  <span className="text-gray-700">{i}</span> {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {info.preview.map((row, r) => (
              <tr key={r} className="border-t border-gray-alpha-400">
                {row.map((cell, c) => (
                  <td key={c} className="px-4 py-1.5 whitespace-nowrap tabular-nums">
                    {cell === null ? "" : String(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// Daily percentile profile computed by the model's own daily_percentile_profile().
function DailyProfilePreview({ form }: { form: Form }) {
  const file = useLoadFile(form);
  const l = form.load;
  const ready =
    file.spec && l.timestamp_column !== null && l.load_column !== null && l.interval_minutes && l.profile_percentile !== null;
  const key = ready ? JSON.stringify([file.spec, l.timestamp_column, l.load_column, l.interval_minutes, l.profile_percentile]) : "";
  const [result, setResult] = useState<{ key: string; data: { time: string[]; values: number[] } | null; error: string | null }>({
    key: "",
    data: null,
    error: null,
  });

  useEffect(() => {
    if (!key) return;
    const [spec, ts, col, interval, p] = JSON.parse(key);
    let cancelled = false;
    api
      .profile({ ...spec, timestamp_column: ts, value_column: col, interval_minutes: interval, percentile: p })
      .then((data) => !cancelled && setResult({ key, data, error: null }))
      .catch((e) => !cancelled && setResult({ key, data: null, error: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const current = result.key === key && key !== "";
  const data = current ? result.data : null;
  const x = data ? data.time.map((t) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60) : [];

  return (
    <>
      {current && result.error && <Notice tone="error">{result.error}</Notice>}
      <PfChart
        title="Daily load profile"
        description={`Percentile P${l.profile_percentile ?? "—"} for each hour · computed by model`}
        x={x}
        xLabel="t"
        xUnit="h"
        plotHeight={280}
        empty={data ? undefined : "Complete file, columns, interval, and percentile to build profile."}
        plots={[
          {
            title: "Load",
            unit: "MW",
            series: [{ key: "load", label: `P${l.profile_percentile ?? ""}`, color: SERIES.blue, values: data?.values ?? [] }],
          },
        ]}
        titleBlock={{
          left: "BESS IP · PLN Indonesia Power × UP2M",
          middle: "Chart: Daily load profile",
          right: l.source === "upload" ? `Source: ${l.upload_name}` : `Source: ${l.project_path || "—"}`,
        }}
      />
    </>
  );
}
