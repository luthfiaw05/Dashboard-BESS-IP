"use client";

import { useEffect, useState } from "react";
import { Upload } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { PfChart, SERIES } from "@/components/pf-chart";
import {
  Button,
  Card,
  Field,
  Notice,
  NumInput,
  PageHeader,
  Segmented,
  Select,
  SettingRow,
  SourceBadge,
  TextInput,
} from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { OPTIMIZATION_MODES, annualizationFactor, fmt, type Form, type OptimizationMode } from "@/lib/model";
import { applySettings, useTemplates } from "@/lib/templates";
import { useLoadFile } from "@/lib/use-load-file";

const MODE_TEXT: Record<OptimizationMode, { title: string; help: string }> = {
  full_horizon_bess_sizing: {
    title: "Optimasi kapasitas BESS",
    help: "Satu solve untuk seluruh periode; optimizer memilih daya BESS.",
  },
  rolling_horizon_fixed_bess: {
    title: "Kapasitas BESS tetap",
    help: "Dispatch per jendela waktu (rolling horizon) dengan daya BESS yang Anda tetapkan.",
  },
  full_horizon_no_bess_mip_start: {
    title: "Warm start tanpa BESS",
    help: "Solve tanpa BESS dulu sebagai titik awal, lalu optimasi kapasitas BESS.",
  },
};

