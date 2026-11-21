"use client";

import { usePathname } from "next/navigation";
import { CollapseProvider } from "@/components/collapse";
import { HelpButton } from "@/components/help-button";
import { Sidebar } from "@/components/sidebar";
import { SmoothScroll } from "@/components/smooth-scroll";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/login";

  if (isLoginPage) {
    return <main className="h-screen w-full overflow-hidden bg-white">{children}</main>;
  }

  return (
    <div className="app-frame flex min-h-screen flex-col lg:flex-row bg-background-100">
      <Sidebar />
      <main className="min-w-0 flex-1 transition-[padding,margin] duration-300 ease-in-out">
        <SmoothScroll>
          <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-10">
            {/* Keyed by page so each page opens with every section expanded. */}
            <CollapseProvider key={pathname}>
              <div className="animate-page flex flex-col gap-6">{children}</div>
            </CollapseProvider>
          </div>
        </SmoothScroll>
      </main>
      <HelpButton />
    </div>
  );
}
