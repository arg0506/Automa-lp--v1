"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Navigation, ShieldCheck, X } from "lucide-react";
import { connectWithMeteorWallet } from "@/lib/automa/meteor";
import type { DashboardSnapshot, NearNetwork } from "@/lib/automa/types";

interface ConnectWalletModalProps {
  open: boolean;
  mainnetEnabled: boolean;
  onClose: () => void;
  onUpdated: (snapshot: DashboardSnapshot) => void;
  onToast: (message: string, tone?: "ok" | "error") => void;
}

type WalletMode = "meteor" | "address" | "import" | "create";

export function ConnectWalletModal({
  open,
  mainnetEnabled,
  onClose,
  onUpdated,
  onToast,
}: ConnectWalletModalProps) {
  const [mode, setMode] = useState<WalletMode>("meteor");
  const [busy, setBusy] = useState(false);

  const [connectAccountId, setConnectAccountId] = useState("");
  const [connectNetwork, setConnectNetwork] = useState<NearNetwork>("testnet");

  const [impName, setImpName] = useState("");
  const [impAccountId, setImpAccountId] = useState("");
  const [impKey, setImpKey] = useState("");
  const [impNetwork, setImpNetwork] = useState<NearNetwork>("testnet");

  const [newName, setNewName] = useState("");
  const [preferredAccount, setPreferredAccount] = useState("");

  const activeNetwork = mode === "import" ? impNetwork : connectNetwork;

  const toggleNetwork = () => {
    if (!mainnetEnabled) return;
    const next: NearNetwork = activeNetwork === "testnet" ? "mainnet" : "testnet";
    setConnectNetwork(next);
    setImpNetwork(next);
  };

  const handleClose = () => {
    setMode("meteor");
    onClose();
  };

  const handleMeteorConnect = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { accountId, publicKey } = await connectWithMeteorWallet(connectNetwork);
      const res = await fetch("/api/v1/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect",
          accountId,
          name: accountId,
          network: connectNetwork,
          publicKey,
        }),
      });
      const json = (await res.json()) as {
        snapshot?: DashboardSnapshot;
        error?: string;
      };
      if (!res.ok || !json.snapshot) {
        throw new Error(json.error || "Could not save Meteor Wallet account.");
      }
      onUpdated(json.snapshot);
      handleClose();
      onToast(`Connected ${accountId} via Meteor Wallet.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Meteor Wallet connection failed.";
      if (/cancel/i.test(message)) {
        return;
      }
      onToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleConnectById = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect",
          accountId: connectAccountId.trim(),
          name: connectAccountId.trim(),
          network: connectNetwork,
        }),
      });
      const json = (await res.json()) as {
        snapshot?: DashboardSnapshot;
        error?: string;
      };
      if (!res.ok || !json.snapshot) throw new Error(json.error || "Connection failed.");
      onUpdated(json.snapshot);
      setConnectAccountId("");
      handleClose();
      onToast(`Connected ${connectAccountId.trim()} (live RPC verified).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Connection failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import",
          name: impName,
          accountId: impAccountId,
          privateKeyEd25519: impKey,
          network: impNetwork,
        }),
      });
      const json = (await res.json()) as {
        snapshot?: DashboardSnapshot;
        error?: string;
      };
      if (!res.ok || !json.snapshot) throw new Error(json.error || "Import failed.");
      onUpdated(json.snapshot);
      setImpName("");
      setImpAccountId("");
      setImpKey("");
      handleClose();
      onToast("FullAccess key verified on-chain and encrypted.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Import failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: newName,
          preferredAccountId: preferredAccount || undefined,
        }),
      });
      const json = (await res.json()) as {
        snapshot?: DashboardSnapshot;
        note?: string;
        error?: string;
      };
      if (!res.ok || !json.snapshot) throw new Error(json.error || "Creation failed.");
      onUpdated(json.snapshot);
      setNewName("");
      setPreferredAccount("");
      handleClose();
      onToast(json.note || "NEAR Testnet wallet created.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Creation failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-[12px] bg-[#F2F2F3] px-4 py-3 text-center text-[13.5px] text-[#0E1012] placeholder-[#9CA1A8] outline-none transition-all focus:bg-[#EAEAEB] focus:ring-2 focus:ring-black/[0.08] dark:bg-white/[0.08] dark:text-[#F0F0EF] dark:placeholder-[#7A8388] dark:focus:bg-white/[0.11] dark:focus:ring-white/[0.14]";

  const primaryBtnCls =
    "w-full rounded-[12px] bg-[#0B0C0E] px-4 py-3.5 text-[13.5px] font-medium text-white transition-all hover:bg-[#1E2024] active:scale-[0.985] disabled:opacity-50 dark:bg-[#F5F5F4] dark:text-[#0E1012] dark:hover:bg-white";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="cw-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 z-50 bg-black/28 backdrop-blur-[4px] dark:bg-black/60"
          />
          <motion.div
            key="cw-modal"
            role="dialog"
            aria-label="Connect Meteor Wallet"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[92vw] max-w-[420px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[28px] bg-white px-7 pb-8 pt-6 text-center text-[#0E1012] shadow-[0_32px_90px_-24px_rgba(15,17,22,0.22)] dark:border dark:border-white/[0.1] dark:bg-[#161B1D] dark:text-[#F0F0EF] sm:px-9 sm:pb-9"
          >
            {/* Minimal top row: network pill + circular close */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={toggleNetwork}
                disabled={!mainnetEnabled}
                title={
                  mainnetEnabled
                    ? "Switch NEAR network"
                    : "NEAR Mainnet is locked in this environment"
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F3F4] px-3 py-1.5 text-[11.5px] font-medium text-[#2A2D32] transition-colors enabled:hover:bg-[#E7E7EA] disabled:cursor-default dark:bg-white/[0.08] dark:text-[#DCE2E2]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#5E636A] dark:text-[#9DD1CA]" />
                <span>
                  {activeNetwork === "mainnet" ? "NEAR Mainnet" : "NEAR Testnet"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F3F4] text-[#5C6066] transition-colors hover:bg-[#E7E7EA] hover:text-[#0E1012] dark:bg-white/[0.08] dark:text-[#B4BCBE] dark:hover:bg-white/[0.14] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Centered floating vault saucer */}
            <div className="mt-2 flex flex-col items-center">
              <motion.div
                animate={{ y: [0, -4, 0] }}
                transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                className="relative h-[184px] w-[184px] select-none sm:h-[196px] sm:w-[196px] dark:overflow-hidden dark:rounded-[26px] dark:bg-white dark:ring-1 dark:ring-white/15"
              >
                <Image
                  src="/automa-connect-wallet.jpg"
                  alt="Floating Automa hardware vault module"
                  fill
                  priority
                  unoptimized
                  className="object-contain mix-blend-multiply dark:mix-blend-normal"
                />
              </motion.div>

              <Navigation
                aria-hidden="true"
                className="-mt-1 h-[17px] w-[17px] -rotate-12 stroke-[1.6] text-[#1D2425]/80 dark:text-[#DCE2E2]"
              />
            </div>

            {/* Mode content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="mx-auto mt-3.5 max-w-[310px]"
              >
                <h2 className="text-[23px] font-semibold tracking-[-0.025em] text-[#0E1012] dark:text-white">
                  {mode === "meteor"
                    ? "Connect Meteor Wallet"
                    : mode === "address"
                      ? "Watch Account"
                      : mode === "import"
                        ? "Import Key"
                        : "Create Wallet"}
                </h2>
                <p className="mt-2 text-[13.5px] leading-[1.52] text-[#6E737A] dark:text-[#9CA6A8]">
                  {mode === "meteor" ? (
                    <>
                      Connect via Meteor Web, extension, or mobile.
                      <br />
                      Verified live on NEAR RPC.
                    </>
                  ) : mode === "address" ? (
                    <>
                      Enter any NEAR account ID
                      <br />
                      to monitor balances read-only.
                    </>
                  ) : mode === "import" ? (
                    <>
                      Verified for FullAccess on-chain.
                      <br />
                      Encrypted at rest with AES-256-GCM.
                    </>
                  ) : (
                    <>
                      Generates a fresh Ed25519 keypair
                      <br />
                      stored safely in your local vault.
                    </>
                  )}
                </p>

                {mode === "meteor" && (
                  <div className="mt-6 space-y-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleMeteorConnect}
                      className={primaryBtnCls}
                    >
                      {busy ? "Opening Meteor Wallet…" : "Connect with Meteor"}
                    </button>

                    <div className="pt-1">
                      <a
                        href="https://meteorwallet.app/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#6E737A] transition-colors hover:text-[#0E1012] dark:text-[#9CA6A8] dark:hover:text-white"
                      >
                        Get Meteor Wallet
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 pt-2 text-[11.5px] text-[#8A8F96]">
                      <button
                        type="button"
                        onClick={() => setMode("address")}
                        className="transition-colors hover:text-[#0E1012] dark:hover:text-white"
                      >
                        Account ID
                      </button>
                      <span aria-hidden="true" className="opacity-40">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => setMode("import")}
                        className="transition-colors hover:text-[#0E1012] dark:hover:text-white"
                      >
                        Import Key
                      </button>
                      <span aria-hidden="true" className="opacity-40">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => setMode("create")}
                        className="transition-colors hover:text-[#0E1012] dark:hover:text-white"
                      >
                        Create New
                      </button>
                    </div>
                  </div>
                )}

                {mode === "address" && (
                  <form onSubmit={handleConnectById} className="mt-6 space-y-2.5">
                    <input
                      required
                      value={connectAccountId}
                      onChange={(e) => setConnectAccountId(e.target.value)}
                      placeholder="alice.testnet or 64-hex address"
                      className={`${inputCls} font-mono text-[12.5px]`}
                    />
                    <button type="submit" disabled={busy} className={primaryBtnCls}>
                      {busy ? "Verifying on RPC…" : "Connect Account"}
                    </button>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setMode("meteor")}
                        className="text-[12px] font-medium text-[#1D2425] transition-opacity hover:opacity-70 dark:text-[#E6EBEB]"
                      >
                        Back to Meteor Wallet
                      </button>
                    </div>
                  </form>
                )}

                {mode === "import" && (
                  <form onSubmit={handleImport} className="mt-6 space-y-2.5">
                    <input
                      required
                      value={impName}
                      onChange={(e) => setImpName(e.target.value)}
                      placeholder="Wallet label"
                      className={inputCls}
                    />
                    <input
                      required
                      value={impAccountId}
                      onChange={(e) => setImpAccountId(e.target.value)}
                      placeholder="alice.testnet"
                      className={`${inputCls} font-mono text-[12.5px]`}
                    />
                    <input
                      required
                      type="password"
                      value={impKey}
                      onChange={(e) => setImpKey(e.target.value)}
                      placeholder="ed25519:..."
                      className={`${inputCls} font-mono text-[12.5px]`}
                    />
                    <button type="submit" disabled={busy} className={primaryBtnCls}>
                      {busy ? "Verifying on-chain…" : "Verify & Import Key"}
                    </button>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setMode("meteor")}
                        className="text-[12px] font-medium text-[#1D2425] transition-opacity hover:opacity-70 dark:text-[#E6EBEB]"
                      >
                        Back to Meteor Wallet
                      </button>
                    </div>
                  </form>
                )}

                {mode === "create" && (
                  <form onSubmit={handleCreate} className="mt-6 space-y-2.5">
                    <input
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Wallet label (e.g. Research Treasury)"
                      className={inputCls}
                    />
                    <input
                      value={preferredAccount}
                      onChange={(e) => setPreferredAccount(e.target.value)}
                      placeholder="Optional name (e.g. mybot.testnet)"
                      className={`${inputCls} font-mono text-[12.5px]`}
                    />
                    <button type="submit" disabled={busy} className={primaryBtnCls}>
                      {busy ? "Generating…" : "Generate Testnet Wallet"}
                    </button>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setMode("meteor")}
                        className="text-[12px] font-medium text-[#1D2425] transition-opacity hover:opacity-70 dark:text-[#E6EBEB]"
                      >
                        Back to Meteor Wallet
                      </button>
                    </div>
                  </form>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
