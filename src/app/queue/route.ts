import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Submits a model run to the Supabase queue (function submit_run_request in
// supabase/queue_v2.sql). The database derives the execution target from the payload's
// solver (HiGHS/SCIP -> model computer, Gurobi -> cloud worker) and refuses Gurobi while
// no licensed cloud worker is online. SUPABASE_SECRET_KEY is server-only.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const SECRET = process.env.SUPABASE_SECRET_KEY;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function POST(request: NextRequest) {
  if (!(await verifySession(request.cookies.get(SESSION_COOKIE)?.value))) {
    return Response.json({ detail: "Sign in to run the model." }, { status: 401 });
  }
  if (!URL || !SECRET) {
    return Response.json({ detail: "The run queue is not configured on the server (SUPABASE_SECRET_KEY)." }, { status: 503 });
  }
  let body: { payload?: Record<string, unknown>; idempotency_key?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ detail: "Invalid request." }, { status: 400 });
  }
  const payload = body.payload;
  const key = typeof body.idempotency_key === "string" ? body.idempotency_key : "";
  if (!payload || typeof payload !== "object" || key.length < 8 || key.length > 100) {
    return Response.json({ detail: "Invalid request." }, { status: 400 });
  }
  const load = (payload.load ?? {}) as { source?: string; upload_id?: string };
  const datasetId = load.source === "upload" && UUID.test(load.upload_id ?? "") ? load.upload_id : null;

  const res = await fetch(`${URL}/rest/v1/rpc/submit_run_request`, {
    method: "POST",
    headers: { apikey: SECRET, authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
    body: JSON.stringify({
      p_payload: payload,
      p_idempotency_key: key,
      p_dataset_id: datasetId,
      p_schema_version: typeof payload.schema_version === "number" ? payload.schema_version : null,
      p_model_version: typeof payload.model_version === "string" ? payload.model_version : null,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!res) return Response.json({ detail: "The run queue cannot be reached." }, { status: 502 });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // Database errors look like "CODE: explanation" (see queue_v2.sql).
    const message: string = data?.message ?? "The run could not be queued.";
    const match = /^([A-Z_]+): ([\s\S]*)$/.exec(message);
    return Response.json(
      { detail: match ? match[2] : message, code: match ? match[1] : "QUEUE_ERROR" },
      { status: match ? 409 : 502 },
    );
  }
  return Response.json(data);
}

// Stops a run: DELETE /queue?id=<request id>. A queued run never starts; a running one is
// stopped by its worker within seconds (cancel_run_request in supabase/queue_v4_cancel.sql).
export async function DELETE(request: NextRequest) {
  if (!(await verifySession(request.cookies.get(SESSION_COOKIE)?.value))) {
    return Response.json({ detail: "Sign in to stop a run." }, { status: 401 });
  }
  if (!URL || !SECRET) {
    return Response.json({ detail: "The run queue is not configured on the server (SUPABASE_SECRET_KEY)." }, { status: 503 });
  }
  const id = Number(request.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return Response.json({ detail: "Invalid request." }, { status: 400 });
  const res = await fetch(`${URL}/rest/v1/rpc/cancel_run_request`, {
    method: "POST",
    headers: { apikey: SECRET, authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
    body: JSON.stringify({ p_id: id }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!res) return Response.json({ detail: "The run queue cannot be reached." }, { status: 502 });
  const data = await res.json().catch(() => null);
  if (!res.ok) return Response.json({ detail: data?.message ?? "The run could not be stopped." }, { status: 502 });
  return Response.json(data);
}
