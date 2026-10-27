"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAppState } from "@/components/app-state";
import { Button, Card, Notice, PageHeader } from "@/components/ui";
import { api, errorText, type RunListItem } from "@/lib/api";
import { OPTIMIZATION_MODES } from "@/lib/model";

export default function HistoryPage() {
  const { setSelectedRunId, activeRun } = useAppState();
  const router = useRouter();
  const [runs, setRuns] = useState<RunListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .runs()
      .then(setRuns)
      .catch((e) => setError(errorText(e)));
  }, [activeRun?.status]);

  return (
    <>
      <PageHeader crumb="Hasil" title="Riwayat run" description="Setiap run tersimpan di 04_Dashboard/runs beserta salinan input dan outputnya." />
      {error && <Notice tone="error">{error}</Notice>}
      <Card bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-label-13">
            <thead className="bg-background-200 text-gray-900">
              <tr>
                {["Run", "Dibuat", "Load source", "Optimization mode", "Solver outcome", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-2 text-left font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {runs?.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-copy-13 text-gray-900">
                    Belum ada run.
                  </td>
                </tr>
              )}
              {runs?.map((r) => (
                <tr key={r.run_id} className="border-t border-gray-alpha-400">
                  <td className="px-4 py-2 font-medium">{r.run_id}</td>
                  <td className="px-4 py-2 tabular-nums text-gray-900">{r.created_at?.slice(0, 19).replace("T", " ") ?? "—"}</td>
                  <td className="px-4 py-2">{r.load_source ?? "—"}</td>
                  <td className="px-4 py-2">{OPTIMIZATION_MODES.find((m) => m.value === r.optimization_mode)?.label ?? "—"}</td>
                  <td className="px-4 py-2">{r.termination_condition ?? r.solver_status ?? "—"}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex items-center gap-1.5 ${r.status === "failed" ? "text-red-900" : r.status === "running" ? "text-blue-900" : "text-green-900"}`}
                    >
                      <span
                        className={`size-2 rounded-full ${r.status === "failed" ? "bg-red-700" : r.status === "running" ? "bg-blue-700" : "bg-green-700"}`}
                        aria-hidden
                      />
                      {{ done: "Selesai", failed: "Gagal", running: "Berjalan" }[r.status] ?? r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right">
                    {r.status === "done" && (
                      <Button
                        variant="tertiary"
                        onClick={() => {
                          setSelectedRunId(r.run_id);
                          router.push("/");
                        }}
                      >
                        Lihat hasil
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