const DELIMITERS = [
  { value: ";", label: "; titik koma" },
  { value: ",", label: ", koma" },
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
        crumb="Data beban"
        title="Data beban & periode"
        description="Pilih metode simulasi, file profil beban, kolom yang dibaca model, dan rentang waktu simulasi."
        actions={
          <>
            <SourceBadge path={form.sources.settings} />
            <Button disabled={!templates} onClick={() => templates && update((f) => applySettings(f, templates))}>
              Isi dari settings.toml
            </Button>
          </>
        }
      />
      {templateError && <Notice tone="error">{templateError}</Notice>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Metode simulasi" description="Menentukan apakah kapasitas BESS dioptimasi atau ditetapkan.">
          <div role="radiogroup" aria-label="Mode optimasi" className="flex flex-col gap-2">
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

        <Card title="Sumber data beban" description="File CSV dengan deret waktu beban. Model hanya membaca kolom yang Anda pilih.">
          <div className="flex flex-col gap-5">
            <SettingRow label="Asal file" param="load.source">
              <Segmented
                ariaLabel="Asal file"
                value={l.source}
                options={[
                  { value: "project", label: "Folder model" },
                  { value: "upload", label: "Unggah CSV" },
                ]}
                onChange={(v) => setLoad({ source: v })}
              />
            </SettingRow>
            {l.source === "project" && (
              <Field label="File beban" param="files.load">
                <Select
                  value={l.project_path}
                  options={(templates?.load_files ?? []).map((p) => ({ value: p, label: p }))}
                  placeholder={templates ? "Pilih file…" : "Daftar file belum tersedia"}
                  onChange={(v) => setLoad({ project_path: v })}
                />
              </Field>
            )}
            {l.source === "upload" && <UploadBox onUploaded={(u) => setLoad(u)} current={l.upload_name} />}
            <Field label="Pemisah kolom" param="load.delimiter">
              <div className="flex flex-wrap items-center gap-3">
                <Segmented
                  ariaLabel="Pemisah kolom"
                  value={knownDelimiter ? l.delimiter : ""}
                  options={DELIMITERS}
                  onChange={(v) => setLoad({ delimiter: v })}
                />
                {!knownDelimiter && l.delimiter && (
                  <div className="w-20">
                    <TextInput ariaLabel="Pemisah lain" value={l.delimiter} onChange={(v) => setLoad({ delimiter: v })} />
                  </div>
                )}
              </div>
            </Field>
            {file.error && <Notice tone="error">{file.error}</Notice>}
            {file.info && (
              <p className="text-label-12 text-gray-900">
                Terbaca {file.info.row_count.toLocaleString("id-ID")} baris · {file.info.columns.length} kolom
              </p>
            )}
          </div>
        </Card>

        <Card title="Profil beban" description="Kolom yang dibaca dan cara profil dibentuk.">
          <div className="flex flex-col gap-5">
            <SettingRow
              label="Jenis profil"
              param="load.profile_mode"
              help={
                statistical
                  ? "Persentil yang sama pada setiap jam dari seluruh hari: satu hari representatif."
                  : l.profile_mode === "chronological"
                    ? "Deret waktu apa adanya sesuai periode simulasi."
                    : undefined
              }
            >
              <Segmented
                ariaLabel="Jenis profil"
                value={l.profile_mode}
                options={[
                  { value: "chronological", label: "Kronologis" },
                  { value: "daily_percentile", label: "Persentil harian" },
                ]}
                onChange={(v) => setLoad({ profile_mode: v })}
              />
            </SettingRow>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kolom waktu" param="load.timestamp_column">
                <Select
                  value={l.timestamp_column}
                  options={columns}
                  disabled={!columns.length}
                  placeholder={columns.length ? "Pilih…" : "Pilih file dulu"}
                  onChange={(v) => setLoad({ timestamp_column: v })}
                />
              </Field>
              <Field label="Kolom beban (MW)" param="load.load_column">
                <Select
                  value={l.load_column}
                  options={columns}
                  disabled={!columns.length}
                  placeholder={columns.length ? "Pilih…" : "Pilih file dulu"}
                  onChange={(v) => setLoad({ load_column: v })}
                />
              </Field>
              <Field label="Interval data" param="load.interval_minutes" unit="menit">
                <NumInput value={l.interval_minutes} min={1} max={1440} step={1} onChange={(v) => setLoad({ interval_minutes: v })} />
              </Field>
              {statistical && (
                <Field label="Persentil beban" param="load.profile_percentile" unit="P%" help="90 = P90">
                  <NumInput value={l.profile_percentile} min={0} max={100} onChange={(v) => setLoad({ profile_percentile: v })} />
                </Field>
              )}
            </div>
          </div>
        </Card>

        <Card title="Periode simulasi" description="Rentang waktu yang dimodelkan dan faktor anualisasi biaya.">
          <div className="flex flex-col gap-5">
            {statistical ? (
              <p className="text-copy-13 text-gray-900">Profil persentil harian selalu memodelkan tepat 24 jam.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Mulai" param="load.start" help="Kosong = baris pertama file">
                  <input
                    type="datetime-local"
                    className="h-8 w-full rounded-sm bg-background-100 px-2.5 text-label-13 shadow-border outline-none focus-visible:shadow-focus"
                    value={l.start ? l.start.replace(" ", "T").slice(0, 16) : ""}
                    onChange={(e) => setLoad({ start: e.target.value ? e.target.value.replace("T", " ") + ":00" : "" })}
                  />
                </Field>
                <Field label="Durasi" param="load.duration_hours" unit="jam" help="Kosong = seluruh baris file">
                  <TextInput value={l.duration_hours} onChange={(v) => setLoad({ duration_hours: v })} />
                </Field>
              </div>
            )}
            <div className="flex items-center justify-between rounded-md bg-background-200 px-4 py-3 shadow-border">
              <div>
                <p className="text-label-13 font-medium" title="annualization_factor">
                  Faktor anualisasi
                </p>
                <p className="text-label-12 text-gray-900">Otomatis: 365 × 24 ÷ durasi (jam)</p>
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
          <span className="block truncate text-label-14 font-medium">{current || "Profil beban"}</span>
          <span className="block text-label-12 text-gray-900">
            {current ? "Terunggah. Klik untuk mengganti file." : "Format .csv, satu baris per interval waktu"}
          </span>
        </span>
        <span className="inline-flex h-8 shrink-0 items-center gap-2 rounded-sm bg-background-100 px-3 text-button-14 shadow-border">
          <Upload size={14} aria-hidden />
          {busy ? "Mengunggah…" : "Unggah file"}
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
      title="Pratinjau data"
      description={`${name} · ${info.row_count.toLocaleString("id-ID")} baris · ${info.columns.length} kolom · 8 baris pertama`}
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
        title="Profil beban harian"
        description={`Persentil P${l.profile_percentile ?? "—"} pada setiap jam · dihitung oleh model`}
        x={x}
        xLabel="t"
        xUnit="h"
        plotHeight={280}
        empty={data ? undefined : "Lengkapi file, kolom, interval dan persentil untuk membangun profil."}
        plots={[
          {
            title: "Beban",
            unit: "MW",
            series: [{ key: "load", label: `P${l.profile_percentile ?? ""}`, color: SERIES.blue, values: data?.values ?? [] }],
          },
        ]}
        titleBlock={{
          left: "BESS IP · PLN Indonesia Power × UP2M",
          middle: "Grafik: Profil beban harian",
          right: l.source === "upload" ? `Sumber: ${l.upload_name}` : `Sumber: ${l.project_path || "—"}`,
        }}
      />
    </>
  );
}
