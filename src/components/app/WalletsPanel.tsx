"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { pctUsed } from "@/lib/automa/money";
import type { ChainId } from "@/lib/automa/chains/types";
import type { DashboardSnapshot, WalletView } from "@/lib/automa/types";
import { ChainSelector } from "./ChainSelector";
import { getOperatingChain } from "./chain-options";

interface LinkedWalletRow {
  id: string;
  chainId: string;
  family: string;
  address: string;
  walletProvider: string;
  label: string;
  lastBalanceFormatted: string;
  lastSymbol: string;
  explorerUrl: string | null;
  lastSyncedAt: string | null;
}

function logoForChain(chainId: string): string {
  return getOperatingChain(chainId).logo;
}

interface WalletsPanelProps {
  wallets: WalletView[];
  activeChainId: ChainId;
  onChainChange: (chainId: ChainId) => void;
  refreshKey?: number;
  onConnectClick: () => void;
  onLinkedChanged?: () => void;
  onOpenNetworks?: () => void;
  onUpdated: (snapshot: DashboardSnapshot) => void;
  onToast: (message: string, tone?: "ok" | "error") => void;
}

export function WalletsPanel({
  wallets,
  activeChainId,
  onChainChange,
  refreshKey = 0,
  onConnectClick,
  onLinkedChanged,
  onOpenNetworks,
  onUpdated,
  onToast,
}: WalletsPanelProps) {
  const activeChain = getOperatingChain(activeChainId);
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState<LinkedWalletRow[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/v1/linked-wallets", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = (await res.json()) as { wallets?: LinkedWalletRow[] };
        if (active) setLinked(json.wallets ?? []);
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const handleSyncLinked = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/linked-wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", id }),
      });
      const json = (await res.json()) as {
        wallets?: LinkedWalletRow[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Sync failed.");
      setLinked(json.wallets ?? []);
      onToast("Synced live RPC balance.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Sync failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLinked = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/linked-wallets?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { wallets?: LinkedWalletRow[] };
      if (!res.ok) throw new Error("Could not remove wallet.");
      setLinked(json.wallets ?? []);
      onLinkedChanged?.();
      onToast("Linked wallet removed.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const [exportWalletId, setExportWalletId] = useState<string | null>(null);
  const [exportPassword, setExportPassword] = useState("");
  const [exportedKey, setExportedKey] = useState<{
    accountId: string;
    privateKeyEd25519: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleDisconnect = async (walletId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/wallets/${walletId}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not disconnect.");
      onUpdated(json);
      onToast("Wallet disconnected.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async (walletId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/wallets/${walletId}/sync`, {
        method: "POST",
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Sync failed.");
      onUpdated(json);
      onToast("Synced balance from NEAR RPC.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (e: FormEvent) => {
    e.preventDefault();
    if (!exportWalletId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/wallets/${exportWalletId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: exportPassword }),
      });
      const json = (await res.json()) as {
        accountId?: string;
        privateKeyEd25519?: string;
        error?: string;
      };
      if (!res.ok || !json.privateKeyEd25519 || !json.accountId) {
        throw new Error(json.error || "Export denied.");
      }
      setExportedKey({
        accountId: json.accountId,
        privateKeyEd25519: json.privateKeyEd25519,
      });
      setExportPassword("");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <section className="relative mb-10 overflow-hidden rounded-[24px] border border-black/[0.06] bg-gradient-to-br from-[#F7F8FA] via-[#EEF0F3] to-[#E3E6EB] shadow-[0_24px_60px_-34px_rgba(29,36,37,0.16)] dark:border-white/[0.08] dark:from-[#1D2324] dark:via-[#192021] dark:to-[#151A1B]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-[64%] overflow-hidden opacity-35 sm:w-[56%] sm:opacity-100"
        >
          <Image
            src="/automa-premium-vault.jpg"
            alt=""
            fill
            unoptimized
            sizes="(max-width: 1160px) 58vw, 620px"
            className="object-cover object-right [mask-image:linear-gradient(to_right,transparent_0%,black_30%,black_100%)] dark:opacity-40 dark:brightness-[0.8]"
          />
        </div>
        <div className="relative z-10 flex flex-col justify-between gap-6 p-7 sm:p-10 md:flex-row md:items-end">
          <div className="max-w-[500px]">
            <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7475] dark:text-[#9CA6A8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#68A8A0]" />
              One Wallet · {activeChain.name} ·{" "}
              {activeChain.directSigning ? "Live Signing" : "Read + MPC"}
            </div>
            <h1 className="mt-3 font-serif text-[clamp(2.2rem,3.8vw,3.1rem)] font-normal leading-[1.06] tracking-[-0.025em]">
              Wallet
            </h1>
            <p className="mt-2 text-[14.5px] leading-[1.55] text-[#4E5657] dark:text-[#B4BCBE]">
              Connect a single wallet and switch your operating chain anytime across 15 networks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <ChainSelector value={activeChainId} onChange={onChainChange} />
            {onOpenNetworks && (
              <button
                type="button"
                onClick={onOpenNetworks}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white/80 px-4 py-2 text-[12.5px] font-medium text-[#1D2425] backdrop-blur-sm transition-colors hover:bg-white dark:border-white/[0.16] dark:bg-white/[0.06] dark:text-[#F0F0EF]"
              >
                Inspect →
              </button>
            )}
            <button
              type="button"
              onClick={onConnectClick}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1D2425] px-5 py-2 text-[12.5px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0E1213] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
            >
              <Plus className="h-3.5 w-3.5" />
              {wallets.length === 0 && linked.length === 0
                ? "Connect wallet"
                : "Switch wallet"}
            </button>
          </div>
        </div>
      </section>

      {wallets.length === 0 && linked.length === 0 ? (
        <div className="flex flex-col items-center py-14 text-center sm:py-16">
          <div className="relative mb-5 h-[168px] w-[168px] overflow-hidden rounded-full border border-black/[0.06] bg-[#ECECE9] shadow-[0_16px_38px_-22px_rgba(29,36,37,0.2)] dark:border-white/[0.1] dark:bg-[#1E2426]">
            <Image
              src="/automa-premium-arc.jpg"
              alt="Brushed platinum settlement coins arc"
              fill
              unoptimized
              className="object-cover object-center dark:opacity-80 dark:brightness-[0.8]"
            />
          </div>
          <p className="text-[14px] text-[#6B7475] dark:text-[#8E989A]">
            No wallets connected yet.
          </p>
          <button
            type="button"
            onClick={onConnectClick}
            className="mt-4 rounded-full bg-[#1D2425] px-5 py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0E1213] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
          >
            Connect {activeChain.shortName} wallet
          </button>
        </div>
      ) : (
        (() => {
          const primaryNear =
            wallets.find((w) => `near:${w.network}` === activeChainId) ?? wallets[0];
          const primaryLinked =
            linked.find((lw) => lw.chainId === activeChainId) ?? linked[0];
          const showNear =
            Boolean(primaryNear) &&
            (activeChainId.startsWith("near:") || !primaryLinked);
          const showLinked = Boolean(primaryLinked) && !showNear;
          const otherNear = wallets.filter(
            (w) => !showNear || w.id !== primaryNear?.id,
          );
          const otherLinked = linked.filter(
            (lw) => !showLinked || lw.id !== primaryLinked?.id,
          );
          const totalOthers = otherNear.length + otherLinked.length;

          return (
            <>
              {showNear && primaryNear && (() => {
                const w = primaryNear;
                const reservedPct = pctUsed(w.reservedYocto, w.lastSyncedBalanceYocto);
                return (
                  <div className="rounded-[20px] border border-black/[0.08] bg-white p-6 shadow-[0_14px_38px_-26px_rgba(18,26,27,0.18)] dark:border-white/[0.09] dark:bg-[#1A2123] sm:p-7">
                    <div className="grid gap-6 md:grid-cols-[1.3fr_1fr_auto] md:items-center">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.08em] text-[#788081]">
                          <span className="rounded-full bg-[#68A8A0]/15 px-2 py-0.5 text-[9.5px] font-semibold text-[#1E564F] dark:text-[#9DD1CA]">
                            Active Wallet
                          </span>
                          <span>·</span>
                          <span>{w.network}</span>
                          <span>·</span>
                          <span>
                            {w.custodyType === "connected" ? "Connected" : "Managed Key"}
                          </span>
                          <span>·</span>
                          <span
                            className={
                              w.accountExistsOnChain
                                ? "text-[#27605A] dark:text-[#9DD1CA]"
                                : "text-[#9C668C] dark:text-[#E5B7D5]"
                            }
                          >
                            {w.accountExistsOnChain ? "On-Chain" : "Unfunded"}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-serif text-[27px] font-normal tracking-[-0.02em]">
                          {w.name}
                        </h3>
                        <div className="mt-1 flex items-center gap-2 font-mono text-[12px] text-[#5C6566] dark:text-[#98A2A4]">
                          <Image
                            src="/chains/near.png"
                            alt=""
                            width={16}
                            height={16}
                            unoptimized
                            className="h-4 w-4 shrink-0 rounded-full object-contain"
                          />
                          <span className="truncate">{w.accountId}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(w.accountId, w.id)}
                            className="shrink-0 hover:text-[#1D2425] dark:hover:text-white"
                            aria-label="Copy account ID"
                          >
                            {copiedId === w.id ? (
                              <Check className="h-3.5 w-3.5 text-[#4A938A]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="font-serif text-[28px] font-normal tabular-nums leading-none">
                            {w.availableNear} NEAR
                          </span>
                          <span className="text-[12px] text-[#6B7475] dark:text-[#8E989A]">
                            {w.reservedNear} reserved
                          </span>
                        </div>
                        <div className="flex h-[3px] w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                          <div
                            className="h-full bg-[#68A8A0]"
                            style={{ width: `${Math.max(0, 100 - reservedPct)}%` }}
                          />
                          <div
                            className="h-full bg-[#E5B7D5]"
                            style={{ width: `${reservedPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 md:justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSync(w.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] px-3.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-black/[0.03] dark:border-white/[0.14]"
                        >
                          <RefreshCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} /> Sync
                        </button>
                        <a
                          href={w.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] px-3.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-black/[0.03] dark:border-white/[0.14]"
                        >
                          Explorer <ExternalLink className="h-3 w-3" />
                        </a>
                        {w.faucetUrl && (
                          <a
                            href={w.faucetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[#68A8A0]/40 bg-[#68A8A0]/10 px-3.5 py-1.5 text-[12px] font-medium text-[#1E564F] dark:text-[#9DD1CA]"
                          >
                            Faucet <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {w.custodyType === "custodial" && (
                          <button
                            type="button"
                            onClick={() => {
                              setExportWalletId(w.id);
                              setExportedKey(null);
                              setExportPassword("");
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] px-3.5 py-1.5 text-[12px] font-medium text-[#5C6566] dark:border-white/[0.14] dark:text-[#B4BCBE]"
                          >
                            <KeyRound className="h-3 w-3" /> Key
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDisconnect(w.id)}
                          aria-label={`Disconnect wallet ${w.name}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#9B4E56]/30 p-2 text-[12px] font-medium text-[#873B43] hover:bg-[#9B4E56]/10 dark:text-[#EBB0B7]"
                          title="Disconnect wallet"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {showLinked && primaryLinked && (
                <div className="rounded-[20px] border border-black/[0.08] bg-white p-6 shadow-[0_14px_38px_-26px_rgba(18,26,27,0.18)] dark:border-white/[0.09] dark:bg-[#1A2123] sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-5">
                    <div className="flex min-w-0 items-center gap-4">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F5F5F3] ring-1 ring-black/[0.06] dark:bg-[#232B2D] dark:ring-white/[0.1]">
                        <Image
                          src={logoForChain(primaryLinked.chainId)}
                          alt=""
                          width={28}
                          height={28}
                          unoptimized
                          className="object-contain"
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#6B7475] dark:text-[#9CA6A8]">
                          <span className="rounded-full bg-[#68A8A0]/15 px-2 py-0.5 text-[9.5px] font-semibold text-[#1E564F] dark:text-[#9DD1CA]">
                            Active Wallet
                          </span>
                          <span>{primaryLinked.walletProvider}</span>
                          <span>·</span>
                          <span className="font-mono normal-case">{primaryLinked.chainId}</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 font-mono text-[13.5px] font-medium">
                          <span className="truncate">{primaryLinked.address}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(primaryLinked.address, primaryLinked.id)}
                            aria-label="Copy wallet address"
                            className="shrink-0 text-[#788081] hover:text-[#1D2425] dark:hover:text-white"
                          >
                            {copiedId === primaryLinked.id ? (
                              <Check className="h-3.5 w-3.5 text-[#4A938A]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="mr-2 font-serif text-[28px] font-normal tabular-nums leading-none">
                        {primaryLinked.lastBalanceFormatted}{" "}
                        <span className="font-sans text-[12px] text-[#6B7475]">
                          {primaryLinked.lastSymbol}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSyncLinked(primaryLinked.id)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] px-3.5 py-1.5 text-[12px] font-medium hover:bg-black/[0.03] dark:border-white/[0.14]"
                      >
                        <RefreshCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} />
                        Sync
                      </button>
                      {primaryLinked.explorerUrl && (
                        <a
                          href={primaryLinked.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] px-3.5 py-1.5 text-[12px] font-medium hover:bg-black/[0.03] dark:border-white/[0.14]"
                        >
                          Explorer <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteLinked(primaryLinked.id)}
                        aria-label={`Remove linked wallet ${primaryLinked.label}`}
                        title="Disconnect wallet"
                        className="rounded-full border border-[#9B4E56]/30 p-2 text-[#873B43] hover:bg-[#9B4E56]/10 dark:text-[#EBB0B7]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {totalOthers > 0 && (
                <details className="mt-6 rounded-[16px] border border-black/[0.07] bg-white/60 px-5 py-3.5 dark:border-white/[0.08] dark:bg-white/[0.02]">
                  <summary className="cursor-pointer select-none text-[12.5px] font-medium text-[#5C6566] hover:text-[#1D2425] dark:text-[#9CA6A8] dark:hover:text-white">
                    Other saved wallets ({totalOthers})
                  </summary>
                  <div className="mt-3 divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                    {otherLinked.map((lw) => (
                      <div key={lw.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[12.5px]">
                        <span className="flex min-w-0 items-center gap-2.5 font-mono">
                          <Image src={logoForChain(lw.chainId)} alt="" width={18} height={18} unoptimized className="h-[18px] w-[18px] rounded-full object-contain" />
                          <span className="truncate">{lw.address}</span>
                          <span className="text-[11px] text-[#788081]">{lw.chainId}</span>
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteLinked(lw.id)}
                          aria-label={`Remove linked wallet ${lw.label}`}
                          className="text-[11.5px] font-medium text-[#873B43] hover:underline dark:text-[#EBB0B7]"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    {otherNear.map((w) => (
                      <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[12.5px]">
                        <span className="flex min-w-0 items-center gap-2.5 font-mono">
                          <Image src="/chains/near.png" alt="" width={18} height={18} unoptimized className="h-[18px] w-[18px] rounded-full object-contain" />
                          <span className="truncate">{w.accountId}</span>
                          <span className="text-[11px] text-[#788081]">near:{w.network}</span>
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDisconnect(w.id)}
                          aria-label={`Disconnect wallet ${w.name}`}
                          className="text-[11.5px] font-medium text-[#873B43] hover:underline dark:text-[#EBB0B7]"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </>
          );
        })()
      )}

      <AnimatePresence>
        {exportWalletId && (
          <>
            <motion.div
              key="export-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setExportWalletId(null);
                setExportedKey(null);
              }}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[4px]"
            />
            <motion.div
              key="export-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Export private key"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-[26px] border border-white/[0.1] bg-[#192021] p-7 text-[#F0F0EF] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.55)]"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-[25px] font-normal tracking-[-0.02em]">
                  Export Private Key
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setExportWalletId(null);
                    setExportedKey(null);
                  }}
                  aria-label="Close export modal"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-[#B4BCBE] transition-colors hover:bg-white/[0.14] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {exportedKey ? (
                <div className="mt-4 space-y-3.5">
                  <p className="text-[12.5px] leading-[1.5] text-[#F0BCC2]">
                    Never share this key. It grants FullAccess control of {exportedKey.accountId}. Clear your clipboard after pasting it safely.
                  </p>
                  <code className="block break-all rounded-[12px] border border-white/[0.1] bg-black/30 p-3.5 font-mono text-[11.5px]">
                    {exportedKey.privateKeyEd25519}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(exportedKey.privateKeyEd25519);
                        onToast("Copied private key — remember to clear your clipboard.");
                      } catch {
                        onToast("Clipboard unavailable — copy manually.", "error");
                      }
                      setExportWalletId(null);
                      setExportedKey(null);
                    }}
                    className="w-full rounded-full bg-[#F5F5F4] py-2.5 text-[13px] font-medium text-[#0E1012] transition-all hover:bg-white active:scale-[0.98]"
                  >
                    Copy &amp; Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleExport} className="mt-4 space-y-3.5">
                  <p className="text-[13px] text-[#B4BCBE]">
                    Confirm your account password to decrypt this key.
                  </p>
                  <input
                    required
                    type="password"
                    value={exportPassword}
                    onChange={(e) => setExportPassword(e.target.value)}
                    placeholder="Account password"
                    className="w-full rounded-[12px] bg-white/[0.08] px-4 py-3 text-[13px] text-white placeholder-[#7A8388] outline-none transition-all focus:bg-white/[0.11] focus:ring-2 focus:ring-white/[0.14]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-full bg-[#F5F5F4] py-2.5 text-[13px] font-medium text-[#0E1012] transition-all hover:bg-white active:scale-[0.98] disabled:opacity-50"
                  >
                    {busy ? "Verifying…" : "Reveal Key"}
                  </button>
                </form>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
