"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Lock, Eye, EyeOff, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    // Validate credentials
    const trimmedUser = username.trim();
    if (trimmedUser === "admin" && password === "admin123") {
      // Set session cookie and local storage
      document.cookie = "bess_session=admin; path=/; max-age=86400; SameSite=Lax";
      try {
        localStorage.setItem("bess_session", "admin");
      } catch {}

      // Redirect to home dashboard
      router.push("/");
      router.refresh();
    } else {
      setIsLoading(false);
      setError("Username atau password salah. Silakan coba lagi.");
    }
  };

  return (
    <div className="flex h-screen w-full flex-col lg:flex-row bg-white overflow-hidden">
      {/* Left Column: Login Form */}
      <div className="flex w-full flex-1 flex-col justify-center px-6 py-6 sm:px-12 md:px-16 lg:w-1/2 lg:px-16 xl:px-24 h-full overflow-hidden">
        <div className="mx-auto w-full max-w-[380px]">
          {/* Institution Logos */}
          <div className="flex items-center gap-5">
            <div className="flex items-center justify-center">
              <Image
                src="/LOGO/UP2M.svg"
                alt="Universitas Indonesia"
                width={70}
                height={90}
                priority
                className="h-[64px] sm:h-[72px] w-auto object-contain"
              />
            </div>
            <div className="flex items-center justify-center">
              <Image
                src="/LOGO/PLN.svg"
                alt="PLN"
                width={72}
                height={72}
                priority
                className="h-[64px] w-[64px] sm:h-[72px] sm:w-[72px] object-contain rounded-sm"
              />
            </div>
          </div>

          {/* Heading */}
          <div className="mt-6 sm:mt-7 flex items-center gap-3">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#5569F2] shadow-sm">
              <Lock className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Masuk</h1>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5">
            <div>
              <label htmlFor="username" className="block text-xs font-medium text-[#64748B] mb-1.5">
                Username
              </label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                required
                autoComplete="username"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#1E293B] placeholder-[#94A3B8] outline-none transition-all focus:border-[#5569F2] focus:ring-4 focus:ring-[#EEF2FF]"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-[#64748B] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  required
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 pr-11 text-sm text-[#1E293B] placeholder-[#94A3B8] outline-none transition-all focus:border-[#5569F2] focus:ring-4 focus:ring-[#EEF2FF]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-[#94A3B8] hover:text-[#475569] transition-colors"
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-1 w-full rounded-lg bg-[#5B6EF5] py-2.5 px-4 text-center text-sm font-medium text-white shadow-sm transition-all hover:bg-[#4B5EE5] active:bg-[#3D4FD6] disabled:opacity-70 cursor-pointer"
            >
              {isLoading ? "Memproses..." : "Masuk"}
            </button>
          </form>

          {/* Quick Demo Credentials Reminder */}
          <div className="mt-5 rounded-lg bg-slate-50 border border-slate-100 py-2 px-3 text-center text-xs text-slate-500">
            Kredensial demo: <span className="font-semibold text-slate-700">admin</span> / <span className="font-semibold text-slate-700">admin123</span>
          </div>
        </div>
      </div>

      {/* Right Column: Graphic Artwork */}
      <div className="relative hidden w-full lg:flex lg:w-1/2 h-full bg-[#0371D2] overflow-hidden select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/Artstyle/Login Graph.svg"
          alt="BESS PLTS System Graphic"
          className="h-full w-full object-cover object-center pointer-events-none"
        />
      </div>
    </div>
  );
}
