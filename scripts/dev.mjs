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
if (!(await backendUp())) {
  if (existsSync(python)) {
    console.log("[dev] starting model backend on :8010");
    children.push(
      spawn(python, ["-m", "uvicorn", "main:api", "--host", "127.0.0.1", "--port", "8010"], {
        cwd: backendDir,
        stdio: "inherit",
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
      }),
    );
  } else {
    console.warn(`[dev] backend venv not found at ${python}`);
  }
}

const next = spawn(process.execPath, [resolve(import.meta.dirname, "..", "node_modules", "next", "dist", "bin", "next"), "dev"], {
  stdio: "inherit",
});
children.push(next);

const stop = () => children.forEach((c) => c.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", (code) => {
  stop();
  process.exit(code ?? 0);
});
