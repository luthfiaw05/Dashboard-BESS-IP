"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2, LogIn } from "lucide-react";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
const isLocalHost = () => LOCAL_HOSTS.includes(window.location.hostname);

export default function LoginPage() {
  // null during server render; decided on the client.
  const local = useSyncExternalStore(() => () => {}, isLocalHost, () => null);
  if (local === null) return <LoadingScreen />;
  return local ? <LocalSignIn /> : <CredentialsForm />;
}

// On this computer: no credentials, just a loading screen while the session is set.
function LocalSignIn() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const start = Date.now();
    fetch("/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ local: true }) })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.detail ?? "Could not open the dashboard.");
        await new Promise((r) => setTimeout(r, Math.max(0, 1200 - (Date.now() - start))));
        if (!cancelled) {
          router.replace("/");
          router.refresh();
        }
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [router]);
  return <LoadingScreen error={error} />;
}

function LoadingScreen({ error }: { error?: string | null }) {
  return (
    <div className="flex h-screen w-full flex-col items-center justify-center gap-8 bg-white px-6">
      <div className="flex items-center gap-4">
        <Image src="/LOGO/Logo%20PLN%20Indonesia%20Power.svg" alt="PLN Indonesia Power" width={194} height={48} priority className="h-12 w-auto object-contain" />
        <Image src="/LOGO/UP2MUI%20DTE.svg" alt="UP2M DTE FT UI" width={36} height={48} priority className="h-12 w-auto object-contain" />
      </div>
      <p className="text-center text-[20px] leading-7 font-semibold tracking-tight text-gray-1000">
        BESS Optimization for the Flexibility of Coal PP
      </p>
      {error ? (
        <div role="alert" className="flex items-center gap-2 rounded-md bg-red-100 px-3 py-2 text-copy-13 text-red-1000 shadow-[0_0_0_1px_var(--color-red-400)]">
          <AlertCircle size={15} className="shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-copy-14 text-gray-700" role="status">
          <Loader2 size={18} className="animate-spin text-blue-700" aria-hidden />
          Loading dashboard…
        </div>
      )}
    </div>
  );
}

function CredentialsForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    // The server checks the credentials and sets an HttpOnly session cookie (src/app/auth/route.ts).
    try {
      const res = await fetch("/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        router.push("/");
        router.refresh();
        return;
      }
      const body = await res.json().catch(() => null);
      setError(body?.detail ?? "Sign-in failed. Please try again.");
    } catch {
      setError("The server cannot be reached. Please try again.");
    }
    setIsLoading(false);
  };

  return (
    <div className="flex h-screen w-full flex-col lg:flex-row bg-white overflow-hidden">
      {/* Left column: sign-in form, in the dashboard's own style (tokens from globals.css). */}
      <div className="flex h-full w-full flex-1 flex-col px-6 py-8 sm:px-12 lg:w-1/2 lg:px-16 xl:px-24">
        <div className="mx-auto flex w-full max-w-[360px] flex-1 flex-col justify-center">
          <div className="flex items-center gap-4">
            <Image
              src="/LOGO/Logo%20PLN%20Indonesia%20Power.svg"
              alt="PLN Indonesia Power"
              width={194}
              height={48}
              priority
              className="h-12 w-auto object-contain"
            />
            <Image
              src="/LOGO/UP2MUI%20DTE.svg"
              alt="UP2M DTE FT UI"
              width={36}
              height={48}
              priority
              className="h-12 w-auto object-contain"
            />
          </div>

          <h1 className="mt-8 text-[28px] leading-9 font-semibold tracking-tight text-gray-1000">
            BESS Optimization for the Flexibility of Coal PP
          </h1>

          <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-13 font-medium text-gray-1000">Username</span>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
                autoFocus
                className="h-10 w-full rounded-sm bg-background-100 px-3 text-label-14 text-gray-1000 shadow-border outline-none transition-shadow focus-visible:shadow-focus"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-13 font-medium text-gray-1000">Password</span>
              <span className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="h-10 w-full rounded-sm bg-background-100 px-3 pr-10 text-label-14 text-gray-1000 shadow-border outline-none transition-shadow focus-visible:shadow-focus"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-gray-700 hover:text-gray-1000"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                </button>
              </span>
            </label>

            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-md bg-red-100 px-3 py-2 text-copy-13 text-red-1000 shadow-[0_0_0_1px_var(--color-red-400)]">
                <AlertCircle size={15} className="shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-blue-700 px-4 text-button-14 text-background-100 transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-70"
            >
              <LogIn size={16} aria-hidden />
              {isLoading ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>
      </div>

      {/* Right Column: Graphic Artwork */}
      <div className="relative hidden w-full lg:flex lg:w-1/2 h-full bg-[#0371D2] overflow-hidden select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/Artstyle/Art.svg"
          alt="BESS PLTS System Graphic"
          className="h-full w-full object-cover object-center pointer-events-none"
        />
      </div>
    </div>
  );
}
