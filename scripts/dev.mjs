// Starts the model backend (port 8010) if it isn't already up, then Next.js dev.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const backendDir = resolve(import.meta.dirname, "..", "..", "backend");
const python = resolve(backendDir, ".venv", "Scripts", "python.exe");

async function backendUp() {
  try {
    const r = await fetch("http://127.0.0.1:8010/api/health", { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

const children = [];
let stopping = false;
let backend = null;

// Start the backend and bring it back whenever it exits, so the dashboard never loses it.
function startBackend() {
  console.log("[dev] starting model backend on :8010");
  backend = spawn(python, ["-m", "uvicorn", "main:api", "--host", "127.0.0.1", "--port", "8010"], {
    cwd: backendDir,
    stdio: "inherit",
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
  });
  backend.on("exit", async () => {
    if (stopping) return;
    await new Promise((r) => setTimeout(r, 2000));
    if (!stopping && !(await backendUp())) startBackend();
  });
}

if (!(await backendUp())) {
  if (existsSync(python)) startBackend();
  else console.warn(`[dev] backend venv not found at ${python}`);
}

const next = spawn(process.execPath, [resolve(import.meta.dirname, "..", "node_modules", "next", "dist", "bin", "next"), "dev"], {
  stdio: "inherit",
});
children.push(next);

const stop = () => {
  stopping = true;
  children.forEach((c) => c.kill());
  backend?.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", (code) => {
  stop();
  process.exit(code ?? 0);
});
