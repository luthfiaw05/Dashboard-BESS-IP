"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cloud, HardDrive } from "lucide-react";
import { useAppState } from "@/components/app-state";
import { Button, Card, Notice, PageHeader } from "@/components/ui";
import { cloud, saveRunToCloud, useRunList } from "@/lib/cloud";
import { fmtDateTime } from "@/lib/model";

// Past runs may still carry the retired modes.
const MODE_LABELS: Record<string, string> = {
  full_horizon_bess_sizing: "Optimize BESS capacity",
  rolling_horizon_fixed_bess: "Fixed BESS capacity",
  full_horizon_no_bess_mip_start: "Warm start without BESS",
};

export default function HistoryPage() {
  const { setSelectedRunId, queuedRun } = useAppState();
  const router = useRouter();
  const { entries, localError, cloudError, refresh } = useRunList(`${queuedRun?.id}-${queuedRun?.status}`);
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const save = async (runId: string) => {
    setSaving(runId);
    setSaveError(null);
    try {
      await saveRunToCloud(runId);
      refresh();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <PageHeader
        crumb="History"
        title="Run history"
        description="All saved runs. Open any of them without solving again."
      />
      {localError && <Notice tone="error">{localError}</Notice>}
      {/* local-only: every run is stored on this computer */}
      {cloudError && <Notice tone="error">{cloudError}</Notice>}
      {saveError && <Notice tone="error">{saveError}</Notice>}
      <Card bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-label-13">
            <thead className="bg-background-200 text-gray-900">
              <tr>
                {["Run", "Created", "Load source", "Optimization mode", "Solver outcome", "Status", "Stored", ""].map((h) => (
                  <th key={h} className="px-4 py-2 text-left font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries?.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-copy-13 text-gray-900">
                    No runs yet.
                  </td>
                </tr>
              )}
              {entries?.map((r) => (
                <tr key={r.run_id} className="border-t border-gray-alpha-400">
                  <td className="px-4 py-2 font-medium">{r.run_id}</td>
                  <td className="px-4 py-2 tabular-nums text-gray-900">{fmtDateTime(r.created_at)}</td>
                  <td className="px-4 py-2">{r.load_source ?? "—"}</td>
                  <td className="px-4 py-2">{(r.optimization_mode && MODE_LABELS[r.optimization_mode]) || "—"}</td>
                  <td className="px-4 py-2">
                  {r.solver ? `${r.solver.toUpperCase()} · ` : ""}
                  {r.termination_condition ?? "—"}
                </td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex items-center gap-1.5 ${r.status === "failed" ? "text-red-900" : r.status === "running" ? "text-blue-900" : "text-green-900"}`}
                    >
                      <span
                        className={`size-2 rounded-full ${r.status === "failed" ? "bg-red-700" : r.status === "running" ? "bg-blue-700" : "bg-green-700"}`}
                        aria-hidden
                      />
                      {{ done: "Done", failed: "Failed", running: "Running" }[r.status] ?? r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <span className="inline-flex items-center gap-2 text-gray-900">
                      {r.local && (
                        <span title="Local work folder on the model computer" className="inline-flex items-center gap-1">
                          <HardDrive size={13} aria-hidden /> Local
                        </span>
                      )}
                      {r.cloud && (
                        <span title="Supabase" className="inline-flex items-center gap-1 text-blue-900">
                          <Cloud size={13} aria-hidden /> Cloud
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {r.status === "done" && r.local && !r.cloud && cloud.configured && (
                      <Button size="sm" variant="tertiary" disabled={saving !== null} onClick={() => save(r.run_id)}>
                        {saving === r.run_id ? "Saving…" : "Save to cloud"}
                      </Button>
                    )}
                    {r.status === "done" && (
                      <Button
                        size="sm"
                        variant="tertiary"
                        onClick={() => {
                          setSelectedRunId(r.run_id);
                          router.push("/");
                        }}
                      >
                        View results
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
