import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AppStateProvider } from "@/components/app-state";
import { BackendBanner } from "@/components/backend-banner";
import { Sidebar } from "@/components/sidebar";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Dashboard BESS IP",
  description: "Simulasi dan optimasi sizing BESS – PLN Indonesia Power × UP2M DTE FT UI",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <AppStateProvider>
          <div className="flex min-h-screen flex-col lg:flex-row">
            <Sidebar />
            <main className="min-w-0 flex-1">
              <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-10">
                <BackendBanner />
                {children}
              </div>
            </main>
          </div>
        </AppStateProvider>
      </body>
    </html>
  );
}
