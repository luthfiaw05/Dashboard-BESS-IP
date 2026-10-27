import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AppStateProvider } from "@/components/app-state";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BESS IP Dashboard",
  description: "Simulation and optimization of BESS sizing – PLN Indonesia Power × UP2M DTE FT UI",
  icons: {
    icon: [
      { url: "/LOGO/PLN.svg", type: "image/svg+xml" },
    ],
    shortcut: "/LOGO/PLN.svg",
    apple: "/LOGO/PLN.svg",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <AppStateProvider>
          <AppShell>{children}</AppShell>
        </AppStateProvider>
      </body>
    </html>
  );
}
