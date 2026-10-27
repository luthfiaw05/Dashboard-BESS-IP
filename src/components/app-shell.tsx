"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { BackendBanner } from "@/components/backend-banner";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/login";

  if (isLoginPage) {
    return <main className="h-screen w-full overflow-hidden bg-white">{children}</main>;
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row bg-background-100">
      <Sidebar />
      <main className="min-w-0 flex-1 transition-[padding,margin] duration-300 ease-in-out">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-10">
          <BackendBanner />
          {children}
        </div>
      </main>
    </div>
  );
}
