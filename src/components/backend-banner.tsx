"use client";

import { useEffect, useState } from "react";
import { PlugZap } from "lucide-react";
import { ApiError, api } from "@/lib/api";

// One notice for the whole app while the FastAPI bridge is unreachable; rechecks every 5 s.
export function BackendBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const check = () =>
      api
        .runs()
        .then(() => !cancelled && setOffline(false))
        .catch((e) => {
          if (cancelled) return;
          const down = e instanceof ApiError && e.offline;
          setOffline(down);
          if (down) timer = setTimeout(check, 5000);
        });
    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  if (!offline) return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-md bg-amber-100 px-4 py-3 shadow-[0_0_0_1px_var(--color-amber-400)]">
      <PlugZap size={16} className="mt-0.5 shrink-0 text-amber-900" aria-hidden />
      <div className="text-copy-13 text-amber-1000">
        <p className="font-medium">Backend model belum berjalan</p>
        <p>
          Jalankan <code className="rounded bg-background-100/70 px-1">04_Dashboard\backend\start.ps1</code> di PowerShell. Data
          template, pratinjau file, dan run model aktif setelah backend tersambung; halaman ini memeriksa ulang otomatis.
        </p>
      </div>
    </div>
  );
}
