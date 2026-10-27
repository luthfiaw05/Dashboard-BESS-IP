"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppState } from "@/components/app-state";
import { Card, EmptyState, Field, Notice, NumInput, PageHeader, Segmented, SettingRow, SourceBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { annualizationFactor, fmt, type Form } from "@/lib/model";

export default function SolverPage() {
  const { form, update, activeRun, runError, cloudSave } = useAppState();
  const s = form.solver;
  const set = (patch: Partial<Form["solver"]>) => update((f) => ({ ...f, solver: { ...f.solver, ...patch } }));
  const rolling = form.optimization_mode === "rolling_horizon_fixed_bess";
  const warm = form.optimization_mode === "full_horizon_no_bess_mip_start";
  const annual = annualizationFactor(form);
  const running = activeRun?.status === "running";
  const [gurobi, setGurobi] = useState<{ available: boolean; detail: string } | null>(null);

  useEffect(() => {
    api
      .health()
      .then((h) => setGurobi(h.gurobi))
      .catch(() => {});
  }, []);

  return (
    <>
      <PageHeader
        crumb="Solver"
        title="Jalankan model"
        description="Atur solver lalu jalankan simulasi. Setiap run disimpan di 04_Dashboard/runs beserta salinan inputnya."
        actions={<SourceBadge path={form.sources.settings} />}
      />
      {gurobi && !gurobi.available && s.solver === "gurobi" && (
        <Notice tone="warning">
          <p className="font-medium">Lisensi Gurobi penuh belum terpasang</p>
          <p>
            Versi pip Gurobi dibatasi 2.000 variabel, sehingga run sizing BESS akan gagal. Pasang lisensi akademik gratis (gurobi.com →
            Academic, dari jaringan UI) lalu jalankan <code>grbgetkey</code>, atau pilih SCIP (open source, tanpa lisensi).
          </p>
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Solver" description="Program optimasi dan penalti beban tak terlayani.">
          <div className="flex flex-col">
            <SettingRow
              label="Solver"
              param="solver"
              help={
                s.solver === "scip"
                  ? "Open source, tanpa lisensi. Lebih lambat dari Gurobi; warm start tidak tersedia."
                  : s.solver === "highs"
                    ? "Hanya bila semua α = 0 (biaya linear)."
                    : gurobi
                      ? gurobi.available
                        ? "Lisensi Gurobi terdeteksi."
                        : "Lisensi Gurobi terbatas (maks. 2.000 variabel)."
                      : "Biaya dengan α ≠ 0 memerlukan Gurobi atau SCIP."
              }
            >
              <Segmented
                ariaLabel="Solver"
                value={s.solver}
                options={[
                  { value: "gurobi", label: "Gurobi" },
                  { value: "scip", label: "SCIP" },
                  { value: "highs", label: "HiGHS" },
                ]}
                onChange={(v) => set({ solver: v })}
              />
            </SettingRow>
            <SettingRow label="Penalti beban tak terlayani" param="load_shedding_penalty_per_mwh">
              <div className="w-44">
                <Field unit="$/MWh">
                  <NumInput
                    ariaLabel="Penalti beban tak terlayani"
                    value={s.load_shedding_penalty_per_mwh}
                    min={0}
                    onChange={(v) => set({ load_shedding_penalty_per_mwh: v })}
                  />
                </Field>
              </div>
            </SettingRow>
            <SettingRow label="Faktor anualisasi" param="annualization_factor" help="Otomatis: 365 × 24 ÷ durasi.">
              <span className="text-heading-16 tabular-nums">{annual === null ? "—" : `${fmt(annual)}×`}</span>
            </SettingRow>
          </div>
        </Card>

        <Card title="Batas solver" description="Kapan solver berhenti mencari solusi yang lebih baik.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Batas waktu" param="time_limit_seconds" unit="detik" help="0 = tanpa batas">
              <NumInput value={s.time_limit_seconds} min={0} max={7200} step={1} onChange={(v) => set({ time_limit_seconds: v })} />
            </Field>
            <Field label="MIP gap relatif" param="mip_gap" unit="fraksi" help="0,0005 = 0,05%">
              <NumInput value={s.mip_gap} min={0} max={1} onChange={(v) => set({ mip_gap: v })} />
            </Field>
            {warm && (
              <Field label="Batas waktu solve awal tanpa BESS" param="no_bess_warm_start_time_limit_seconds" unit="detik" help="0 = tanpa batas">
                <NumInput
                  value={s.no_bess_seed_time_limit_seconds}
                  min={0}
                  max={7200}
                  step={1}
                  onChange={(v) => set({ no_bess_seed_time_limit_seconds: v })}
                />
              </Field>
            )}
          </div>
        </Card>

        {rolling && (
          <Card
            title="Rolling horizon"
            description="Mode ini tidak mengoptimasi ukuran BESS. Biaya investasi BESS tidak masuk objektif."
            className="lg:col-span-2"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Daya BESS tetap" param="fixed_bess_power_mw" unit="MW">
                <NumInput
                  value={s.fixed_bess_power_mw}
                  min={0}
                  max={form.bess.p_nom_max_mw ?? undefined}
                  disabled={!form.bess.enabled}
                  onChange={(v) => set({ fixed_bess_power_mw: v })}
                />
              </Field>
              <Field label="Energi BESS (daya × durasi)" param="fixed_bess_energy_mwh">
                <span className="flex h-8 items-center rounded-sm bg-background-200 px-2.5 text-label-13 tabular-nums shadow-border">
                  {s.fixed_bess_power_mw !== null && form.bess.max_hours !== null ? `${fmt(s.fixed_bess_power_mw * form.bess.max_hours)} MWh` : "—"}
                </span>
              </Field>
              <Field label="Jumlah jendela" param="rolling_horizon_windows" unit="2–100">
                <NumInput value={s.rolling_horizon_windows} min={2} max={100} step={1} onChange={(v) => set({ rolling_horizon_windows: v })} />
              </Field>
              <Field label="Overlap look-ahead" param="rolling_horizon_overlap_hours" unit="jam">
                <NumInput value={s.rolling_horizon_overlap_hours} min={0} max={720} onChange={(v) => set({ rolling_horizon_overlap_hours: v })} />
              </Field>
            </div>
          </Card>
        )}
      </div>

      <div id="status" className="scroll-mt-6">
        <Card
          title="Status run"
          description="Model memeriksa semua input saat run dimulai; pesan kesalahan ditampilkan di sini."
          aside={activeRun && <RunBadge status={activeRun.status} phase={activeRun.phase} />}
        >
          <div className="flex flex-col gap-4">
            {runError && <Notice tone="error">{runError}</Notice>}
            {!activeRun && !runError && (
              <EmptyState title="Belum ada run pada sesi ini">Tekan “Jalankan model” di kanan atas setelah semua input terisi.</EmptyState>
            )}
            {activeRun && (
              <>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-label-13">
                  <span>
                    Run <code className="text-[12px]">{activeRun.run_id}</code>
                  </span>
                  {activeRun.elapsed_seconds !== null && <span className="tabular-nums text-gray-900">{fmt(activeRun.elapsed_seconds)} detik</span>}
                  {activeRun.status === "done" && (
                    <Link href="/" className="font-medium text-blue-900 hover:underline">
                      Lihat hasil →
                    </Link>
                  )}
                  {cloudSave?.runId === activeRun.run_id && (
                    <span className={cloudSave.status === "failed" ? "text-red-900" : "text-gray-900"}>
                      {cloudSave.status === "saving" ? "Menyimpan ke Supabase…" : cloudSave.status === "saved" ? "Tersimpan di Supabase" : "Gagal menyimpan ke Supabase"}
                    </span>
                  )}
                </div>
                {cloudSave?.runId === activeRun.run_id && cloudSave.error && <Notice tone="warning">{cloudSave.error}</Notice>}
                {activeRun.error && <Notice tone="error">{activeRun.error}</Notice>}
                {activeRun.messages.length > 0 && (
                  <ol className="flex flex-col gap-1 text-label-13 text-gray-900">
                    {activeRun.messages.map((m, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="w-5 shrink-0 text-right tabular-nums text-gray-700">{i + 1}</span>
                        {m}
                      </li>
                    ))}
                  </ol>
                )}
                <details open={running}>
                  <summary className="cursor-pointer text-label-13 font-medium">Log solver</summary>
                  <pre className="mt-2 max-h-96 overflow-auto rounded-md bg-background-200 p-3 text-[12px] leading-5 shadow-border">
                    {activeRun.solver_log || "Log solver muncul setelah PyPSA/Linopy selesai menulis model."}
                  </pre>
                </details>
              </>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}

function RunBadge({ status, phase }: { status: string; phase: string }) {
  const tone =
    status === "running" ? "bg-blue-100 text-blue-900" : status === "done" ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900";
  const dot = status === "running" ? "bg-blue-700 animate-pulse" : status === "done" ? "bg-green-700" : "bg-red-700";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-label-12 font-medium ${tone}`}>
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
      {status === "running" ? phase : status === "done" ? "Selesai" : "Gagal"}
    </span>
  );
}
