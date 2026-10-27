"use client";

import { useEffect, useState } from "react";
import { api, errorText, type LoadSpec } from "@/lib/api";
import type { Form } from "@/lib/model";

export function loadSpec(form: Form): LoadSpec | null {
  const l = form.load;
  if (!l.delimiter) return null;
  if (l.source === "project" && l.project_path)
    return { source: "project", project_path: l.project_path, delimiter: l.delimiter };
  if (l.source === "upload" && l.upload_id)
    return { source: "upload", upload_id: l.upload_id, upload_name: l.upload_name, delimiter: l.delimiter };
  return null;
}

type Info = { columns: string[]; row_count: number; preview: unknown[][] };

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
