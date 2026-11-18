"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Loader2, Upload } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { PfChart, SERIES } from "@/components/pf-chart";
import { Card, Field, Notice, NumInput, PageHeader, Segmented, Select, SettingRow, TextInput } from "@/components/ui";
import { api, errorText, type LoadSeries } from "@/lib/api";
import {
  OPTIMIZATION_MODES,
  annualizationFactor,
  autoAnnualizationFactor,
  fmt,
  isDailyProfile,
  type Form,
  type OptimizationMode,
} from "@/lib/model";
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

const DELIMITER_NAMES: Record<string, string> = { ";": "Semicolon ( ; )", ",": "Comma ( , )", "\t": "Tab" };

// Read-only check of the selected load file: found, separator (auto-detected), size.
function FileCheck({
  name,
  loading,
  error,
  info,
}: {
  name: string;
  loading: boolean;
  error: string | null;
  info: { row_count: number; columns: string[]; delimiter?: string } | null;
}) {
  if (!name) {
    return <p className="text-label-12 text-gray-900">Select a load file; its column separator is detected automatically.</p>;
  }
  const rows: { label: string; value: string; state: "ok" | "wait" | "error" }[] = loading
    ? [{ label: "File", value: "Reading file…", state: "wait" }]
    : error
      ? [{ label: "File", value: error, state: "error" }]
      : info
        ? [
            { label: "File", value: name.split("/").pop() ?? name, state: "ok" },
            {
              label: "Separator",
              value: `${DELIMITER_NAMES[info.delimiter ?? ""] ?? (info.delimiter || "—")} · auto-detected`,
              state: "ok",
            },
            {
              label: "Size",
              value: `${info.row_count.toLocaleString("en-US")} rows · ${info.columns.length} columns`,
              state: "ok",
            },
          ]
        : [{ label: "File", value: "Model computer not connected; the file can't be checked here.", state: "wait" }];
  return (
    <ul aria-label="Load file check" className="flex flex-col gap-2 rounded-md bg-background-200 px-4 py-3 shadow-border">
      {rows.map((r) => (
        <li key={r.label} className="flex items-start gap-2.5 text-label-13">
          {r.state === "ok" ? (
            <CircleCheck size={15} className="mt-px shrink-0 text-green-700" aria-hidden />
          ) : r.state === "error" ? (
            <CircleAlert size={15} className="mt-px shrink-0 text-red-700" aria-hidden />
          ) : (
            <Loader2 size={15} className="mt-px shrink-0 animate-spin text-gray-700" aria-hidden />
          )}
          <span className="w-20 shrink-0 text-gray-900">{r.label}</span>
          <span className={`min-w-0 break-words ${r.state === "error" ? "text-red-900" : "font-medium text-gray-1000"}`}>{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export default function DataPage() {
  const { form, update } = useAppState();
  const { data: templates, error: templateError } = useTemplates();
  const file = useLoadFile(form);
  const l = form.load;
  const setLoad = (patch: Partial<Form["load"]>) => update((f) => ({ ...f, load: { ...f.load, ...patch } }));
  const columns = file.info?.columns.map((c, i) => ({ value: i, label: `${i}: ${c}` })) ?? [];
  // Only columns of the right kind (all columns when the backend does not report kinds).
  const dateColumns = file.info?.date_columns;
  const numericColumns = file.info?.numeric_columns;
  const timestampOptions = dateColumns ? columns.filter((c) => dateColumns.includes(c.value)) : columns;
  const loadOptions = numericColumns ? columns.filter((c) => numericColumns.includes(c.value)) : columns;
  const statistical = isDailyProfile(l.profile_mode);
  const binned = l.profile_mode === "daily_binned_mode";

  // Column numbers kept from another file can point at the wrong kind of column:
  // replace them once the new file's columns are known; valid choices are left alone.
  const fileColumns = file.info?.columns;
  const detectedInterval = file.info?.interval_minutes ?? null;
  useEffect(() => {
    if (!fileColumns || !dateColumns || !numericColumns) return;
    const ts = l.timestamp_column !== null && dateColumns.includes(l.timestamp_column) ? l.timestamp_column : (dateColumns[0] ?? null);
    const loadOk = l.load_column !== null && numericColumns.includes(l.load_column) && l.load_column !== ts;
    const named = numericColumns.find((i) => i !== ts && /load|beban/i.test(fileColumns[i] ?? ""));
    const load = loadOk ? l.load_column : (named ?? numericColumns.find((i) => i !== ts) ?? null);
    if (ts !== l.timestamp_column || load !== l.load_column) {
      update((f) => ({ ...f, load: { ...f.load, timestamp_column: ts, load_column: load } }));
    }
  }, [fileColumns, dateColumns, numericColumns, l.timestamp_column, l.load_column, update]);

  // An empty Data interval is filled once, when a file is opened, from the file's own time
  // step. Not on later edits: clearing the field to type a new value must stay possible.
  const intervalFilledFor = useRef<unknown>(null);
  const fileInfo = file.info;
  useEffect(() => {
    if (!fileInfo || intervalFilledFor.current === fileInfo) return;
    intervalFilledFor.current = fileInfo;
    if (form.load.interval_minutes === null && detectedInterval) {
      update((f) => ({ ...f, load: { ...f.load, interval_minutes: detectedInterval } }));
    }
  }, [fileInfo, detectedInterval, form.load.interval_minutes, update]);
  const annual = annualizationFactor(form);
  const autoAnnual = autoAnnualizationFactor(form);
  const manualAnnual = typeof form.annualization_factor === "number" && form.annualization_factor > 0;

  return (
    <>
      <PageHeader
        crumb="Load data"
        title="Load data & period"
        description="Choose the simulation method, the load file and the period to model."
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

        <Card title="Load data source" description="CSV file with the load time series.">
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
            <FileCheck
              name={l.source === "upload" ? l.upload_name : l.source === "project" ? l.project_path : ""}
              loading={file.loading}
              error={file.error}
              info={file.info}
            />
          </div>
        </Card>

        <Card title="Load profile" description="Columns to read and how the profile is built.">
          <div className="flex flex-col gap-5">
            <SettingRow
              label="Profile type"
              param="load.profile_mode"
              help={
                binned
                  ? "At each clock time, the midpoint of the most frequent load bin across all days: one representative day."
                  : statistical
                    ? "Same percentile for each clock time across all days: one representative day."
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
                  { value: "daily_binned_mode", label: "Binned daily" },
                ]}
                onChange={(v) =>
                  setLoad(v === "daily_binned_mode" && l.profile_bins == null ? { profile_mode: v, profile_bins: 10 } : { profile_mode: v })
                }
              />
            </SettingRow>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Timestamp column" param="load.timestamp_column">
                <Select
                  value={l.timestamp_column}
                  options={timestampOptions}
                  disabled={!timestampOptions.length}
                  placeholder={!columns.length ? "Select file first" : timestampOptions.length ? "Select…" : "No date column found"}
                  onChange={(v) => setLoad({ timestamp_column: v })}
                />
              </Field>
              <Field label="Load column (MW)" param="load.load_column">
                <Select
                  value={l.load_column}
                  options={loadOptions.filter((c) => c.value !== l.timestamp_column)}
                  disabled={!loadOptions.length}
                  placeholder={!columns.length ? "Select file first" : loadOptions.length ? "Select…" : "No numeric column found"}
                  onChange={(v) => setLoad({ load_column: v })}
                />
              </Field>
              <Field
                label="Data interval"
                param="load.interval_minutes"
                unit="min"
                help={
                  detectedInterval === null
                    ? undefined
                    : l.interval_minutes !== null && l.interval_minutes !== detectedInterval
                      ? `The file has one row every ${detectedInterval} min.`
                      : `Detected from the file: ${detectedInterval} min`
                }
              >
                <NumInput value={l.interval_minutes} min={1} max={1440} step={1} onChange={(v) => setLoad({ interval_minutes: v })} />
              </Field>
              {binned && (
                <Field
                  label="Number of load bins"
                  param="load.profile_bins"
                  help="Equal-width bins per clock time; midpoint of the fullest bin is used. Ties take the lower bin."
                >
                  <NumInput value={l.profile_bins ?? null} min={1} max={1000} step={1} onChange={(v) => setLoad({ profile_bins: v })} />
                </Field>
              )}
              {statistical && !binned && (
                <Field label="Load percentile" param="load.profile_percentile" unit="P%" help="90 = P90">
                  <NumInput value={l.profile_percentile} min={0} max={100} onChange={(v) => setLoad({ profile_percentile: v })} />
                </Field>
              )}
            </div>
          </div>
        </Card>

        <Card title="Simulation period" description="Time range and annualization factor.">
          <div className="flex flex-col gap-5">
            {statistical ? (
              <p className="text-copy-13 text-gray-900">Daily profiles always model exactly 24 hours.</p>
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-background-200 px-4 py-3 shadow-border">
              <div className="min-w-0">
                <p className="text-label-13 font-medium" title="annualization_factor">
                  Annualization factor {manualAnnual ? "· manual" : "· automatic"}
                </p>
                <p className="text-label-12 text-gray-900">
                  {manualAnnual ? (
                    <>
                      Automatic would be {autoAnnual === null ? "—" : `${fmt(autoAnnual)}×`}.{" "}
                      <button
                        type="button"
                        className="cursor-pointer font-medium text-blue-900 hover:underline"
                        onClick={() => update((f) => ({ ...f, annualization_factor: null }))}
                      >
                        Use automatic
                      </button>
                    </>
                  ) : (
                    "365 × 24 ÷ duration (hours). Type a value to override."
                  )}
                </p>
              </div>
              <div className="w-28">
                <Field unit="×">
                  <NumInput
                    ariaLabel="Annualization factor"
                    value={manualAnnual ? (form.annualization_factor ?? null) : null}
                    placeholder={annual === null ? "—" : fmt(annual)}
                    min={0}
                    onChange={(v) => update((f) => ({ ...f, annualization_factor: v }))}
                  />
                </Field>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {file.info && <Preview info={file.info} name={l.source === "upload" ? l.upload_name : l.project_path} />}
      {file.info && <LoadSeriesChart form={form} />}
      {statistical && <DailyProfilePreview form={form} />}
    </>
  );
}

function UploadBox({
  current,
  onUploaded,
}: {
  current: string;
  onUploaded: (u: { upload_id: string; upload_name: string; upload_sha256: string }) => void;
}) {
  const [error, setError] = useState<{ file: string; message: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // name of the file being uploaded
  return (
    <div className="flex flex-col gap-2">
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-dashed border-gray-500 px-4 py-3.5 hover:bg-background-200">
        <span className="min-w-0">
          <span className="block truncate text-label-14 font-medium">{busy || current || "Load profile"}</span>
          <span className="block text-label-12 text-gray-900">
            {busy ? "Uploading…" : current ? "Uploaded. Click to replace the file." : ".csv format, one row per time step"}
          </span>
        </span>
        <span className="inline-flex h-8 shrink-0 items-center gap-2 rounded-sm bg-background-100 px-3 text-button-14 shadow-border">
          <Upload size={14} aria-hidden />
          {busy ? "Uploading…" : "Upload file"}
        </span>
        <input
          type="file"
          accept=".csv"
          disabled={busy !== null}
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = ""; // allow picking the same file again after a failure
            if (!f) return;
            setBusy(f.name);
            setError(null);
            try {
              onUploaded(await api.upload(f));
            } catch (err) {
              setError({ file: f.name, message: errorText(err) });
            } finally {
              setBusy(null);
            }
          }}
        />
      </label>
      {error && (
        <Notice tone="error">
          <span className="font-medium">{error.file} was not uploaded.</span> {error.message}
        </Notice>
      )}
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

// The whole selected load column over time, so gaps, spikes and units can be checked before a run.
function LoadSeriesChart({ form }: { form: Form }) {
  const file = useLoadFile(form);
  const l = form.load;
  const ready = file.spec && l.timestamp_column !== null && l.load_column !== null;
  // Chronological: plot only the simulated window. Daily percentile: whole file (every day feeds the percentile).
  const chrono = l.profile_mode === "chronological";
  const duration = chrono && l.duration_hours ? Number(l.duration_hours) : null;
  const period = {
    start: chrono && l.start ? l.start : null,
    duration_hours: duration && Number.isFinite(duration) && duration > 0 ? duration : null,
  };
  const key = ready ? JSON.stringify([file.spec, l.timestamp_column, l.load_column, period]) : "";
  const [result, setResult] = useState<{ key: string; data: LoadSeries | null; error: string | null }>({
    key: "",
    data: null,
    error: null,
  });

  useEffect(() => {
    if (!key) return;
    const [spec, ts, col, win] = JSON.parse(key);
    let cancelled = false;
    api
      // Every row (a year at 15 min ≈ 35k points): the chart thins them per pixel, so zooming shows full detail.
      .series({ ...spec, timestamp_column: ts, value_column: col, ...win, max_points: 600_000 })
      .then((data) => !cancelled && setResult({ key, data, error: null }))
      .catch((e) => !cancelled && setResult({ key, data: null, error: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const current = result.key === key && key !== "";
  const data = current ? result.data : null;
  const span = data && data.hours.length ? data.hours[data.hours.length - 1] : 0;
  // Always hours (user preference), also for a full year (0–8760 h).
  const x = data ? data.hours : [];
  const series = !data
    ? [{ key: "load", label: "Load", color: SERIES.blue, values: [] }]
    : data.values
      ? [{ key: "load", label: "Load", color: SERIES.blue, values: data.values }]
      : [
          { key: "max", label: "Max", color: SERIES.blueDark, values: data.max ?? [] },
          { key: "min", label: "Min", color: SERIES.blueLight, values: data.min ?? [] },
        ];
  const notes = data
    ? [
        `From ${data.start.replace("T", " ")}`,
        `${data.rows.toLocaleString("en-US")} rows`,
        data.values ? null : `min/max per ${(span / x.length).toPrecision(2)} h block`,
        data.skipped ? `${data.skipped.toLocaleString("en-US")} unreadable rows skipped` : null,
      ].filter(Boolean)
    : [];

  const error = current ? result.error : null;
  return (
    <>
      <PfChart
        title={chrono ? "Load profile · simulation period" : "Load profile · whole file"}
        description={data ? notes.join(" · ") : "Selected load column over time"}
        x={x}
        xLabel="t"
        xUnit="h"
        plotHeight={280}
        zoomable
        empty={
          data ? undefined : error ? (
            <span className="text-red-900">{error}</span>
          ) : key && !current ? (
            "Reading the file…"
          ) : (
            "Choose the timestamp and load columns to plot the file."
          )
        }
        plots={[{ title: "Load", unit: "MW", series }]}
        titleBlock={{
          middle: "Chart: Load profile",
          right: l.source === "upload" ? `Source: ${l.upload_name}` : `Source: ${l.project_path || "—"}`,
        }}
      />
    </>
  );
}

// Daily percentile profile computed by the model's own daily_percentile_profile().
function DailyProfilePreview({ form }: { form: Form }) {
  const file = useLoadFile(form);
  const l = form.load;
  const binned = l.profile_mode === "daily_binned_mode";
  // Every input that changes the profile is in the key, so the chart redraws on each change.
  const method = binned
    ? { method: "daily_binned_mode" as const, bins: l.profile_bins ?? null }
    : { method: "daily_percentile" as const, percentile: l.profile_percentile };
  const ready =
    file.spec &&
    l.timestamp_column !== null &&
    l.load_column !== null &&
    l.interval_minutes &&
    (binned ? l.profile_bins != null : l.profile_percentile !== null);
  const key = ready ? JSON.stringify([file.spec, l.timestamp_column, l.load_column, l.interval_minutes, method]) : "";
  const label = binned ? `Mode of ${l.profile_bins ?? "—"} bins` : `P${l.profile_percentile ?? "—"}`;
  const [result, setResult] = useState<{ key: string; data: { time: string[]; values: number[] } | null; error: string | null }>({
    key: "",
    data: null,
    error: null,
  });

  useEffect(() => {
    if (!key) return;
    const [spec, ts, col, interval, m] = JSON.parse(key);
    let cancelled = false;
    api
      .profile({ ...spec, timestamp_column: ts, value_column: col, interval_minutes: interval, ...m })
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
      <PfChart
        title="Daily load profile"
        description={
          binned
            ? `Midpoint of the most frequent of ${l.profile_bins ?? "—"} load bins per clock time · computed by model`
            : `Percentile P${l.profile_percentile ?? "—"} per clock time · computed by model`
        }
        x={x}
        xLabel="t"
        xUnit="h"
        plotHeight={280}
        zoomable
        empty={
          data
            ? undefined
            : current && result.error
              ? result.error
              : `Complete file, columns, interval, and ${binned ? "number of bins" : "percentile"} to build profile.`
        }
        plots={[
          {
            title: "Load",
            unit: "MW",
            series: [{ key: "load", label, color: SERIES.blue, values: data?.values ?? [] }],
          },
        ]}
        titleBlock={{
          middle: "Chart: Daily load profile",
          right: l.source === "upload" ? `Source: ${l.upload_name}` : `Source: ${l.project_path || "—"}`,
        }}
      />
    </>
  );
}
