"use client";

import { useEffect, useState } from "react";
import { api, errorText, type LoadSpec } from "@/lib/api";
import type { Form } from "@/lib/model";

// The delimiter is always detected from the file by the backend (sent as "").
export function loadSpec(form: Form): LoadSpec | null {
  const l = form.load;
  if (l.source === "project" && l.project_path) return { source: "project", project_path: l.project_path, delimiter: "" };
  if (l.source === "upload" && l.upload_id)
    return { source: "upload", upload_id: l.upload_id, upload_name: l.upload_name, upload_sha256: l.upload_sha256 ?? "", delimiter: "" };
  return null;
}

type Info = {
  columns: string[];
  row_count: number;
  preview: unknown[][];
  delimiter?: string;
  // Column indexes that read as dates / numbers (absent from older backends).
  date_columns?: number[];
  numeric_columns?: number[];
  // Most common step between timestamps, in minutes.
  interval_minutes?: number | null;
};

// Columns, row count and the first 8 rows of the selected load CSV.
export function useLoadFile(form: Form) {
  const spec = loadSpec(form);
  const key = spec ? JSON.stringify(spec) : "";
  const [state, setState] = useState<{ key: string; info: Info | null; error: string | null }>({
    key: "",
    info: null,
    error: null,
  });

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    api
      .inspect(JSON.parse(key))
      .then((info) => !cancelled && setState({ key, info, error: null }))
      .catch((e) => !cancelled && setState({ key, info: null, error: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const current = state.key === key && key !== "";
  return { spec, info: current ? state.info : null, error: current ? state.error : null, loading: !!key && !current };
}
