"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import type { CrossChainBudgetResult } from "@/lib/automa/chains/budget";
import type { MpcSignIntentPreview } from "@/lib/automa/chains/mpc";
import type { OracleSnapshot } from "@/lib/automa/chains/oracle";
import type {
  ChainBalanceResult,
  ChainDirectoryItem,
  ChainFamily,
  ChainTxStatusResult,
  FeeEstimateResult,
} from "@/lib/automa/chains/types";

interface ChainsPanelProps {
  initialChainId?: string;
  onToast: (message: string, tone?: "ok" | "error") => void;
}

const FAMILY_LABELS: Record<"all" | ChainFamily, string> = {
  all: "All",
  near: "NEAR",
  evm: "EVM",
  svm: "Solana",
  utxo: "UTXO",
  move: "Move",
};

export function ChainsPanel({ initialChainId, onToast }: ChainsPanelProps) {
  const [chains, setChains] = useState<ChainDirectoryItem[]>([]);
  const [oracle, setOracle] = useState<OracleSnapshot | null>(null);
  const [oracleBusy, setOracleBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [familyFilter, setFamilyFilter] = useState<"all" | ChainFamily>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live address inspector state
  const [selectedChainId, setSelectedChainId] = useState(
    initialChainId || "eip155:8453",
  );
  const [selectedAsset, setSelectedAsset] = useState("USDC");
  const [address, setAddress] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState<{
    balance: ChainBalanceResult | null;
    fee: FeeEstimateResult | null;
    error: string | null;
  } | null>(null);

  // Cross-chain USD budget evaluator state
  const [budgetChainId, setBudgetChainId] = useState("eip155:8453");
  const [budgetAsset, setBudgetAsset] = useState("USDC");
  const [budgetAmount, setBudgetAmount] = useState("12.50");
  const [maxPerTxUsd, setMaxPerTxUsd] = useState("25");
  const [dailyBudgetUsd, setDailyBudgetUsd] = useState("100");
  const [spent24hUsd, setSpent24hUsd] = useState("20");
  const [budgetBusy, setBudgetBusy] = useState(false);
  const [budgetResult, setBudgetResult] = useState<CrossChainBudgetResult | null>(
    null,
  );

  // Live tx finality checker state
  const [txChainId, setTxChainId] = useState("eip155:8453");
  const [txHashInput, setTxHashInput] = useState("");
  const [txBusy, setTxBusy] = useState(false);
  const [txResult, setTxResult] = useState<ChainTxStatusResult | null>(null);

  // NEAR Chain Signatures MPC dry-run state
  const [mpcChainId, setMpcChainId] = useState("eip155:84532");
  const [mpcAgentSlug, setMpcAgentSlug] = useState("research-agent");
  const [mpcPayload, setMpcPayload] = useState(
    '{"to":"0x000000000000000000000000000000000000dEaD","amount":"1000000"}',
  );
  const [mpcBusy, setMpcBusy] = useState(false);
  const [mpcResult, setMpcResult] = useState<MpcSignIntentPreview | null>(null);

  const loadOracle = useCallback(async (forceRefresh = false) => {
    setOracleBusy(true);
    try {
      const res = await fetch(
        forceRefresh ? "/api/v1/chains/prices?refresh=1" : "/api/v1/chains/prices",
        { cache: "no-store" },
      );
      const json = (await res.json()) as OracleSnapshot;
      setOracle(json);
    } catch {
      setOracle({
        ok: false,
        maxAgeSeconds: 300,
        source: "coingecko",
        fetchedAt: null,
        prices: {},
        error: "Unable to reach price oracle endpoint.",
      });
    } finally {
      setOracleBusy(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [chainsRes, oracleRes] = await Promise.all([
          fetch("/api/v1/chains", { cache: "no-store" }),
          fetch("/api/v1/chains/prices", { cache: "no-store" }).catch(() => null),
        ]);
        if (!chainsRes.ok) throw new Error("Failed to load chain registry.");
        const json = (await chainsRes.json()) as { chains: ChainDirectoryItem[] };
        if (active) setChains(json.chains);

        if (oracleRes) {
          const priceJson = (await oracleRes.json()) as OracleSnapshot;
          if (active) setOracle(priceJson);
        } else if (active) {
          setOracle({
            ok: false,
            maxAgeSeconds: 300,
            source: "coingecko",
            fetchedAt: null,
            prices: {},
            error: "Unable to reach price oracle endpoint.",
          });
        }
      } catch (err) {
        if (active) {
          onToast(
            err instanceof Error ? err.message : "Could not load networks.",
            "error",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [onToast]);

  const activeChain = chains.find((c) => c.chainId === selectedChainId);
  const budgetChain = chains.find((c) => c.chainId === budgetChainId);
  const filteredChains = chains.filter((c) =>
    familyFilter === "all" ? true : c.family === familyFilter,
  );

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1500);
    } catch {
      onToast("Could not access clipboard.", "error");
    }
  };

  const handleInspect = async (e: FormEvent) => {
    e.preventDefault();
    if (!address.trim() || inspecting) return;
    setInspecting(true);
    setInspectResult(null);
    try {
      const res = await fetch("/api/v1/chains/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chainId: selectedChainId,
          address: address.trim(),
          asset: selectedAsset || undefined,
        }),
      });
      const json = (await res.json()) as {
        balance?: ChainBalanceResult | null;
        fee?: FeeEstimateResult | null;
        error?: string | null;
      };
      if (!res.ok && !json.error) {
        throw new Error("RPC inspection failed.");
      }
      setInspectResult({
        balance: json.balance ?? null,
        fee: json.fee ?? null,
        error: json.error ?? null,
      });
      if (json.error) {
        onToast(json.error, "error");
      } else {
        onToast("Live RPC balance & fee fetched.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Inspection failed.";
      setInspectResult({ balance: null, fee: null, error: msg });
      onToast(msg, "error");
    } finally {
      setInspecting(false);
    }
  };

  const handleBudgetCheck = async (e: FormEvent) => {
    e.preventDefault();
    setBudgetBusy(true);
    setBudgetResult(null);
    try {
      const res = await fetch("/api/v1/chains/budget-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chainId: budgetChainId,
          asset: budgetAsset,
          amount: budgetAmount,
          maxPerTxUsd,
          dailyBudgetUsd,
          spent24hUsd,
        }),
      });
      const json = (await res.json()) as Partial<CrossChainBudgetResult> & {
        error?: string;
      };
      if (!Array.isArray(json.steps)) {
        throw new Error(json.error || "Budget evaluation failed.");
      }
      const typed = json as CrossChainBudgetResult;
      setBudgetResult(typed);
      onToast(
        typed.allowed
          ? `Approved: ${typed.amountUsdFormatted} within USD budget.`
          : "Blocked by fail-closed USD policy.",
        typed.allowed ? "ok" : "error",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Budget check failed.", "error");
    } finally {
      setBudgetBusy(false);
    }
  };

  const handleCheckTx = async (e: FormEvent) => {
    e.preventDefault();
    if (!txHashInput.trim() || txBusy) return;
    setTxBusy(true);
    setTxResult(null);
    try {
      const res = await fetch("/api/v1/chains/tx-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chainId: txChainId,
          txHash: txHashInput.trim(),
        }),
      });
      const json = (await res.json()) as Partial<ChainTxStatusResult> & {
        error?: string;
      };
      if (!res.ok || !json.status) {
        throw new Error(json.error || "Transaction lookup failed.");
      }
      setTxResult(json as ChainTxStatusResult);
      onToast(`Tx status: ${json.status}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Tx check failed.", "error");
    } finally {
      setTxBusy(false);
    }
  };

  const handlePrepareMpc = async (e: FormEvent) => {
    e.preventDefault();
    setMpcBusy(true);
    setMpcResult(null);
    try {
      const res = await fetch("/api/v1/chains/mpc/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chainId: mpcChainId,
          agentSlug: mpcAgentSlug,
          unsignedTxPayload: mpcPayload,
        }),
      });
      const json = (await res.json()) as MpcSignIntentPreview & { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not prepare MPC intent.");
      setMpcResult(json);
      onToast(`Prepared MPC intent for ${json.targetChainName} (${json.curve}).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "MPC preparation failed.", "error");
    } finally {
      setMpcBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-full border border-black/[0.1] bg-[#FAFAF9] px-4 py-2.5 text-[13px] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.12] dark:bg-[#151A1B]";

  return (
    <div className="space-y-8">
      {/* Live USD Oracle Strip */}
      <section className="rounded-[22px] border border-black/[0.07] bg-white p-5 shadow-[0_18px_46px_-28px_rgba(18,26,27,0.14)] dark:border-white/[0.08] dark:bg-[#1B2224] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081]">
              USD Price Oracle · Fail-Closed
            </p>
            <p className="mt-1 text-[12.5px] text-[#5C6566] dark:text-[#9CA6A8]">
              {oracle?.ok
                ? `Live ${oracle.source} feed · max staleness ${oracle.maxAgeSeconds}s`
                : oracle?.error || "Loading oracle prices…"}
            </p>
          </div>
          <button
            type="button"
            disabled={oracleBusy}
            onClick={() => void loadOracle(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] px-3.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-black/[0.03] disabled:opacity-50 dark:border-white/[0.14]"
          >
            <RefreshCw className={`h-3 w-3 ${oracleBusy ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {["NEAR", "ETH", "SOL", "BTC", "SUI", "USDC"].map((symbol) => {
            const p = oracle?.prices[symbol];
            return (
              <div
                key={symbol}
                className="rounded-[14px] border border-black/[0.06] bg-[#F7F7F5] px-4 py-3 dark:border-white/[0.08] dark:bg-[#151A1B]"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-[#788081]">
                  <span>{symbol}</span>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      p && !p.stale ? "bg-[#68A8A0]" : "bg-[#C27DAE]"
                    }`}
                  />
                </div>
                <div className="mt-1.5 font-serif text-[22px] font-normal tabular-nums leading-none">
                  {p ? p.priceUsdFormatted : "—"}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Multi-Chain RPC Inspector */}
      <section className="rounded-[22px] border border-black/[0.07] bg-white p-6 shadow-[0_18px_46px_-28px_rgba(18,26,27,0.16)] dark:border-white/[0.08] dark:bg-[#1B2224] sm:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-black/[0.06] pb-4 dark:border-white/[0.08]">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081]">
              Multi-Chain Adapter · Live RPC
            </p>
            <h2 className="mt-1 font-serif text-[24px] font-normal tracking-[-0.02em]">
              Inspect any address
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#68A8A0]/12 px-3 py-1 text-[11.5px] font-medium text-[#1E564F] dark:text-[#9DD1CA]">
            <Globe className="h-3 w-3" />
            CAIP-2 / CAIP-19 pinned
          </span>
        </div>

        <form
          onSubmit={handleInspect}
          className="mt-5 grid gap-3 sm:grid-cols-[180px_110px_1fr_auto]"
        >
          <select
            value={selectedChainId}
            onChange={(e) => {
              const nextId = e.target.value;
              setSelectedChainId(nextId);
              const nextChain = chains.find((c) => c.chainId === nextId);
              if (nextChain) {
                setSelectedAsset(
                  nextChain.assets[0]?.symbol ?? nextChain.nativeSymbol,
                );
              }
              setInspectResult(null);
            }}
            className={inputCls}
          >
            {chains.map((c) => (
              <option key={c.chainId} value={c.chainId}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedAsset}
            onChange={(e) => setSelectedAsset(e.target.value)}
            className={inputCls}
          >
            {(activeChain?.assets ?? []).map((a) => (
              <option key={a.assetId} value={a.symbol}>
                {a.symbol}
              </option>
            ))}
          </select>

          <input
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={
              activeChain?.family === "evm"
                ? "0x... EVM address"
                : activeChain?.family === "svm"
                  ? "Solana base58 address"
                  : "alice.testnet or 64-hex NEAR account"
            }
            className={`${inputCls} font-mono text-[12.5px]`}
          />

          <button
            type="submit"
            disabled={inspecting || loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1D2425] px-5 py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-all hover:bg-[#0E1213] active:scale-[0.98] disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#151A1B]"
          >
            {inspecting ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            Inspect
          </button>
        </form>

        {inspectResult && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mt-5 rounded-[16px] border p-4 text-[13px] ${
              inspectResult.error
                ? "border-[#9B4E56]/30 bg-[#9B4E56]/8 text-[#873B43] dark:border-[#D67E88]/30 dark:text-[#F0BCC2]"
                : "border-black/[0.07] bg-[#F7F7F5] dark:border-white/[0.09] dark:bg-[#151A1B]"
            }`}
          >
            {inspectResult.error ? (
              <p>{inspectResult.error}</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#788081]">
                    Verified Balance
                  </span>
                  <div className="mt-1 font-serif text-[26px] font-normal tabular-nums leading-none">
                    {inspectResult.balance?.amountFormatted}{" "}
                    <span className="font-sans text-[13px] text-[#6B7475]">
                      {inspectResult.balance?.symbol}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-[10.5px] text-[#788081]">
                    raw: {inspectResult.balance?.amountRaw} (
                    {inspectResult.balance?.decimals} dec)
                  </p>
                </div>

                <div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#788081]">
                    Estimated Fee
                  </span>
                  <div className="mt-1 font-mono text-[14px] font-medium tabular-nums">
                    {inspectResult.fee?.estimatedFeeFormatted}{" "}
                    {inspectResult.fee?.assetSymbol}
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-[1.4] text-[#6B7475] dark:text-[#9CA6A8]">
                    {inspectResult.fee?.note}
                  </p>
                </div>

                <div className="flex flex-col justify-between gap-2 sm:items-end">
                  <span className="truncate font-mono text-[10.5px] text-[#788081]">
                    {inspectResult.balance?.rpcSource}
                  </span>
                  {inspectResult.balance?.explorerAddressUrl && (
                    <a
                      href={inspectResult.balance.explorerAddressUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] bg-white px-3.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-black/[0.03] dark:border-white/[0.14] dark:bg-[#1E2426]"
                    >
                      Explorer <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </section>

      {/* Live Multi-Chain Tx Finality Checker */}
      <section className="rounded-[22px] border border-black/[0.07] bg-white p-6 shadow-[0_18px_46px_-28px_rgba(18,26,27,0.14)] dark:border-white/[0.08] dark:bg-[#1B2224]">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081]">
          Cross-Chain Finality · RPC Verification
        </p>
        <h3 className="mt-1 font-serif text-[22px] font-normal tracking-[-0.02em]">
          Check transaction status
        </h3>
        <form
          onSubmit={handleCheckTx}
          className="mt-4 grid gap-3 sm:grid-cols-[190px_1fr_auto]"
        >
          <select
            value={txChainId}
            onChange={(e) => {
              setTxChainId(e.target.value);
              setTxResult(null);
            }}
            className={inputCls}
          >
            {chains.map((c) => (
              <option key={c.chainId} value={c.chainId}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            required
            value={txHashInput}
            onChange={(e) => setTxHashInput(e.target.value)}
            placeholder="Paste tx hash, Solana signature, BTC txid, or Sui digest"
            className={`${inputCls} font-mono text-[12px]`}
          />
          <button
            type="submit"
            disabled={txBusy}
            className="rounded-full bg-[#1D2425] px-5 py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-all hover:bg-[#0E1213] active:scale-[0.98] disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#151A1B]"
          >
            {txBusy ? "Checking…" : "Verify"}
          </button>
        </form>
        {txResult && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-black/[0.06] bg-[#F7F7F5] px-4 py-3 text-[12.5px] dark:border-white/[0.08] dark:bg-[#151A1B]">
            <div>
              <span
                className={`mr-2.5 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.06em] ${
                  txResult.status === "confirmed"
                    ? "bg-[#68A8A0]/18 text-[#1E564F] dark:text-[#9DD1CA]"
                    : txResult.status === "failed"
                      ? "bg-[#9B4E56]/15 text-[#873B43] dark:text-[#F0BCC2]"
                      : "bg-black/[0.06] text-[#5C6566] dark:bg-white/[0.1] dark:text-[#DCE2E2]"
                }`}
              >
                {txResult.status}
              </span>
              <span className="text-[#4E5657] dark:text-[#C2CACB]">
                {txResult.detail}
              </span>
            </div>
            <a
              href={txResult.explorerTxUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#1D2425] underline underline-offset-4 dark:text-[#F0F0EF]"
            >
              Explorer <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </section>

      {/* Cross-Chain USD Budget Evaluator + NEAR Chain Signatures (MPC) */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* Fail-Closed USD Budget Check */}
        <section className="rounded-[22px] border border-black/[0.07] bg-white p-6 shadow-[0_18px_46px_-28px_rgba(18,26,27,0.16)] dark:border-white/[0.08] dark:bg-[#1B2224]">
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#68A8A0]" />
            Cross-Chain USD Policy Check
          </div>
          <h3 className="mt-1 font-serif text-[23px] font-normal tracking-[-0.02em]">
            Fail-closed budget simulator
          </h3>

          <form onSubmit={handleBudgetCheck} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={budgetChainId}
                onChange={(e) => {
                  const id = e.target.value;
                  setBudgetChainId(id);
                  const c = chains.find((item) => item.chainId === id);
                  if (c) setBudgetAsset(c.assets[0]?.symbol ?? c.nativeSymbol);
                }}
                className={inputCls}
              >
                {chains.map((c) => (
                  <option key={c.chainId} value={c.chainId}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={budgetAsset}
                onChange={(e) => setBudgetAsset(e.target.value)}
                className={inputCls}
              >
                {(budgetChain?.assets ?? []).map((a) => (
                  <option key={a.assetId} value={a.symbol}>
                    {a.symbol}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="block text-[11px] text-[#788081]">
                Amount
                <input
                  required
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className={`${inputCls} mt-1 font-mono text-[12px]`}
                />
              </label>
              <label className="block text-[11px] text-[#788081]">
                Max/tx ($)
                <input
                  required
                  value={maxPerTxUsd}
                  onChange={(e) => setMaxPerTxUsd(e.target.value)}
                  className={`${inputCls} mt-1 font-mono text-[12px]`}
                />
              </label>
              <label className="block text-[11px] text-[#788081]">
                Daily ($)
                <input
                  required
                  value={dailyBudgetUsd}
                  onChange={(e) => setDailyBudgetUsd(e.target.value)}
                  className={`${inputCls} mt-1 font-mono text-[12px]`}
                />
              </label>
              <label className="block text-[11px] text-[#788081]">
                Spent 24h ($)
                <input
                  required
                  value={spent24hUsd}
                  onChange={(e) => setSpent24hUsd(e.target.value)}
                  className={`${inputCls} mt-1 font-mono text-[12px]`}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={budgetBusy}
              className="w-full rounded-full bg-[#1D2425] py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-all hover:bg-[#0E1213] active:scale-[0.99] disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#151A1B]"
            >
              {budgetBusy ? "Evaluating…" : "Evaluate USD Policy"}
            </button>
          </form>

          {budgetResult && (
            <div className="mt-4 space-y-2 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
              <div className="flex items-center justify-between text-[12.5px] font-medium">
                <span
                  className={
                    budgetResult.allowed
                      ? "text-[#1E564F] dark:text-[#9DD1CA]"
                      : "text-[#873B43] dark:text-[#F0BCC2]"
                  }
                >
                  {budgetResult.allowed ? "ALLOWED" : "BLOCKED (FAIL-CLOSED)"}
                </span>
                {budgetResult.amountUsdFormatted && (
                  <span className="font-mono">{budgetResult.amountUsdFormatted}</span>
                )}
              </div>
              <ul className="space-y-1.5">
                {budgetResult.steps.map((s) => (
                  <li
                    key={s.step}
                    className="flex items-start gap-2 text-[11.5px] text-[#5C6566] dark:text-[#9CA6A8]"
                  >
                    {s.status === "pass" ? (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#68A8A0]" />
                    ) : (
                      <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C27DAE]" />
                    )}
                    <span>
                      <strong className="font-medium text-[#1D2425] dark:text-[#DCE2E2]">
                        {s.name}:
                      </strong>{" "}
                      {s.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* NEAR Chain Signatures (MPC) Dry-Run */}
        <section className="rounded-[22px] border border-white/[0.08] bg-gradient-to-b from-[#1D2425] to-[#151A1B] p-6 text-[#F0F0EF] shadow-[0_18px_46px_-28px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#9DD1CA]">
            <KeyRound className="h-3.5 w-3.5" />
            NEAR Chain Signatures · MPC
          </div>
          <h3 className="mt-1 font-serif text-[23px] font-normal tracking-[-0.02em]">
            Prepare cross-chain sign intent
          </h3>

          <form onSubmit={handlePrepareMpc} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={mpcChainId}
                onChange={(e) => setMpcChainId(e.target.value)}
                className="w-full rounded-full border border-white/[0.14] bg-white/[0.05] px-4 py-2.5 text-[13px] text-[#F0F0EF] outline-none"
              >
                {chains.map((c) => (
                  <option
                    key={c.chainId}
                    value={c.chainId}
                    className="bg-[#192021]"
                  >
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                value={mpcAgentSlug}
                onChange={(e) => setMpcAgentSlug(e.target.value)}
                placeholder="Agent slug"
                className="w-full rounded-full border border-white/[0.14] bg-white/[0.05] px-4 py-2.5 font-mono text-[12px] text-[#F0F0EF] outline-none"
              />
            </div>

            <textarea
              required
              rows={2}
              value={mpcPayload}
              onChange={(e) => setMpcPayload(e.target.value)}
              placeholder="Unsigned tx payload JSON or hex"
              className="w-full rounded-[14px] border border-white/[0.14] bg-white/[0.05] px-4 py-2.5 font-mono text-[11.5px] text-[#DCE2E2] outline-none"
            />

            <button
              type="submit"
              disabled={mpcBusy}
              className="w-full rounded-full bg-[#F0F0EF] py-2.5 text-[13px] font-medium text-[#151A1B] transition-all hover:bg-white active:scale-[0.99] disabled:opacity-50"
            >
              {mpcBusy ? "Preparing…" : "Prepare MPC Call Payload"}
            </button>
          </form>

          {mpcResult && (
            <div className="mt-4 space-y-2 border-t border-white/[0.1] pt-4 text-[11.5px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[#9DD1CA]">
                  {mpcResult.mpcContractId} · domain {mpcResult.domainId} (
                  {mpcResult.curve})
                </span>
                <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] uppercase tracking-[0.06em]">
                  {mpcResult.readyToBroadcast ? "Ready" : "Dry-run"}
                </span>
              </div>
              <p className="break-all font-mono text-[11px] text-[#C2CACB]">
                path: {mpcResult.derivationPath}
              </p>
              <p className="break-all font-mono text-[10.5px] text-[#9DA8AA]">
                digest: {mpcResult.payloadDigestHex}
              </p>
              {mpcResult.blockReason && (
                <p className="rounded-[10px] bg-white/[0.06] px-3 py-2 text-[11px] text-[#DCE2E2]">
                  {mpcResult.blockReason}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Supported Chain Registry */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-[23px] font-normal tracking-[-0.02em]">
            Chain registry ({filteredChains.length})
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "near", "evm", "svm", "utxo", "move"] as const).map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => setFamilyFilter(fam)}
                className={`rounded-full px-3.5 py-1 text-[12px] font-medium transition-colors ${
                  familyFilter === fam
                    ? "bg-[#1D2425] text-[#F5F5F3] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                    : "border border-black/[0.1] text-[#6B7475] hover:border-black/[0.25] dark:border-white/[0.12] dark:hover:border-white/[0.28]"
                }`}
              >
                {FAMILY_LABELS[fam]}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-[13.5px] text-[#6B7475]">Loading chains…</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredChains.map((c) => (
              <div
                key={c.chainId}
                className="flex flex-col justify-between gap-4 rounded-[20px] border border-black/[0.07] bg-white p-5 shadow-[0_12px_30px_-24px_rgba(18,26,27,0.16)] transition-colors hover:border-black/[0.14] dark:border-white/[0.08] dark:bg-[#1B2224] dark:hover:border-white/[0.16]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-serif text-[21px] font-normal leading-tight">
                          {c.name}
                        </h4>
                        <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[#5C6566] dark:bg-white/[0.08] dark:text-[#B4BCBE]">
                          {c.family}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#788081]">
                        {c.chainId} · {c.nativeDecimals} dec · {c.finalityLabel}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium ${
                        c.capabilities.directSigning
                          ? "bg-[#68A8A0]/15 text-[#1E564F] dark:text-[#9DD1CA]"
                          : "bg-black/[0.05] text-[#5C6566] dark:bg-white/[0.08] dark:text-[#C2CACB]"
                      }`}
                    >
                      {c.capabilities.directSigning
                        ? "Signing Live"
                        : "Read / MPC Next"}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
                    {c.assets.map((asset) => (
                      <div
                        key={asset.assetId}
                        className="flex items-center justify-between gap-2 text-[11.5px]"
                      >
                        <span className="font-medium">
                          {asset.symbol}{" "}
                          <span className="font-normal text-[#788081]">
                            ({asset.decimals}d)
                          </span>
                        </span>
                        {asset.contractAddress ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(asset.contractAddress!, asset.assetId)
                            }
                            title="Copy pinned contract / mint address"
                            className="inline-flex max-w-[190px] items-center gap-1 truncate font-mono text-[10.5px] text-[#5C6566] transition-colors hover:text-[#1D2425] dark:text-[#9CA6A8] dark:hover:text-white"
                          >
                            <span className="truncate">
                              {asset.contractAddress.slice(0, 6)}…
                              {asset.contractAddress.slice(-4)}
                            </span>
                            {copiedId === asset.assetId ? (
                              <Check className="h-3 w-3 shrink-0 text-[#4A938A]" />
                            ) : (
                              <Copy className="h-3 w-3 shrink-0" />
                            )}
                          </button>
                        ) : (
                          <span className="font-mono text-[10.5px] text-[#788081]">
                            native
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-black/[0.05] pt-3 text-[11.5px] text-[#6B7475] dark:border-white/[0.06]">
                  <a
                    href={c.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 transition-colors hover:text-[#1D2425] dark:hover:text-white"
                  >
                    Explorer <ExternalLink className="h-3 w-3" />
                  </a>
                  {c.faucetUrl && (
                    <a
                      href={c.faucetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1E564F] hover:underline dark:text-[#9DD1CA]"
                    >
                      Faucet <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
