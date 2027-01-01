"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, X } from "lucide-react";
import AutomaLogo from "@/components/ui/AutomaLogo";
import { ChainSelector } from "./ChainSelector";
import { getOperatingChain, OPERATING_CHAINS } from "./chain-options";
import { useDialogA11y } from "./useDialogA11y";
import {
  authenticateWithWallet,
  connectUniversalWallet,
  detectInstalledWallets,
  type DetectedWallets,
  type WalletConnectorId,
} from "@/lib/automa/universal-wallet";
import type { ChainId } from "@/lib/automa/chains/types";
import type {
  DashboardSnapshot,
  NearNetwork,
  UserPublic,
} from "@/lib/automa/types";

interface ConnectWalletModalProps {
  open: boolean;
  mainnetEnabled: boolean;
  purpose?: "connect" | "login";
  activeChainId?: ChainId;
  onChainChange?: (chainId: ChainId) => void;
  onClose: () => void;
  onUpdated?: (snapshot: DashboardSnapshot) => void;
  onLinked?: () => void;
  onAuthenticated?: (user: UserPublic) => void;
  onToast?: (message: string, tone?: "ok" | "error") => void;
}

type WalletMode = "choose" | "address" | "import" | "create";

export function ConnectWalletModal({
  open,
  mainnetEnabled,
  purpose = "connect",
  activeChainId,
  onChainChange,
  onClose,
  onUpdated,
  onLinked,
  onAuthenticated,
  onToast,
}: ConnectWalletModalProps) {
  const [mode, setMode] = useState<WalletMode>("choose");
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState<DetectedWallets>({
    meteor: true,
    evm: false,
    evmLabel: "MetaMask / EVM",
    solana: false,
    solanaLabel: "Phantom / Solflare",
    bitcoin: false,
    sui: false,
  });

  const [nearNetwork, setNearNetwork] = useState<NearNetwork>("testnet");
  const [selectedChainId, setSelectedChainId] = useState<ChainId>("eip155:8453");
  const [connectAccountId, setConnectAccountId] = useState("");

  const [impName, setImpName] = useState("");
  const [impAccountId, setImpAccountId] = useState("");
  const [impKey, setImpKey] = useState("");
  const [impNetwork, setImpNetwork] = useState<NearNetwork>("testnet");

  const [newName, setNewName] = useState("");
  const [preferredAccount, setPreferredAccount] = useState("");

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setDetected(detectInstalledWallets());
      if (activeChainId) setSelectedChainId(activeChainId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, activeChainId]);

  const notify = (message: string, tone: "ok" | "error" = "ok") => {
    if (tone === "error") setError(message);
    onToast?.(message, tone);
  };

  const handleClose = () => {
    setMode("choose");
    setError(null);
    setBusyLabel(null);
    onClose();
  };
  const modalRef = useDialogA11y<HTMLDivElement>(open, handleClose);

  const toggleNearNetwork = () => {
    if (!mainnetEnabled) return;
    const next: NearNetwork = nearNetwork === "testnet" ? "mainnet" : "testnet";
    setNearNetwork(next);
    setImpNetwork(next);
  };

  const handleConnectProvider = async (connector: WalletConnectorId) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    setBusyLabel(connector);
    try {
      const targetChainId = activeChainId ?? selectedChainId;
      const targetOpt = getOperatingChain(targetChainId);
      const wallet = await connectUniversalWallet(connector, {
        nearNetwork: targetChainId === "near:mainnet" ? "mainnet" : nearNetwork,
        preferredEvmChainId:
          targetOpt.family === "evm" ? targetOpt.id : "eip155:8453",
      });
      onChainChange?.(wallet.chainId);

      if (purpose === "login") {
        const { user } = await authenticateWithWallet(wallet);
        onAuthenticated?.(user);
        handleClose();
        return;
      }

      if (wallet.family === "near") {
        const res = await fetch("/api/v1/wallets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "connect",
            accountId: wallet.address,
            name: wallet.address,
            network: wallet.chainId === "near:mainnet" ? "mainnet" : "testnet",
            publicKey: wallet.publicKey,
          }),
        });
        const json = (await res.json()) as {
          snapshot?: DashboardSnapshot;
          error?: string;
        };
        if (!res.ok || !json.snapshot) {
          throw new Error(json.error || "Could not save NEAR wallet.");
        }
        onUpdated?.(json.snapshot);
      }

      const linkRes = await fetch("/api/v1/linked-wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "link",
          chainId: wallet.chainId,
          address: wallet.address,
          walletProvider: wallet.providerLabel,
        }),
      });
      if (!linkRes.ok) {
        const lj = (await linkRes.json()) as { error?: string };
        throw new Error(lj.error || "Could not link wallet.");
      }

      onLinked?.();
      handleClose();
      notify(`Connected via ${wallet.providerLabel}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Wallet connection failed.";
      if (!/cancel/i.test(msg)) {
        notify(msg, "error");
      }
    } finally {
      setBusy(false);
      setBusyLabel(null);
    }
  };

  const handleConnectByAddress = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const address = connectAccountId.trim();
      if (purpose === "login") {
        throw new Error(
          "Unsigned address-only login is disabled for security. Sign in with an EVM (MetaMask) or Solana (Phantom) wallet signature, or use email & password.",
        );
      }

      const targetChain = activeOption.id;
      if (targetChain.startsWith("near:")) {
        const res = await fetch("/api/v1/wallets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "connect",
            accountId: address,
            name: address,
            network: targetChain === "near:mainnet" ? "mainnet" : "testnet",
          }),
        });
        const json = (await res.json()) as {
          snapshot?: DashboardSnapshot;
          error?: string;
        };
        if (!res.ok || !json.snapshot) {
          throw new Error(json.error || "Connection failed.");
        }
        onUpdated?.(json.snapshot);
      }

      const linkRes = await fetch("/api/v1/linked-wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "link",
          chainId: targetChain,
          address,
          walletProvider: "Watch-Only",
        }),
      });
      const lj = (await linkRes.json()) as { error?: string };
      if (!linkRes.ok) throw new Error(lj.error || "Connection failed.");

      onLinked?.();
      setConnectAccountId("");
      handleClose();
      notify(`Connected ${address}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Connection failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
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
      onUpdated?.(json.snapshot);
      setImpName("");
      setImpAccountId("");
      setImpKey("");
      handleClose();
      notify("FullAccess key verified and encrypted.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Import failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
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
      onUpdated?.(json.snapshot);
      setNewName("");
      setPreferredAccount("");
      handleClose();
      notify(json.note || "NEAR Testnet wallet created.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Creation failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-[12px] border border-black/[0.08] bg-[#F7F7F6] px-4 py-3 text-[13px] text-[#111516] placeholder-[#8E9496] outline-none transition-colors focus:border-[#1D2425] focus:bg-white dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#F0F0EF] dark:placeholder-[#7A8388] dark:focus:border-white/[0.3] dark:focus:bg-white/[0.08]";

  const primaryBtnCls =
    "w-full rounded-[12px] bg-[#14191A] px-4 py-3 text-[13.5px] font-medium text-white transition-all hover:bg-[#0B0E0F] active:scale-[0.985] disabled:opacity-50 dark:bg-[#F5F5F4] dark:text-[#111516] dark:hover:bg-white";

  const activeOption = getOperatingChain(activeChainId ?? selectedChainId);
  const providers: Array<{
    id: WalletConnectorId;
    title: string;
    subtitle: string;
    logo: string;
    ready: boolean;
  }> = [
    {
      id: "meteor",
      title: "Meteor Wallet",
      subtitle: `NEAR ${nearNetwork === "mainnet" ? "Mainnet" : "Testnet"}`,
      logo: "/chains/near.png",
      ready: true,
    },
    {
      id: "evm",
      title: detected.evmLabel,
      subtitle: "Base · Ethereum · Arb · OP · Polygon",
      logo: "/chains/ethereum.png",
      ready: detected.evm,
    },
    {
      id: "solana",
      title: detected.solanaLabel,
      subtitle: "Solana",
      logo: "/chains/solana.png",
      ready: detected.solana,
    },
    {
      id: "bitcoin",
      title: detected.bitcoin ? "Unisat" : "Bitcoin · Unisat",
      subtitle: "Bitcoin",
      logo: "/chains/bitcoin.png",
      ready: detected.bitcoin,
    },
    {
      id: "sui",
      title: "Sui Wallet",
      subtitle: "Sui",
      logo: "/chains/sui.png",
      ready: detected.sui,
    },
  ];
  const orderedProviders = [...providers].sort((a, b) =>
    a.id === activeOption.connector ? -1 : b.id === activeOption.connector ? 1 : 0,
  );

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
            className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[4px] dark:bg-black/65"
          />
          <motion.div
            key="cw-modal"
            ref={modalRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={purpose === "login" ? "Sign in with wallet" : "Connect wallet"}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 400, damping: 34 }}
            className="fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[92vw] max-w-[400px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[24px] border border-black/[0.08] bg-white p-6 text-[#111516] shadow-[0_28px_80px_-24px_rgba(15,18,20,0.22)] dark:border-white/[0.1] dark:bg-[#151A1B] dark:text-[#F0F0EF] sm:p-7"
          >
            {/* Quiet header: brand mark + network toggle + close */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AutomaLogo size={26} variant="auto" />
                <button
                  type="button"
                  onClick={toggleNearNetwork}
                  disabled={!mainnetEnabled}
                  className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081] transition-colors enabled:hover:text-[#111516] disabled:cursor-default dark:text-[#8E989A] dark:enabled:hover:text-white"
                >
                  {nearNetwork === "mainnet" ? "Mainnet" : "Testnet"}
                </button>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close modal"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#6E7577] transition-colors hover:bg-black/[0.05] hover:text-[#111516] dark:text-[#8E989A] dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mt-6"
              >
                <h2 className="font-serif text-[29px] font-normal leading-[1.08] tracking-[-0.025em]">
                  {mode === "choose"
                    ? purpose === "login"
                      ? "Sign in"
                      : "Connect wallet"
                    : mode === "address"
                      ? "Watch address"
                      : mode === "import"
                        ? "Import key"
                        : "Create wallet"}
                </h2>
                <p className="mt-1.5 text-[13px] text-[#6B7475] dark:text-[#9CA6A8]">
                  {mode === "choose"
                    ? "Connect one wallet and pick the chain you operate on."
                    : mode === "address"
                      ? "Verify any account across 15 networks."
                      : mode === "import"
                        ? "Encrypted at rest with AES-256-GCM."
                        : "Fresh Ed25519 keypair on NEAR Testnet."}
                </p>

                {mode === "choose" && onChainChange && (
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-[14px] border border-black/[0.07] bg-[#FAFAF9] px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
                    <span className="text-[11.5px] font-medium text-[#6B7475] dark:text-[#9CA6A8]">
                      Operating chain
                    </span>
                    <ChainSelector
                      value={activeOption.id}
                      onChange={(cid) => {
                        setSelectedChainId(cid);
                        if (cid === "near:mainnet" && mainnetEnabled) setNearNetwork("mainnet");
                        if (cid === "near:testnet") setNearNetwork("testnet");
                        onChainChange(cid);
                      }}
                      compact
                    />
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="mt-4 rounded-[10px] bg-[#9B4E56]/10 px-3.5 py-2.5 text-[12px] text-[#873B43] dark:text-[#F0BCC2]"
                  >
                    {error}
                  </p>
                )}

                {mode === "choose" && (
                  <div className="mt-5">
                    <div className="divide-y divide-black/[0.06] border-y border-black/[0.06] dark:divide-white/[0.07] dark:border-white/[0.07]">
                      {orderedProviders.map((p) => {
                        const isMatch = p.id === activeOption.connector;
                        return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConnectProvider(p.id)}
                          className={`group flex w-full items-center justify-between gap-3 py-3.5 text-left transition-opacity hover:opacity-80 disabled:opacity-50 ${
                            isMatch ? "" : "opacity-80"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3.5">
                            <Image
                              src={p.logo}
                              alt=""
                              width={24}
                              height={24}
                              unoptimized
                              className="h-6 w-6 shrink-0 rounded-full object-contain transition-transform duration-200 group-hover:scale-105"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 truncate text-[13.5px] font-medium text-[#111516] dark:text-[#F0F0EF]">
                                <span>{busyLabel === p.id ? `Opening ${p.title}…` : p.title}</span>
                                {isMatch && (
                                  <span className="rounded-full bg-[#68A8A0]/15 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#1E564F] dark:text-[#9DD1CA]">
                                    For {activeOption.shortName}
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11.5px] text-[#788081]">
                                {p.subtitle}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 rounded-full ${
                                p.ready ? "bg-[#68A8A0]" : "bg-black/[0.15] dark:bg-white/[0.2]"
                              }`}
                            />
                            <ArrowRight className="h-3.5 w-3.5 text-[#8E9496] transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </button>
                        );
                      })}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6B7475] dark:text-[#9CA6A8]">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setMode("address");
                          }}
                          className="font-medium text-[#111516] transition-opacity hover:opacity-70 dark:text-[#F0F0EF]"
                        >
                          Enter address
                        </button>
                        {purpose === "connect" && (
                          <>
                            <span aria-hidden="true" className="opacity-35">
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setError(null);
                                setMode("import");
                              }}
                              className="hover:text-[#111516] dark:hover:text-white"
                            >
                              Import
                            </button>
                            <span aria-hidden="true" className="opacity-35">
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setError(null);
                                setMode("create");
                              }}
                              className="hover:text-[#111516] dark:hover:text-white"
                            >
                              Create
                            </button>
                          </>
                        )}
                      </div>
                      <a
                        href="https://meteorwallet.app/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11.5px] hover:text-[#111516] dark:hover:text-white"
                      >
                        Get Meteor ↗
                      </a>
                    </div>
                  </div>
                )}

                {mode === "address" && (
                  <form onSubmit={handleConnectByAddress} className="mt-6 space-y-3">
                    <select
                      aria-label="Select blockchain network"
                      value={activeOption.id}
                      onChange={(e) => {
                        const cid = e.target.value as ChainId;
                        setSelectedChainId(cid);
                        onChainChange?.(cid);
                      }}
                      className={inputCls}
                    >
                      {OPERATING_CHAINS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={connectAccountId}
                      onChange={(e) => setConnectAccountId(e.target.value)}
                      placeholder="0x..., bc1..., .testnet, or base58"
                      className={`${inputCls} font-mono text-[12px]`}
                    />
                    <button type="submit" disabled={busy} className={primaryBtnCls}>
                      {busy
                        ? "Verifying…"
                        : purpose === "login"
                          ? "Continue"
                          : "Connect"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMode("choose");
                      }}
                      className="w-full pt-1 text-center text-[12px] text-[#6B7475] hover:text-[#111516] dark:hover:text-white"
                    >
                      ← Back
                    </button>
                  </form>
                )}

                {mode === "import" && (
                  <form onSubmit={handleImport} className="mt-6 space-y-3">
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
                      className={`${inputCls} font-mono text-[12px]`}
                    />
                    <input
                      required
                      type="password"
                      value={impKey}
                      onChange={(e) => setImpKey(e.target.value)}
                      placeholder="ed25519:..."
                      className={`${inputCls} font-mono text-[12px]`}
                    />
                    <button type="submit" disabled={busy} className={primaryBtnCls}>
                      {busy ? "Verifying…" : "Verify & import"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMode("choose");
                      }}
                      className="w-full pt-1 text-center text-[12px] text-[#6B7475] hover:text-[#111516] dark:hover:text-white"
                    >
                      ← Back
                    </button>
                  </form>
                )}

                {mode === "create" && (
                  <form onSubmit={handleCreate} className="mt-6 space-y-3">
                    <input
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Wallet label"
                      className={inputCls}
                    />
                    <input
                      value={preferredAccount}
                      onChange={(e) => setPreferredAccount(e.target.value)}
                      placeholder="Optional name (e.g. mybot.testnet)"
                      className={`${inputCls} font-mono text-[12px]`}
                    />
                    <button type="submit" disabled={busy} className={primaryBtnCls}>
                      {busy ? "Generating…" : "Create wallet"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMode("choose");
                      }}
                      className="w-full pt-1 text-center text-[12px] text-[#6B7475] hover:text-[#111516] dark:hover:text-white"
                    >
                      ← Back
                    </button>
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
