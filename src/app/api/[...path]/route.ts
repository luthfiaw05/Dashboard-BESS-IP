import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Server-side proxy from /api/* to the local model backend (04_Dashboard/backend,
// started by backend/start.ps1 on port 8010; 8000 is taken by Docker Desktop).
const BACKEND = (process.env.BESS_API_URL || "http://127.0.0.1:8010").replace(/\/$/, "");
const KEY = process.env.BESS_API_KEY;

// Uploads and full-year results can take a while.
export const maxDuration = 120;

async function forward(request: NextRequest, ctx: RouteContext<"/api/[...path]">) {
  // proxy.ts lets /api through, so the sign-in check happens here.
  if (!(await verifySession(request.cookies.get(SESSION_COOKIE)?.value))) {
    return Response.json({ detail: "Sign in to use the model backend." }, { status: 401 });
  }
  const { path } = await ctx.params;
  const url = `${BACKEND}/api/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  const headers = new Headers();
  const type = request.headers.get("content-type");
  if (type) headers.set("content-type", type);
  if (KEY) headers.set("x-bess-key", KEY);

  let res: Response;
  try {
    res = await fetch(url, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      signal: AbortSignal.timeout(115_000),
    });
  } catch {
    // Plain-text 502: the dashboard reports this as "model computer not reachable".
    return new Response("Model backend not reachable", { status: 502, headers: { "content-type": "text/plain" } });
  }
  return new Response(res.body, {
    status: res.status,
    headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
  });
}

export const GET = forward;
export const POST = forward;
