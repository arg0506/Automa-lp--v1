"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AutomaLogo from "@/components/ui/AutomaLogo";
import BetaBanner from "@/components/ui/BetaBanner";
import ThemeToggle from "@/components/ui/ThemeToggle";
import type { UserPublic } from "@/lib/automa/types";

interface AuthGateProps {
  onAuthenticated: (user: UserPublic) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: "login" | "register") => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint =
        mode === "register" ? "/api/v1/auth/register" : "/api/v1/auth/login";
      const payload =
        mode === "register" ? { name, email, password } : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { user?: UserPublic; error?: string };
      if (!res.ok || !json.user) {
        setError(json.error || "Authentication failed.");
        return;
      }
      onAuthenticated(json.user);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F6] text-[#1D2425] dark:bg-[#171C1D] dark:text-[#F0F0EF]">
      {/* Consistent Beta testing notice directly above the navbar/split view */}
      <BetaBanner />

      <div className="grid flex-1 lg:grid-cols-2">
        {/* LEFT PANE: Minimal clean email/password auth */}
        <section className="flex flex-col justify-between bg-[#FAFAF9] px-6 py-6 dark:bg-[#171C1D] sm:px-10 md:px-14">
          {/* Quiet top row */}
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#6B7475] transition-colors hover:text-[#1D2425] dark:text-[#8E989A] dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to site
            </Link>
            <ThemeToggle onDark={false} />
          </div>

          {/* Vertically centered auth stack */}
          <div className="mx-auto my-auto flex w-full max-w-[360px] flex-col items-center py-12 text-center">
            <Link
              href="/"
              aria-label="Automa home"
              className="mb-7 inline-flex items-center gap-3 transition-transform duration-200 hover:scale-[1.03]"
            >
              <AutomaLogo size={48} variant="auto" priority />
            </Link>

            <h1 className="font-serif text-[clamp(2.15rem,3.2vw,2.65rem)] font-normal leading-[1.08] tracking-[-0.025em] text-[#1D2425] dark:text-[#F0F0EF]">
              {mode === "login" ? "Welcome back." : "Create workspace."}
            </h1>
            <p className="mt-2.5 text-[13.5px] leading-[1.5] text-[#6B7475] dark:text-[#9CA6A8]">
              Your wallets, agents, and policies — all in one place.
            </p>

            <form
              onSubmit={handleSubmit}
              className="mt-8 w-full space-y-3 text-left"
            >
              {mode === "register" && (
                <div>
                  <label htmlFor="auth-name" className="sr-only">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-full border border-black/[0.11] bg-white px-5 py-3 text-[13.5px] text-[#1D2425] placeholder-[#8C9495] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:placeholder-[#727E80] dark:focus:border-[#E5B7D5]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="auth-email"
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="w-full rounded-full border border-black/[0.11] bg-white px-5 py-3 text-[13.5px] text-[#1D2425] placeholder-[#8C9495] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:placeholder-[#727E80] dark:focus:border-[#E5B7D5]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="sr-only">
                  Password
                </label>
                <input
                  id="auth-password"
                  required
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "register" ? 10 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "register"
                      ? "Create password (10+ characters)"
                      : "Enter your password"
                  }
                  className="w-full rounded-full border border-black/[0.11] bg-white px-5 py-3 text-[13.5px] text-[#1D2425] placeholder-[#8C9495] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:placeholder-[#727E80] dark:focus:border-[#E5B7D5]"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-[12px] border border-[#9B4E56]/28 bg-[#9B4E56]/10 px-4 py-2.5 text-center text-[12px] text-[#873B43] dark:border-[#D67E88]/35 dark:bg-[#D67E88]/12 dark:text-[#F0BCC2]"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="!mt-4 w-full rounded-full bg-[#1D2425] px-5 py-3 text-[13.5px] font-medium text-[#F7F7F6] transition-colors hover:bg-[#101415] disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#171C1D] dark:hover:bg-white"
              >
                {busy
                  ? "Please wait…"
                  : mode === "login"
                    ? "Sign in with email"
                    : "Create workspace"}
              </button>
            </form>

            <p className="mt-6 text-[12.5px] text-[#6B7475] dark:text-[#8E989A]">
              {mode === "login" ? (
                <>
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className="font-medium text-[#1D2425] underline underline-offset-4 transition-opacity hover:opacity-75 dark:text-[#F0F0EF]"
                  >
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="font-medium text-[#1D2425] underline underline-offset-4 transition-opacity hover:opacity-75 dark:text-[#F0F0EF]"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>

          {/* Quiet footer matching reference */}
          <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] text-[#788081] dark:text-[#7E898B]">
            <Link
              href="/docs"
              className="transition-colors hover:text-[#1D2425] dark:hover:text-[#DCE2E2]"
            >
              Docs
            </Link>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <Link
              href="/docs#security-model"
              className="transition-colors hover:text-[#1D2425] dark:hover:text-[#DCE2E2]"
            >
              Security
            </Link>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <Link
              href="/docs#responsible-use"
              className="transition-colors hover:text-[#1D2425] dark:hover:text-[#DCE2E2]"
            >
              Responsible Use
            </Link>
          </footer>
        </section>

        {/* RIGHT PANE: Bespoke brushed platinum coin arc */}
        <aside className="relative hidden min-h-[calc(100vh-34px)] overflow-hidden bg-[#ECECE9] lg:block lg:border-l lg:border-black/[0.06] dark:bg-[#191F21] dark:lg:border-white/[0.08]">
          <Image
            src="/automa-premium-arc.jpg"
            alt="Brushed platinum settlement coins arranged in a curved arc"
            fill
            priority
            unoptimized
            sizes="50vw"
            className="object-cover object-center transition-all duration-500 dark:brightness-[0.72] dark:contrast-[1.08]"
          />
          {/* Subtle graphite vignette for quiet depth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/[0.08] via-transparent to-black/[0.03] dark:from-black/45 dark:to-black/15"
          />
          {/* Subtle corner mark echoing editorial gallery prints */}
          <div className="pointer-events-none absolute bottom-6 right-7 text-[10.5px] font-medium uppercase tracking-[0.18em] text-[#1D2425]/65 dark:text-[#F0F0EF]/65">
            NEAR Testnet · Beta
          </div>
        </aside>
      </div>
    </div>
  );
}
