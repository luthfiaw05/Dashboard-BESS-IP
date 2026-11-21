import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_MAX_AGE, authConfigured, checkCredentials, createSession } from "@/lib/session";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// True when the dashboard is opened on this computer (no credentials needed there).
function isLocal(request: Request): boolean {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  return LOCAL_HOSTS.has(host) &&!request.headers.get("cf-connecting-ip");
}

// POST signs in (JSON { username, password }, or { local: true } on this computer), DELETE signs out.
export async function POST(request: Request) {
  if (isLocal(request)) {
    (await cookies()).set(SESSION_COOKIE, await createSession(), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    return Response.json({ ok: true });
  }
  if (!authConfigured()) {
    return Response.json(
      { detail: "Sign-in is not configured on the server (DASHBOARD_USERNAME, DASHBOARD_PASSWORD, SESSION_SECRET)." },
      { status: 503 },
    );
  }
  let body: { username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ detail: "Invalid request." }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!(await checkCredentials(username, password))) {
    return Response.json({ detail: "Invalid username or password. Please try again." }, { status: 401 });
  }
  (await cookies()).set(SESSION_COOKIE, await createSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return Response.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
