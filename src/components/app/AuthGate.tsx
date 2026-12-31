"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import AutomaLogo from "@/components/ui/AutomaLogo";
import BetaBanner from "@/components/ui/BetaBanner";
import ThemeToggle from "@/components/ui/ThemeToggle";
import {
  authenticateWithWallet,
  connectUniversalWallet,
  type WalletConnectorId,
} from "@/lib/automa/universal-wallet";
import type { UserPublic } from "@/lib/automa/types";
import { ConnectWalletModal } from "./ConnectWalletModal";

interface AuthGateProps {
  onAuthenticated: (user: UserPublic) => void;
}

const HERO_WALLETS: Array<{
  id: WalletConnectorId;
  label: string;
  sub: string;
  logo: string;
}> = [
  {
    id: "meteor",
    label: "Continue with Meteor Wallet",
    sub: "NEAR · Web, Extension & Mobile",
    logo: "/chains/near.png",
  },
  {
    id: "evm",
    label: "Continue with MetaMask / EVM",
    sub: "Base · Ethereum · Arb · OP · Polygon",
    logo: "/chains/ethereum.png",
  },
  {
    id: "solana",
    label: "Continue with Phantom / Solana",
    sub: "Solana · Phantom, Solflare & Backpack",
    logo: "/chains/solana.png",
  },
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [authView, setAuthView] = useState<"wallet" | "email">("wallet");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyConnector, setBusyConnector] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const handleQuickWalletLogin = async (connector: WalletConnectorId) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    setBusyConnector(connector);
    try {
      const wallet = await connectUniversalWallet(connector, {
        nearNetwork: "testnet",
        preferredEvmChainId: "eip155:8453",
      });
      const { user } = await authenticateWithWallet(wallet);
      onAuthenticated(user);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Wallet sign-in failed.";
      if (!/cancel/i.test(message)) {
        setError(message);
      }
    } finally {
      setBusy(false);
      setBusyConnector(null);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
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
      <BetaBanner />

      <div className="grid flex-1 lg:grid-cols-2">
        {/* LEFT PANE: Wallet-First Universal Sign-In */}
        <section className="flex flex-col justify-between bg-[#FAFAF9] px-6 py-6 dark:bg-[#171C1D] sm:px-10 md:px-14">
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

          <div className="mx-auto my-auto flex w-full max-w-[390px] flex-col items-center py-10 text-center">
            <Link
              href="/"
              aria-label="Automa home"
              className="mb-6 inline-flex items-center gap-3 transition-transform duration-200 hover:scale-[1.03]"
            >
              <AutomaLogo size={46} variant="auto" priority />
            </Link>

            <h1 className="font-serif text-[clamp(2.1rem,3.2vw,2.65rem)] font-normal leading-[1.08] tracking-[-0.025em] text-[#1D2425] dark:text-[#F0F0EF]">
              {authView === "wallet"
                ? "Connect your wallet."
                : mode === "login"
                  ? "Welcome back."
                  : "Create workspace."}
            </h1>
            <p className="mt-2.5 text-[13.5px] leading-[1.5] text-[#6B7475] dark:text-[#9CA6A8]">
              {authView === "wallet"
                ? "Sign in with a verified cryptographic signature across NEAR, EVM, Solana, Bitcoin, or Sui."
                : "Your wallets, agents, networks, and policies — all in one place."}
            </p>

            {error && (
              <p
                role="alert"
                className="mt-5 w-full rounded-[14px] border border-[#9B4E56]/28 bg-[#9B4E56]/10 px-4 py-2.5 text-center text-[12px] text-[#873B43] dark:border-[#D67E88]/35 dark:bg-[#D67E88]/12 dark:text-[#F0BCC2]"
              >
                {error}
              </p>
            )}

            <AnimatePresence mode="wait">
              {authView === "wallet" ? (
                <motion.div
                  key="wallet-auth"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-7 w-full space-y-2.5 text-left"
                >
                  <div className="divide-y divide-black/[0.06] border-y border-black/[0.06] dark:divide-white/[0.07] dark:border-white/[0.07]">
                    {HERO_WALLETS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleQuickWalletLogin(w.id)}
                        className="group flex w-full items-center justify-between gap-3 py-3.5 text-left transition-opacity hover:opacity-75 disabled:opacity-50"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <Image
                            src={w.logo}
                            alt=""
                            width={24}
                            height={24}
                            unoptimized
                            className="h-6 w-6 shrink-0 rounded-full object-contain transition-transform duration-200 group-hover:scale-105"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[13.5px] font-medium text-[#1D2425] dark:text-[#F0F0EF]">
                              {busyConnector === w.id ? "Waiting for wallet…" : w.label}
                            </div>
                            <div className="truncate text-[11px] text-[#788081]">
                              {w.sub}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[#8C9495] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D2425] dark:group-hover:text-white" />
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setModalOpen(true);
                    }}
                    className="!mt-5 flex w-full items-center justify-center rounded-full bg-[#1D2425] px-5 py-3 text-[13.5px] font-medium text-[#F7F7F6] transition-all hover:bg-[#0E1213] active:scale-[0.99] dark:bg-[#F0F0EF] dark:text-[#171C1D] dark:hover:bg-white"
                  >
                    More wallets
                  </button>

                  <div className="pt-4 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setAuthView("email");
                      }}
                      className="text-[12.5px] font-medium text-[#6B7475] underline underline-offset-4 transition-colors hover:text-[#1D2425] dark:text-[#9CA6A8] dark:hover:text-white"
                    >
                      Or continue with email
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="email-auth"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-7 w-full"
                >
                  <form onSubmit={handleEmailSubmit} className="w-full space-y-3 text-left">
                    {mode === "register" && (
                      <input
                        id="auth-name"
                        aria-label="Full name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your name"
                        className="w-full rounded-full border border-black/[0.11] bg-white px-5 py-3 text-[13.5px] text-[#1D2425] placeholder-[#8C9495] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:placeholder-[#727E80]"
                      />
                    )}
                    <input
                      id="auth-email"
                      aria-label="Email address"
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter your email"
                      className="w-full rounded-full border border-black/[0.11] bg-white px-5 py-3 text-[13.5px] text-[#1D2425] placeholder-[#8C9495] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:placeholder-[#727E80]"
                    />
                    <input
                      id="auth-password"
                      aria-label="Password"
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
                      className="w-full rounded-full border border-black/[0.11] bg-white px-5 py-3 text-[13.5px] text-[#1D2425] placeholder-[#8C9495] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:placeholder-[#727E80]"
                    />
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

                  <div className="mt-5 flex flex-col items-center gap-2 text-[12.5px] text-[#6B7475] dark:text-[#8E989A]">
                    <p>
                      {mode === "login" ? (
                        <>
                          Don&apos;t have an account?{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setMode("register");
                              setError(null);
                            }}
                            className="font-medium text-[#1D2425] underline underline-offset-4 dark:text-[#F0F0EF]"
                          >
                            Sign up
                          </button>
                        </>
                      ) : (
                        <>
                          Already have an account?{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setMode("login");
                              setError(null);
                            }}
                            className="font-medium text-[#1D2425] underline underline-offset-4 dark:text-[#F0F0EF]"
                          >
                            Sign in
                          </button>
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setAuthView("wallet");
                      }}
                      className="font-medium text-[#1D2425] underline underline-offset-4 hover:opacity-75 dark:text-[#F0F0EF]"
                    >
                      ← Back to wallet sign-in
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] text-[#788081] dark:text-[#7E898B]">
            <Link href="/docs" className="transition-colors hover:text-[#1D2425] dark:hover:text-[#DCE2E2]">
              Docs
            </Link>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <Link href="/docs#security-model" className="transition-colors hover:text-[#1D2425] dark:hover:text-[#DCE2E2]">
              Security
            </Link>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <Link href="/docs#responsible-use" className="transition-colors hover:text-[#1D2425] dark:hover:text-[#DCE2E2]">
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
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/[0.08] via-transparent to-black/[0.03] dark:from-black/45 dark:to-black/15"
          />
          <div className="pointer-events-none absolute bottom-6 right-7 text-[10.5px] font-medium uppercase tracking-[0.18em] text-[#1D2425]/65 dark:text-[#F0F0EF]/65">
            Multi-Chain · 15 Networks · Beta
          </div>
        </aside>
      </div>

      <ConnectWalletModal
        open={modalOpen}
        mainnetEnabled={true}
        purpose="login"
        onClose={() => setModalOpen(false)}
        onAuthenticated={onAuthenticated}
      />
    </div>
  );
}
