"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  LogOut,
  Pause,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import AutomaLogo from "@/components/ui/AutomaLogo";
import BetaBanner from "@/components/ui/BetaBanner";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { pctUsed } from "@/lib/automa/money";
import type {
  BudgetPeriod,
  DashboardSnapshot,
  PaymentRequestRecord,
  PaymentStatus,
} from "@/lib/automa/types";
import { AuthGate } from "./AuthGate";
import { ChainsPanel } from "./ChainsPanel";
import { ChainSelector } from "./ChainSelector";
import { getOperatingChain } from "./chain-options";
import { ChatPanel } from "./ChatPanel";
import type { ChainId } from "@/lib/automa/chains/types";
import { CommandPalette, type PaletteCommand } from "./CommandPalette";
import { ConnectWalletModal } from "./ConnectWalletModal";
import { PoliciesPanel } from "./PoliciesPanel";
import { PolicyTraceDrawer } from "./PolicyTraceDrawer";
import { RegisterAgentModal } from "./RegisterAgentModal";
import { SimulatorPanel } from "./SimulatorPanel";
import {
  AgentStatusBadge,
  PaymentStatusBadge,
  ServiceStatusBadge,
} from "./StatusBadge";
import { WalletsPanel } from "./WalletsPanel";
import { WebhooksPanel } from "./WebhooksPanel";
import { useDialogA11y } from "./useDialogA11y";

type TabId =
  | "overview"
  | "chat"
  | "wallets"
  | "agents"
  | "networks"
  | "activity"
  | "developers";

const NAV_TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "chat", label: "Chat" },
  { id: "wallets", label: "Wallet" },
  { id: "agents", label: "Agents" },
  { id: "networks", label: "Networks" },
  { id: "activity", label: "Activity" },
  { id: "developers", label: "Developers" },
];

export function AutomaWorkspace() {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [agentSub, setAgentSub] = useState<"list" | "policies">("list");
  const [selectedPolicyAgentId, setSelectedPolicyAgentId] = useState<string | undefined>(undefined);
  const [activitySub, setActivitySub] = useState<"payments" | "audit">("payments");
  const [devSub, setDevSub] = useState<"api" | "services" | "webhooks">("api");
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "all">("all");
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [connectWalletOpen, setConnectWalletOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeChainId, setActiveChainId] = useState<ChainId>("near:testnet");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("automa-active-chain") as ChainId | null;
      if (saved) {
        const t = window.setTimeout(() => setActiveChainId(saved), 0);
        return () => window.clearTimeout(t);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleChainChange = useCallback((nextChainId: ChainId) => {
    setActiveChainId(nextChainId);
    try {
      window.localStorage.setItem("automa-active-chain", nextChainId);
    } catch {
      // ignore storage errors
    }
  }, []);

  const activeChain = getOperatingChain(activeChainId);
  const [linkedRefreshKey, setLinkedRefreshKey] = useState(0);
  const [linkedWallets, setLinkedWallets] = useState<
    Array<{ id: string; chainId: string; address: string }>
  >([]);
  const [rotatedKeyModal, setRotatedKeyModal] = useState<{
    agentSlug: string;
    key: string;
  } | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: "ok" | "error";
  } | null>(null);

  const [svcName, setSvcName] = useState("");
  const [svcRecipient, setSvcRecipient] = useState("");
  const [svcCategory, setSvcCategory] = useState("AI Inference");
  const [svcPrice, setSvcPrice] = useState("0.05");
  const [copiedCurl, setCopiedCurl] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const rotatedKeyModalRef = useDialogA11y<HTMLDivElement>(
    Boolean(rotatedKeyModal),
    () => setRotatedKeyModal(null),
  );

  // Global Cmd+K / Ctrl+K shortcut for quick console navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback(
    (message: string, tone: "ok" | "error" = "ok") => {
      setToast({ message, tone });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 4000);
    },
    [],
  );

  const loadState = useCallback(async () => {
    const res = await fetch("/api/v1/state", { cache: "no-store" });
    if (res.status === 401) {
      setUnauthenticated(true);
      setSnapshot(null);
      return;
    }
    if (!res.ok) throw new Error("Failed to load workspace.");
    const data = (await res.json()) as DashboardSnapshot;
    setUnauthenticated(false);
    setSnapshot(data);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/v1/state", { cache: "no-store" });
        if (!active) return;
        if (res.status === 401) {
          setUnauthenticated(true);
          setSnapshot(null);
        } else if (res.ok) {
          const data = (await res.json()) as DashboardSnapshot;
          setSnapshot(data);
          setUnauthenticated(false);
        }
      } catch {
        if (active) showToast("Unable to reach Automa backend.", "error");
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  // Refuse unauthenticated query-param auto-connect (CSRF protection); clean URL cleanly.
  useEffect(() => {
    if (!authChecked) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("account_id") || params.has("public_key")) {
      window.history.replaceState({}, "", window.location.pathname);
      const t = window.setTimeout(() => {
        showToast(
          "Use Connect Wallet inside the console to link a NEAR account safely.",
          "error",
        );
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [authChecked, showToast]);

  useEffect(() => {
    if (!authChecked || unauthenticated) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/v1/linked-wallets", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = (await res.json()) as {
          wallets?: Array<{ id: string; chainId: string; address: string }>;
        };
        if (active) setLinkedWallets(json.wallets ?? []);
      } catch {
        // ignore background fetch errors
      }
    })();
    return () => {
      active = false;
    };
  }, [authChecked, unauthenticated, linkedRefreshKey]);

  const handleLogout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setSnapshot(null);
    setUnauthenticated(true);
    setTab("overview");
  };

  const handleRegisterAgent = async (payload: {
    name: string;
    role: string;
    walletId: string;
    maxPerPayment: string;
    budgetPeriod: BudgetPeriod;
    budgetLimit: string;
    approvedRecipients: string[];
    requireHumanApprovalForNewRecipients: boolean;
    humanApprovalThreshold?: string | null;
  }): Promise<string | null> => {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        snapshot?: DashboardSnapshot;
        apiKeyOnce?: string;
        error?: string;
      };
      if (!res.ok || !json.snapshot || !json.apiKeyOnce) {
        throw new Error(json.error || "Registration failed.");
      }
      setSnapshot(json.snapshot);
      showToast("Agent registered & key issued.");
      return json.apiKeyOnce;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleAgentAction = async (
    agentId: string,
    agentSlug: string,
    action: "pause" | "resume" | "revoke" | "rotate_key",
  ) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/agents/${agentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as {
        snapshot?: DashboardSnapshot;
        apiKeyOnce?: string;
        error?: string;
      };
      if (!res.ok || !json.snapshot) throw new Error(json.error || "Failed.");
      setSnapshot(json.snapshot);
      if (json.apiKeyOnce) {
        setRotatedKeyModal({ agentSlug, key: json.apiKeyOnce });
      }
      showToast(`Agent ${agentSlug}: ${action.replace("_", " ")}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async (
    agentId: string,
    payload: {
      enabled: boolean;
      maxPerPayment: string;
      budgetPeriod: BudgetPeriod;
      budgetLimit: string;
      approvedRecipients: string[];
      requireHumanApprovalForNewRecipients: boolean;
      humanApprovalThreshold: string | null;
      expiresAt: string | null;
    },
  ) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/policies/${agentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to save policy.");
      setSnapshot(json);
      showToast("Policy saved.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (
    requestId: string,
    action: "approve" | "reject",
    note?: string,
  ) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/payments/requests/${requestId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Decision failed.");
      setSnapshot(json);
      showToast(
        action === "approve"
          ? "Approved & broadcast on NEAR."
          : "Rejected and released reservation.",
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (requestId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/payments/requests/${requestId}/reconcile`, {
        method: "POST",
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Reconciliation failed.");
      setSnapshot(json);
      showToast("Verified transaction status on NEAR RPC.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (requestId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/payments/requests/${requestId}/cancel`, {
        method: "POST",
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Cancel failed.");
      setSnapshot(json);
      showToast("Cancelled request.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAddService = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: svcName,
          recipientId: svcRecipient,
          category: svcCategory,
          unitPrice: svcPrice,
        }),
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed.");
      setSnapshot(json);
      setSvcName("");
      setSvcRecipient("");
      showToast("Service added.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleService = async (
    serviceId: string,
    status: "verified" | "disabled",
  ) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/services/${serviceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed.");
      setSnapshot(json);
      showToast(`Service marked ${status}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F5F3] text-[#1D2425] dark:bg-[#151A1B] dark:text-[#F0F0EF]">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center gap-3"
        >
          <div className="animate-breathe">
            <AutomaLogo size={38} variant="auto" priority />
          </div>
          <span className="text-[11.5px] font-medium uppercase tracking-[0.16em] text-[#788081]">
            Opening workspace
          </span>
        </motion.div>
      </div>
    );
  }

  if (unauthenticated || !snapshot) {
    return (
      <AuthGate
        onAuthenticated={async () => {
          setAuthChecked(false);
          try {
            await loadState();
          } finally {
            setAuthChecked(true);
          }
        }}
      />
    );
  }

  const primaryNearHeader =
    snapshot.wallets.find((w) => `near:${w.network}` === activeChainId) ??
    snapshot.wallets[0];
  const primaryLinkedHeader =
    linkedWallets.find((w) => w.chainId === activeChainId) ?? linkedWallets[0];
  const activeWalletHeader =
    primaryNearHeader && (activeChainId.startsWith("near:") || !primaryLinkedHeader)
      ? {
          address: primaryNearHeader.accountId,
          logo: "/chains/near.png",
        }
      : primaryLinkedHeader
        ? {
            address: primaryLinkedHeader.address,
            logo: getOperatingChain(primaryLinkedHeader.chainId).logo,
          }
        : null;
  const hasAnyWallet = Boolean(activeWalletHeader);

  const selectedRequest: PaymentRequestRecord | null =
    snapshot.requests.find((r) => r.requestId === selectedRequestId) ?? null;

  const filteredRequests = snapshot.requests.filter((r) =>
    statusFilter === "all" ? true : r.status === statusFilter,
  );

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3005";
  const curlSnippet = `curl -X POST ${origin}/api/v1/payments/requests \\
  -H "Content-Type: application/json" \\
  -H "x-agent-key: atm_test_YOUR_KEY" \\
  -d '{
    "idempotency_key": "unique-op-001",
    "agent_id": "${snapshot.agents[0]?.slug ?? "research-agent"}",
    "network": "testnet",
    "asset": "NEAR",
    "recipient": "receiver.testnet",
    "amount": "0.01",
    "purpose": "Pay verified API service"
  }'`;

  return (
    <div className="automa-app-bg flex min-h-screen flex-col bg-[#F5F5F3] text-[#1D2425] dark:bg-[#151A1B] dark:text-[#F0F0EF]">
      {/* Sticky Beta Banner + Quiet Minimal Top Nav */}
      <div className="sticky top-0 z-40">
        <BetaBanner />
        <header className="border-b border-black/[0.06] bg-[#F5F5F3]/85 backdrop-blur-xl transition-colors duration-200 dark:border-white/[0.07] dark:bg-[#151A1B]/85">
          <div className="mx-auto flex h-[68px] max-w-[1160px] items-center justify-between gap-3 px-4 sm:px-6 md:px-10">
            <Link
              href="/"
              className="group flex shrink-0 items-center gap-2.5 text-[17px] font-semibold tracking-[-0.02em]"
            >
              <AutomaLogo
                size={30}
                variant="auto"
                priority
                className="transition-transform duration-300 group-hover:scale-105"
              />
              <span>Automa</span>
            </Link>

            <nav
              aria-label="Console navigation"
              className="hidden items-center gap-8 md:flex"
            >
              {NAV_TABS.map((item) => {
                const active = tab === item.id;
                const badge =
                  item.id === "activity" && snapshot.summary.pendingApprovalCount > 0
                    ? snapshot.summary.pendingApprovalCount
                    : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`relative inline-flex items-center gap-1.5 py-2 text-[13px] font-medium tracking-[-0.01em] transition-colors ${
                      active
                        ? "text-[#1D2425] dark:text-white"
                        : "text-[#6E7677] hover:text-[#1D2425] dark:text-[#8E989A] dark:hover:text-white"
                    }`}
                  >
                    {item.label}
                    {badge !== null && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C27DAE]" />
                    )}
                    {active && (
                      <motion.span
                        layoutId="console-nav-indicator"
                        transition={{ type: "spring", stiffness: 400, damping: 34 }}
                        className="absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-gradient-to-r from-[#68A8A0] via-[#8FA4DC] to-[#E5B7D5]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open command palette"
                title="Quick jump (Ctrl+K / Cmd+K)"
                className="hidden items-center gap-1.5 rounded-full border border-black/[0.09] bg-white/80 px-2.5 py-1.5 text-[11.5px] font-medium text-[#6B7475] transition-colors hover:border-black/[0.2] hover:text-[#1D2425] dark:border-white/[0.11] dark:bg-[#1E2426] dark:text-[#9CA6A8] dark:hover:text-white lg:inline-flex"
              >
                <Search className="h-3 w-3" aria-hidden="true" />
                <kbd className="font-mono text-[10px]">⌘K</kbd>
              </button>
              <ChainSelector value={activeChainId} onChange={handleChainChange} compact />
              <button
                type="button"
                onClick={() => setConnectWalletOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                  activeWalletHeader
                    ? "border border-black/[0.1] bg-white text-[#1D2425] hover:bg-black/[0.03] dark:border-white/[0.12] dark:bg-[#1E2426] dark:text-[#F0F0EF]"
                    : "bg-[#1D2425] text-[#F5F5F3] hover:bg-[#0E1213] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                }`}
              >
                {activeWalletHeader ? (
                  <>
                    <Image
                      src={activeWalletHeader.logo}
                      alt=""
                      width={14}
                      height={14}
                      unoptimized
                      className="h-3.5 w-3.5 shrink-0 rounded-full object-contain"
                    />
                    <span className="max-w-[104px] truncate font-mono text-[11.5px]">
                      {activeWalletHeader.address.length > 16
                        ? `${activeWalletHeader.address.slice(0, 6)}…${activeWalletHeader.address.slice(-4)}`
                        : activeWalletHeader.address}
                    </span>
                  </>
                ) : (
                  <>
                    <Wallet className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Connect wallet</span>
                  </>
                )}
              </button>
              <ThemeToggle onDark={false} />
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                title={`Sign out (${snapshot.user.email})`}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white p-2 text-[12.5px] font-medium text-[#1D2425] transition-colors hover:bg-black/[0.03] dark:border-white/[0.12] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:hover:bg-white/[0.08]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            role="navigation"
            aria-label="Console sections"
            className="flex gap-1.5 overflow-x-auto border-t border-black/[0.05] px-4 py-2 [scrollbar-width:none] dark:border-white/[0.06] sm:px-6 md:hidden"
          >
            {NAV_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => setTab(item.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                  tab === item.id
                    ? "bg-[#1D2425] text-white dark:bg-[#F0F0EF] dark:text-[#171C1D]"
                    : "text-[#6B7475] hover:bg-black/[0.04]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>
      </div>

      {/* Main Content — no footer in app */}
      <main id="main" className="mx-auto w-full max-w-[1160px] flex-1 px-4 pt-7 pb-10 sm:px-6 md:px-10 md:pt-11">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* OVERVIEW — Ultra-clean Private Wealth Treasury with Coins Asset */}
            {tab === "overview" && (
              <div className="space-y-12 md:space-y-14">
                <h1 className="sr-only">Automa Console Overview</h1>
                {/* Sculptural Treasury Hero Card */}
                <section className="relative overflow-hidden rounded-[24px] border border-black/[0.06] bg-gradient-to-br from-[#FFFFFF] via-[#F2F6FA] to-[#DCE8F5] shadow-[0_28px_70px_-34px_rgba(29,36,37,0.18)] dark:border-white/[0.08] dark:from-[#1A2125] dark:via-[#171E22] dark:to-[#13191D]">
                  {/* Right-edge bespoke stacked platinum coin artwork */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-[68%] overflow-hidden opacity-35 sm:w-[52%] sm:opacity-100"
                  >
                    <Image
                      src="/automa-premium-stack.jpg"
                      alt=""
                      fill
                      priority
                      unoptimized
                      sizes="(max-width: 1160px) 55vw, 600px"
                      className="object-cover object-center opacity-95 [mask-image:linear-gradient(to_right,transparent_0%,black_30%,black_100%)] dark:opacity-40 dark:brightness-[0.82] dark:contrast-[1.08]"
                    />
                  </div>

                  <div className="relative z-10 flex min-h-[250px] max-w-[600px] flex-col justify-between p-7 sm:min-h-[296px] sm:p-11 md:p-12">
                    <div>
                      <div className="inline-flex items-center gap-2 rounded-full border border-[#68A8A0]/25 bg-[#68A8A0]/10 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#1E564F] dark:border-[#68A8A0]/30 dark:bg-[#68A8A0]/12 dark:text-[#A4DDD6]">
                        <Image
                          src={activeChain.logo}
                          alt=""
                          width={14}
                          height={14}
                          unoptimized
                          className="h-3.5 w-3.5 rounded-full object-contain"
                        />
                        {activeChain.name} ·{" "}
                        {activeChain.directSigning ? "Live Signing" : "Read + MPC"}
                      </div>

                      <div className="mt-5 font-serif text-[clamp(3rem,5.4vw,4.3rem)] font-normal tabular-nums leading-[1.0] tracking-[-0.03em]">
                        {snapshot.summary.totalBalanceNear}
                        <span className="ml-2.5 font-sans text-[18px] font-normal tracking-[-0.01em] text-[#6B7475] dark:text-[#8E989A]">
                          NEAR
                        </span>
                      </div>

                      <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] text-[#5C6566] dark:text-[#9CA6A8]">
                        <span>
                          Spendable{" "}
                          <span className="font-medium tabular-nums text-[#1D2425] dark:text-[#F0F0EF]">
                            {snapshot.summary.availableNear}
                          </span>
                        </span>
                        <span className="opacity-35">·</span>
                        <span>
                          Reserved{" "}
                          <span className="font-medium tabular-nums text-[#1D2425] dark:text-[#F0F0EF]">
                            {snapshot.summary.reservedNear}
                          </span>
                        </span>
                        <span className="opacity-35">·</span>
                        <span>
                          24h{" "}
                          <span className="font-medium tabular-nums text-[#1D2425] dark:text-[#F0F0EF]">
                            {snapshot.summary.spent24hNear}
                          </span>
                        </span>
                      </p>
                    </div>

                    <div className="mt-9 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        data-gsap="magnetic"
                        onClick={() => setTab("chat")}
                        className="rounded-full bg-gradient-to-r from-[#173634] via-[#1F2F42] to-[#36263A] px-5 py-2.5 text-[13px] font-medium text-[#F7F9F9] shadow-[0_10px_24px_-12px_rgba(31,47,66,0.55)] transition-all hover:brightness-110 active:scale-[0.985] dark:from-[#9DD1CA] dark:via-[#B8C7F0] dark:to-[#ECCBE0] dark:text-[#111617]"
                      >
                        Ask AI to send
                      </button>
                      <button
                        type="button"
                        onClick={() => setConnectWalletOpen(true)}
                        className="rounded-full border border-black/[0.12] bg-white/80 px-5 py-2.5 text-[13px] font-medium text-[#1D2425] backdrop-blur-sm transition-colors hover:bg-white dark:border-white/[0.16] dark:bg-white/[0.06] dark:text-[#F0F0EF] dark:hover:bg-white/[0.12]"
                      >
                        {hasAnyWallet ? "Switch wallet" : "Connect wallet"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab("networks")}
                        className="rounded-full px-3.5 py-2.5 text-[12.5px] font-medium text-[#4E5657] transition-colors hover:text-[#1D2425] dark:text-[#B4BCBE] dark:hover:text-white"
                      >
                        15 networks →
                      </button>
                    </div>
                  </div>
                </section>

                {/* Minimal 3-Column Visual Asset Strip — showcasing bespoke Automa hardware renders */}
                <section className="grid gap-4 sm:grid-cols-3">
                  {[
                    {
                      idx: "01",
                      label: "Active wallet",
                      value: hasAnyWallet ? "1" : "0",
                      action: "Open →",
                      image: "/automa-premium-vault.jpg",
                      imageClass:
                        "object-cover object-right opacity-90 [mask-image:linear-gradient(to_right,transparent_0%,black_34%,black_100%)] dark:opacity-40 dark:brightness-[0.8]",
                      surface:
                        "from-[#F6F9FD] via-[#EEF3FA] to-[#E0EAF7] dark:from-[#1B232B] dark:via-[#182027] dark:to-[#141A20]",
                      accentBorder: "border-[#8FA4DC]/22 dark:border-[#8FA4DC]/20",
                      onClick: () => setTab("wallets"),
                    },
                    {
                      idx: "02",
                      label: "Active agents",
                      value: `${snapshot.summary.activeAgentCount}`,
                      action: "Manage →",
                      image: "/automa-premium-ring.jpg",
                      imageClass:
                        "object-contain object-right opacity-90 mix-blend-multiply dark:opacity-60 dark:mix-blend-screen dark:invert-[0.92]",
                      surface:
                        "from-[#F5FAF9] via-[#ECF5F4] to-[#E0EFEC] dark:from-[#182524] dark:via-[#162020] dark:to-[#131B1B]",
                      accentBorder: "border-[#68A8A0]/25 dark:border-[#68A8A0]/22",
                      onClick: () => {
                        setAgentSub("list");
                        setTab("agents");
                      },
                    },
                    {
                      idx: "03",
                      label: "Pending review",
                      value: `${snapshot.summary.pendingApprovalCount}`,
                      action: "Inspect →",
                      image: "/automa-premium-arc.jpg",
                      imageClass:
                        "object-cover object-[center_42%] opacity-90 [mask-image:linear-gradient(to_right,transparent_0%,black_38%,black_100%)] dark:opacity-40 dark:brightness-[0.8]",
                      surface:
                        "from-[#FDF7FA] via-[#F7EEF3] to-[#EFE2EA] dark:from-[#261D24] dark:via-[#201920] dark:to-[#1A151B]",
                      accentBorder: "border-[#C27DAE]/25 dark:border-[#E5B7D5]/20",
                      onClick: () => setTab("activity"),
                    },
                  ].map((item) => (
                    <button
                      key={item.idx}
                      type="button"
                      onClick={item.onClick}
                      className={`group relative flex min-h-[142px] flex-col justify-between overflow-hidden rounded-[20px] border ${item.accentBorder} bg-gradient-to-br ${item.surface} p-6 text-left shadow-[0_18px_40px_-28px_rgba(29,36,37,0.16)] transition-all hover:-translate-y-0.5 hover:border-black/[0.16] dark:hover:border-white/[0.2]`}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-[62%] overflow-hidden transition-transform duration-500 group-hover:scale-[1.04]"
                      >
                        <Image
                          src={item.image}
                          alt=""
                          fill
                          unoptimized
                          sizes="(max-width: 640px) 60vw, 260px"
                          className={item.imageClass}
                        />
                      </div>
                      <span className="relative z-10 text-[11px] font-medium uppercase tracking-[0.12em] text-[#6B7475] dark:text-[#9CA6A8]">
                        {item.idx} — {item.label}
                      </span>
                      <div className="relative z-10 mt-6 flex items-baseline justify-between gap-2">
                        <span className="font-serif text-[36px] font-normal tabular-nums leading-none">
                          {item.value}
                        </span>
                        <span className="text-[12.5px] font-medium text-[#4E5657] transition-transform group-hover:translate-x-0.5 dark:text-[#B4BCBE]">
                          {item.action}
                        </span>
                      </div>
                    </button>
                  ))}
                </section>

                {/* Multi-Chain Coverage Strip */}
                <section className="flex flex-wrap items-center justify-between gap-4 border-y border-black/[0.07] py-5 dark:border-white/[0.08]">
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { label: "NEAR", dot: "bg-[#68A8A0]", note: "Signing Live" },
                      { label: "EVM · 7", dot: "bg-[#627EEA]", note: "Base · ETH · Arb · OP · POL" },
                      { label: "Solana · 2", dot: "bg-[#9945FF]", note: "Read + MPC" },
                      { label: "Bitcoin · 2", dot: "bg-[#F7931A]", note: "UTXO + MPC" },
                      { label: "Sui · 2", dot: "bg-[#4DA2FF]", note: "Move + MPC" },
                    ].map((fam) => (
                      <button
                        key={fam.label}
                        type="button"
                        onClick={() => setTab("networks")}
                        title={fam.note}
                        className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#2E3637] transition-all hover:-translate-y-px hover:border-black/[0.2] dark:border-white/[0.1] dark:bg-[#1B2224] dark:text-[#DCE2E2] dark:hover:border-white/[0.22]"
                      >
                        <span className={`h-2 w-2 rounded-full ${fam.dot}`} />
                        {fam.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("networks")}
                    className="text-[12.5px] font-medium text-[#5C6566] transition-colors hover:text-[#1D2425] dark:text-[#9CA6A8] dark:hover:text-white"
                  >
                    Inspect balances, USD caps &amp; MPC →
                  </button>
                </section>

                {/* Quiet Alerts (only shown if actionable) */}
                {snapshot.alerts.length > 0 && (
                  <section className="divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                    {snapshot.alerts.slice(0, 3).map((alert) => (
                      <button
                        key={alert.id}
                        type="button"
                        onClick={() =>
                          setTab(
                            alert.targetTab === "policies"
                              ? "agents"
                              : alert.targetTab === "webhooks"
                                ? "developers"
                                : alert.targetTab,
                          )
                        }
                        className="group flex w-full items-center justify-between gap-4 py-4 text-left transition-opacity hover:opacity-75"
                      >
                        <div className="flex items-center gap-3">
                          <AlertTriangle
                            className={`h-4 w-4 shrink-0 ${
                              alert.severity === "critical"
                                ? "text-[#9B4E56]"
                                : alert.severity === "warning"
                                  ? "text-[#9C668C]"
                                  : "text-[#68A8A0]"
                            }`}
                          />
                          <span className="text-[14px] font-medium">{alert.title}</span>
                        </div>
                        <span className="shrink-0 text-[12.5px] text-[#6B7475] transition-transform group-hover:translate-x-0.5">
                          →
                        </span>
                      </button>
                    ))}
                  </section>
                )}

                {/* Calm Recent Activity */}
                <section>
                  <div className="flex items-baseline justify-between pb-4">
                    <h2 className="font-serif text-[26px] font-normal tracking-[-0.02em]">
                      Recent activity
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab("activity")}
                      className="text-[13px] font-medium text-[#6B7475] transition-colors hover:text-[#1D2425] dark:hover:text-white"
                    >
                      View all
                    </button>
                  </div>

                  <div className="border-t border-black/[0.07] dark:border-white/[0.08]">
                    {snapshot.requests.length === 0 ? (
                      <p className="py-12 text-[14px] text-[#6B7475] dark:text-[#8E989A]">
                        No transactions yet. Once an agent submits a payment, its full policy trace will appear here.
                      </p>
                    ) : (
                      <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                        {snapshot.requests.slice(0, 5).map((r) => (
                          <button
                            key={r.requestId}
                            type="button"
                            onClick={() => setSelectedRequestId(r.requestId)}
                            className="flex w-full items-center justify-between gap-4 py-4 text-left transition-opacity hover:opacity-75"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-2.5">
                                <span className="font-mono text-[13.5px] font-medium tabular-nums">
                                  {r.amountNear} NEAR
                                </span>
                                <span className="font-mono text-[12px] text-[#6B7475] dark:text-[#98A2A4]">
                                  → {r.recipient}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-[12.5px] text-[#788081]">
                                {r.agentSlug} · {r.purpose}
                              </p>
                            </div>
                            <PaymentStatusBadge status={r.status} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* AI PAYMENT CHAT */}
            {tab === "chat" && (
              <ChatPanel
                wallets={snapshot.wallets}
                onUpdated={setSnapshot}
                onConnectWallet={() => setConnectWalletOpen(true)}
                onToast={showToast}
              />
            )}

            {/* WALLETS */}
            {tab === "wallets" && (
              <WalletsPanel
                wallets={snapshot.wallets}
                activeChainId={activeChainId}
                onChainChange={handleChainChange}
                refreshKey={linkedRefreshKey}
                onConnectClick={() => setConnectWalletOpen(true)}
                onLinkedChanged={() => setLinkedRefreshKey((k) => k + 1)}
                onOpenNetworks={() => setTab("networks")}
                onUpdated={setSnapshot}
                onToast={showToast}
              />
            )}

            {/* AGENTS (merged with Policies!) */}
            {tab === "agents" && (
              <div className="space-y-8">
                <section className="relative overflow-hidden rounded-[24px] border border-black/[0.06] bg-gradient-to-br from-[#FFFFFF] via-[#F7F7F6] to-[#EBEBE8] shadow-[0_24px_60px_-34px_rgba(29,36,37,0.16)] dark:border-white/[0.08] dark:from-[#1D2324] dark:via-[#192021] dark:to-[#151A1B]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-2 right-4 w-[48%] overflow-hidden opacity-30 sm:w-[34%] sm:opacity-100"
                  >
                    <Image
                      src="/automa-premium-ring.jpg"
                      alt=""
                      fill
                      unoptimized
                      sizes="(max-width: 1160px) 40vw, 340px"
                      className="object-contain object-right mix-blend-multiply dark:opacity-75 dark:mix-blend-screen dark:invert-[0.92]"
                    />
                  </div>
                  <div className="relative z-10 flex flex-wrap items-end justify-between gap-6 p-7 sm:p-10">
                    <div>
                      <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7475] dark:text-[#9CA6A8]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#68A8A0]" />
                        Autonomous Credentials
                      </div>
                      <h1 className="mt-3 font-serif text-[clamp(2.2rem,3.8vw,3.1rem)] font-normal leading-[1.06] tracking-[-0.025em]">
                        Agents
                      </h1>
                      <p className="mt-2 text-[14.5px] text-[#5C6566] dark:text-[#9CA6A8]">
                        Scoped identities and spending policies.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-5 border-b border-black/[0.08] dark:border-white/[0.08]">
                        {(["list", "policies"] as const).map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => setAgentSub(sub)}
                            className={`relative pb-2 text-[13px] font-medium capitalize transition-colors ${
                              agentSub === sub
                                ? "text-[#1D2425] dark:text-white"
                                : "text-[#6B7475] hover:text-[#1D2425] dark:hover:text-white"
                            }`}
                          >
                            {sub === "list" ? "Directory" : "Policies"}
                            {agentSub === sub && (
                              <motion.span
                                layoutId="agents-sub-indicator"
                                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                                className="absolute inset-x-0 -bottom-px h-[1.5px] rounded-full bg-[#1D2425] dark:bg-[#F0F0EF]"
                              />
                            )}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setRegisterOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1D2425] px-4 py-2 text-[13px] font-medium text-[#F5F5F3] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                      >
                        <Plus className="h-3.5 w-3.5" /> New agent
                      </button>
                    </div>
                  </div>
                </section>

                {agentSub === "list" ? (
                  <div className="border-t border-black/[0.08] dark:border-white/[0.08]">
                    {snapshot.agents.length === 0 ? (
                      <p className="py-16 text-center text-[14px] text-[#6B7475]">
                        No agents registered yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                        {snapshot.agents.map((a, idx) => {
                          const policy = snapshot.policies.find(
                            (p) => p.agentId === a.id,
                          );
                          const usedPct = policy
                            ? pctUsed(
                                (
                                  BigInt(a.spentInPeriodYocto) +
                                  BigInt(a.reservedYocto)
                                ).toString(),
                                policy.budgetLimitYocto,
                              )
                            : 0;
                          return (
                            <div
                              key={a.id}
                              className="grid gap-6 py-8 md:grid-cols-[1.4fr_1fr_auto] md:items-center"
                            >
                              <div>
                                <div className="flex items-center gap-3">
                                  <span className="text-[11.5px] tabular-nums text-[#788081]">
                                    {String(idx + 1).padStart(2, "0")}
                                  </span>
                                  <h3 className="font-serif text-[25px] font-normal">
                                    {a.name}
                                  </h3>
                                  <AgentStatusBadge status={a.status} />
                                </div>
                                <p className="mt-1 font-mono text-[12px] text-[#6B7475]">
                                  {a.slug} · {a.apiKeyPrefix}…
                                </p>
                              </div>

                              <div className="space-y-2 text-[12.5px]">
                                <div className="flex justify-between">
                                  <span className="text-[#6B7475]">
                                    {policy?.budgetPeriod ?? "daily"} budget
                                  </span>
                                  <span className="font-mono tabular-nums">
                                    {a.spentInPeriodNear} / {a.budgetLimitNear} NEAR
                                  </span>
                                </div>
                                <div className="h-[3px] w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                                  <div
                                    className={`h-full rounded-full ${usedPct >= 80 ? "bg-[#C27DAE]" : "bg-[#68A8A0]"}`}
                                    style={{ width: `${usedPct}%` }}
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPolicyAgentId(a.id);
                                    setAgentSub("policies");
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] px-3 py-1.5 text-[12px] font-medium hover:bg-black/[0.03] dark:border-white/[0.14]"
                                >
                                  <SlidersHorizontal className="h-3 w-3" /> Policy
                                </button>
                                {a.status === "active" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleAgentAction(a.id, a.slug, "pause")}
                                    className="inline-flex items-center gap-1 rounded-full border border-black/[0.12] px-3 py-1.5 text-[12px] font-medium dark:border-white/[0.14]"
                                  >
                                    <Pause className="h-3 w-3" /> Pause
                                  </button>
                                )}
                                {a.status === "paused" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleAgentAction(a.id, a.slug, "resume")}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#1D2425] px-3 py-1.5 text-[12px] font-medium text-white dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                                  >
                                    <Play className="h-3 w-3" /> Resume
                                  </button>
                                )}
                                {a.status !== "revoked" && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        handleAgentAction(a.id, a.slug, "rotate_key")
                                      }
                                      className="rounded-full border border-black/[0.12] p-1.5 hover:bg-black/[0.03] dark:border-white/[0.14]"
                                      title="Rotate API key"
                                      aria-label={`Rotate API key for ${a.name}`}
                                    >
                                      <KeyRound className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleAgentAction(a.id, a.slug, "revoke")}
                                      className="rounded-full border border-[#9B4E56]/30 p-1.5 text-[#873B43] hover:bg-[#9B4E56]/10 dark:text-[#EBB0B7]"
                                      title="Revoke agent"
                                      aria-label={`Revoke agent ${a.name}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <PoliciesPanel
                    agents={snapshot.agents}
                    policies={snapshot.policies}
                    busy={busy}
                    initialAgentId={selectedPolicyAgentId}
                    onSavePolicy={handleSavePolicy}
                  />
                )}
              </div>
            )}

            {/* NETWORKS — Multi-Chain Hub (15 networks, 5 families, Oracle, Budget, MPC) */}
            {tab === "networks" && (
              <div className="space-y-8">
                <section className="relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-[#151A1B] text-[#F0F0EF] shadow-[0_28px_70px_-32px_rgba(18,26,27,0.52)]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-[72%] overflow-hidden opacity-45 sm:w-[62%] sm:opacity-100"
                  >
                    <Image
                      src="/automa-premium-nodes.jpg"
                      alt=""
                      fill
                      unoptimized
                      sizes="(max-width: 1160px) 66vw, 720px"
                      className="object-cover object-right [mask-image:linear-gradient(to_right,transparent_0%,black_28%,black_100%)]"
                    />
                  </div>
                  <div className="relative z-10 max-w-[540px] p-7 sm:p-10">
                    <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#9DA8AA]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#68A8A0]" />
                      15 Networks · 5 Families · CAIP-2 / CAIP-19
                    </div>
                    <h1 className="mt-3 font-serif text-[clamp(2.1rem,3.8vw,3rem)] font-normal leading-[1.06] tracking-[-0.025em]">
                      Networks
                    </h1>
                    <p className="mt-2 text-[14.5px] leading-[1.55] text-[#B4BCBE]">
                      Live RPC balance &amp; finality verification across NEAR, EVM, Solana, Bitcoin, and Sui — with fail-closed USD policy checks and NEAR Chain Signatures MPC prep.
                    </p>
                  </div>
                </section>
                <ChainsPanel
                  key={activeChainId}
                  initialChainId={activeChainId}
                  onToast={showToast}
                />
              </div>
            )}

            {/* ACTIVITY */}
            {tab === "activity" && (
              <div className="space-y-8">
                <section className="relative overflow-hidden rounded-[24px] border border-black/[0.06] bg-gradient-to-br from-[#FFFFFF] via-[#F2F6FA] to-[#DCE8F5] shadow-[0_24px_60px_-34px_rgba(29,36,37,0.16)] dark:border-white/[0.08] dark:from-[#1A2125] dark:via-[#171E22] dark:to-[#13191D]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-[56%] overflow-hidden opacity-30 sm:w-[44%] sm:opacity-100"
                  >
                    <Image
                      src="/automa-premium-stack.jpg"
                      alt=""
                      fill
                      unoptimized
                      sizes="(max-width: 1160px) 48vw, 480px"
                      className="object-cover object-center [mask-image:linear-gradient(to_right,transparent_0%,black_32%,black_100%)] dark:opacity-35 dark:brightness-[0.82]"
                    />
                  </div>
                  <div className="relative z-10 flex flex-wrap items-end justify-between gap-6 p-7 sm:p-10">
                    <div>
                      <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7475] dark:text-[#9CA6A8]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#68A8A0]" />
                        Settlement &amp; Trace
                      </div>
                      <h1 className="mt-3 font-serif text-[clamp(2.2rem,3.8vw,3.1rem)] font-normal leading-[1.06] tracking-[-0.025em]">
                        Activity
                      </h1>
                      <p className="mt-2 text-[14.5px] text-[#5C6566] dark:text-[#9CA6A8]">
                        Transactions, approvals, and immutable audit records.
                      </p>
                    </div>
                    <div className="flex items-center gap-6 border-b border-black/[0.08] dark:border-white/[0.08]">
                      {(["payments", "audit"] as const).map((sub) => (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => setActivitySub(sub)}
                          className={`relative pb-2 text-[13px] font-medium capitalize transition-colors ${
                            activitySub === sub
                              ? "text-[#1D2425] dark:text-white"
                              : "text-[#6B7475] hover:text-[#1D2425] dark:hover:text-white"
                          }`}
                        >
                          {sub === "payments"
                            ? `Payments (${snapshot.requests.length})`
                            : `Audit (${snapshot.auditLog.length})`}
                          {activitySub === sub && (
                            <motion.span
                              layoutId="activity-sub-indicator"
                              transition={{ type: "spring", stiffness: 420, damping: 34 }}
                              className="absolute inset-x-0 -bottom-px h-[1.5px] rounded-full bg-[#1D2425] dark:bg-[#F0F0EF]"
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {activitySub === "payments" ? (
                  <>
                    <div className="mb-6 flex flex-wrap gap-2">
                      {(
                        [
                          "all",
                          "awaiting_approval",
                          "pending_confirmation",
                          "confirmed",
                          "rejected",
                          "failed",
                          "cancelled",
                        ] as const
                      ).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setStatusFilter(f)}
                          className={`rounded-full border px-3 py-1 text-[12px] font-medium capitalize ${
                            statusFilter === f
                              ? "border-[#1D2425] bg-[#1D2425] text-white dark:border-[#F0F0EF] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                              : "border-black/[0.1] text-[#6B7475] dark:border-white/[0.12]"
                          }`}
                        >
                          {f.replace("_", " ")}
                        </button>
                      ))}
                    </div>

                    <div className="overflow-x-auto border-t border-black/[0.07] dark:border-white/[0.08]">
                      <table className="w-full text-left text-[13px]">
                        <thead className="border-b border-black/[0.06] text-[11px] font-medium uppercase tracking-[0.1em] text-[#788081] dark:border-white/[0.07]">
                          <tr>
                            <th className="py-3.5 pr-4">Request</th>
                            <th className="py-3.5 pr-4">Agent</th>
                            <th className="py-3.5 pr-4">Amount</th>
                            <th className="py-3.5 pr-4">Recipient</th>
                            <th className="py-3.5 pr-4">Status</th>
                            <th className="py-3.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                          {filteredRequests.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-14 text-center text-[#6B7475]">
                                No matching requests.
                              </td>
                            </tr>
                          ) : (
                            filteredRequests.map((r) => (
                              <tr
                                key={r.requestId}
                                className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.025]"
                              >
                                <td className="py-4 pr-4">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedRequestId(r.requestId)}
                                    className="font-mono text-[12px] font-medium hover:underline"
                                  >
                                    {r.requestId}
                                  </button>
                                  <div className="max-w-[220px] truncate text-[12px] text-[#788081]">
                                    {r.purpose}
                                  </div>
                                </td>
                                <td className="py-4 pr-4 font-mono text-[12px]">
                                  {r.agentSlug}
                                </td>
                                <td className="py-4 pr-4 font-mono font-medium tabular-nums">
                                  {r.amountNear} NEAR
                                </td>
                                <td className="py-4 pr-4 font-mono text-[12px] text-[#5C6566] dark:text-[#9CA6A8]">
                                  {r.recipient}
                                </td>
                                <td className="py-4 pr-4">
                                  <PaymentStatusBadge status={r.status} />
                                </td>
                                <td className="py-4 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    {r.explorerUrl && (
                                      <a
                                        href={r.explorerUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="rounded-full border border-black/[0.1] p-1.5 dark:border-white/[0.12]"
                                        aria-label="Open NearBlocks"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                      </a>
                                    )}
                                    {r.status === "awaiting_approval" && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleDecision(r.requestId, "approve")}
                                        className="rounded-full bg-[#1D2425] px-3 py-1 text-[11.5px] font-medium text-white dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                                      >
                                        Approve
                                      </button>
                                    )}
                                    {(r.status === "pending_confirmation" ||
                                      r.status === "submitted") && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleReconcile(r.requestId)}
                                        className="rounded-full border border-[#68A8A0]/45 px-3 py-1 text-[11.5px] font-medium text-[#1E564F] dark:text-[#9DD1CA]"
                                      >
                                        Reconcile
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setSelectedRequestId(r.requestId)}
                                      className="rounded-full border border-black/[0.1] px-3 py-1 text-[11.5px] font-medium dark:border-white/[0.12]"
                                    >
                                      Trace
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <div className="divide-y divide-black/[0.07] border-t border-black/[0.07] dark:divide-white/[0.08] dark:border-white/[0.08]">
                    {snapshot.auditLog.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-col justify-between gap-1 py-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-medium text-[#4A938A]">
                              {ev.type}
                            </span>
                            <span className="text-[11px] text-[#788081]">· {ev.actor}</span>
                          </div>
                          <p className="mt-1 text-[13.5px]">{ev.summary}</p>
                        </div>
                        <span className="shrink-0 font-mono text-[11.5px] text-[#788081]">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* DEVELOPERS (unified API Tester + Services + Webhooks) */}
            {tab === "developers" && (
              <div className="space-y-8">
                {/* Sculptural obsidian API banner using bespoke titanium routing discs */}
                <section className="relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-[#151A1B] text-[#F0F0EF] shadow-[0_28px_70px_-32px_rgba(18,26,27,0.52)]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-[72%] overflow-hidden opacity-45 sm:w-[62%] sm:opacity-100"
                  >
                    <Image
                      src="/automa-premium-nodes.jpg"
                      alt=""
                      fill
                      unoptimized
                      sizes="(max-width: 1160px) 66vw, 720px"
                      className="object-cover object-right [mask-image:linear-gradient(to_right,transparent_0%,black_28%,black_100%)]"
                    />
                  </div>
                  <div className="relative z-10 flex flex-col justify-between gap-6 p-7 sm:p-10">
                    <div className="max-w-[490px]">
                      <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#9DA8AA]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#68A8A0]" />
                        Developer Rails · Multi-Chain REST + HMAC
                      </div>
                      <h1 className="mt-3 font-serif text-[clamp(2rem,3.6vw,2.9rem)] font-normal leading-[1.06] tracking-[-0.025em]">
                        Developers
                      </h1>
                      <p className="mt-2 text-[14px] leading-[1.55] text-[#B4BCBE]">
                        Programmable agent payment endpoints, verified service directory, and signed webhook delivery across 5 chain families.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: "api", label: "Payment API" },
                          { id: "services", label: "Services" },
                          { id: "webhooks", label: "Webhooks" },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setDevSub(sub.id)}
                          className={`relative rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                            devSub === sub.id
                              ? "text-[#171C1D]"
                              : "border border-white/[0.14] text-[#C2CACB] hover:border-white/[0.3] hover:text-white"
                          }`}
                        >
                          {devSub === sub.id && (
                            <motion.span
                              layoutId="dev-sub-pill"
                              transition={{ type: "spring", stiffness: 420, damping: 34 }}
                              className="absolute inset-0 rounded-full bg-[#F0F0EF]"
                            />
                          )}
                          <span className="relative z-10">{sub.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {devSub === "api" && (
                  <div className="space-y-8">
                    <SimulatorPanel
                      agents={snapshot.agents}
                      onCompleted={loadState}
                      onToast={showToast}
                    />
                    <div className="rounded-[22px] border border-white/[0.08] bg-gradient-to-b from-[#232A2B] to-[#191F20] p-6 text-[#F0F0EF]">
                      <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#9DD1CA]">
                          cURL Reference
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(curlSnippet);
                              setCopiedCurl(true);
                              window.setTimeout(() => setCopiedCurl(false), 1600);
                            } catch {
                              showToast("Could not access clipboard.", "error");
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1 text-[11.5px] text-[#DCE2E2] hover:bg-white/[0.14]"
                        >
                          {copiedCurl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedCurl ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <pre className="mt-4 overflow-x-auto font-mono text-[11.5px] leading-[1.65] text-[#DCE2E2]">
                        {curlSnippet}
                      </pre>
                    </div>
                    <div className="rounded-[22px] border border-[#68A8A0]/25 bg-gradient-to-br from-[#F5FAF9] via-[#F2F4FB] to-[#FAF3F7] p-6 text-[#1D2425] dark:border-[#68A8A0]/25 dark:from-[#182221] dark:via-[#191F28] dark:to-[#221A22] dark:text-[#F0F0EF]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#1E564F] dark:text-[#9DD1CA]">
                            Automa CLI · Bring Your Own API Key
                          </span>
                          <h3 className="mt-1 font-serif text-[22px] font-normal tracking-[-0.015em]">
                            Terminal agent for Automa
                          </h3>
                        </div>
                        <span className="rounded-full border border-black/[0.08] bg-white/80 px-3 py-1 font-mono text-[11px] dark:border-white/[0.12] dark:bg-white/[0.06]">
                          ~/.automa/config.json · 0600
                        </span>
                      </div>
                      <p className="mt-2 max-w-[620px] text-[13px] leading-[1.55] text-[#4E5657] dark:text-[#B4BCBE]">
                        Run a Claude Code–style terminal session with Anthropic, OpenAI, Gemini, or OpenRouter. Inspect live balances, check USD caps, and approve policy-gated payments interactively.
                      </p>
                      <pre className="mt-4 overflow-x-auto rounded-[14px] border border-black/[0.08] bg-[#161B1C] p-4 font-mono text-[11.5px] leading-[1.7] text-[#E6ECEC] dark:border-white/[0.1]">
{`# 1. Configure your LLM API key + optional agent key
npm run cli -- config

# 2. Launch interactive session
npm run cli

# Or run one-shot live commands
npm run cli -- status
npm run cli -- prices
npm run cli -- balance eip155:8453 0x000000000000000000000000000000000000dEaD USDC`}
                      </pre>
                    </div>
                  </div>
                )}

                {devSub === "services" && (
                  <div className="space-y-6 rounded-[22px] border border-black/[0.07] bg-white p-6 shadow-[0_18px_46px_-28px_rgba(18,26,27,0.16)] dark:border-white/[0.08] dark:bg-[#1B2224] sm:p-7">
                    <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                      {snapshot.services.length === 0 ? (
                        <p className="py-8 text-[14px] text-[#6B7475]">
                          No verified services registered yet.
                        </p>
                      ) : (
                        snapshot.services.map((s) => (
                          <div
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-4"
                          >
                            <div>
                              <div className="flex items-center gap-2.5">
                                <span className="font-serif text-[21px] font-normal">
                                  {s.name}
                                </span>
                                <ServiceStatusBadge status={s.status} />
                              </div>
                              <p className="mt-0.5 font-mono text-[12px] text-[#6B7475]">
                                {s.recipientId} · {s.category} · {s.unitPriceNear} NEAR
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleToggleService(
                                  s.id,
                                  s.status === "verified" ? "disabled" : "verified",
                                )
                              }
                              className="rounded-full border border-black/[0.12] px-3.5 py-1.5 text-[12px] font-medium dark:border-white/[0.14]"
                            >
                              {s.status === "verified" ? "Disable" : "Enable"}
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    <form
                      onSubmit={handleAddService}
                      className="grid gap-3 border-t border-black/[0.07] pt-6 dark:border-white/[0.08] sm:grid-cols-4"
                    >
                      <input
                        required
                        value={svcName}
                        onChange={(e) => setSvcName(e.target.value)}
                        placeholder="Service name"
                        className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-[13px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
                      />
                      <input
                        required
                        value={svcRecipient}
                        onChange={(e) => setSvcRecipient(e.target.value)}
                        placeholder="NEAR account ID"
                        className="rounded-full border border-black/[0.12] bg-white px-4 py-2 font-mono text-[12px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
                      />
                      <input
                        value={svcCategory}
                        onChange={(e) => setSvcCategory(e.target.value)}
                        placeholder="Category"
                        className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-[13px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
                      />
                      <div className="flex gap-2">
                        <input
                          required
                          value={svcPrice}
                          onChange={(e) => setSvcPrice(e.target.value)}
                          placeholder="NEAR"
                          className="w-24 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 font-mono text-[12px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex-1 rounded-full bg-[#1D2425] px-4 py-2 text-[12.5px] font-medium text-white dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {devSub === "webhooks" && (
                  <WebhooksPanel
                    webhooks={snapshot.webhooks}
                    onUpdated={setSnapshot}
                    onToast={showToast}
                  />
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <PolicyTraceDrawer
        request={selectedRequest}
        busy={busy}
        onClose={() => setSelectedRequestId(null)}
        onDecision={handleDecision}
        onReconcile={handleReconcile}
        onCancel={handleCancel}
      />

      <RegisterAgentModal
        open={registerOpen}
        wallets={snapshot.wallets}
        busy={busy}
        onClose={() => setRegisterOpen(false)}
        onCreate={handleRegisterAgent}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={[
          { id: "go-overview", label: "Overview", hint: "Tab", icon: "overview", onSelect: () => setTab("overview") },
          { id: "go-chat", label: "AI Chat", hint: "Tab", icon: "chat", onSelect: () => setTab("chat") },
          { id: "go-wallets", label: "Wallet", hint: "Tab", icon: "wallets", onSelect: () => setTab("wallets") },
          { id: "go-agents", label: "Agents & Policies", hint: "Tab", icon: "agents", onSelect: () => setTab("agents") },
          { id: "go-networks", label: "Networks (15 Chains)", hint: "Tab", icon: "networks", onSelect: () => setTab("networks") },
          { id: "go-activity", label: "Activity & Approvals", hint: "Tab", icon: "activity", onSelect: () => setTab("activity") },
          { id: "go-developers", label: "Developers & API", hint: "Tab", icon: "developers", onSelect: () => setTab("developers") },
          { id: "act-connect", label: "Connect wallet", hint: "Action", icon: "connect", onSelect: () => setConnectWalletOpen(true) },
          { id: "act-register", label: "Register new agent", hint: "Action", icon: "register", onSelect: () => { setTab("agents"); setRegisterOpen(true); } },
          {
            id: "act-copy-api",
            label: "Copy API base URL",
            hint: "Action",
            icon: "copy",
            onSelect: async () => {
              try {
                await navigator.clipboard.writeText(`${window.location.origin}/api/v1`);
                showToast("Copied API base URL.");
              } catch {
                showToast("Could not access clipboard.", "error");
              }
            },
          },
          { id: "act-docs", label: "Open Documentation", hint: "Link", icon: "docs", onSelect: () => { router.push("/docs"); } },
        ] satisfies PaletteCommand[]}
      />

      <ConnectWalletModal
        open={connectWalletOpen}
        mainnetEnabled={snapshot.config.mainnetEnabled}
        purpose="connect"
        activeChainId={activeChainId}
        onChainChange={handleChainChange}
        onClose={() => setConnectWalletOpen(false)}
        onUpdated={setSnapshot}
        onLinked={() => setLinkedRefreshKey((k) => k + 1)}
        onToast={showToast}
      />

      <AnimatePresence>
        {rotatedKeyModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRotatedKeyModal(null)}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[4px]"
            />
            <motion.div
              ref={rotatedKeyModalRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label="Rotated API key"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-[26px] border border-white/[0.1] bg-[#192021] p-7 text-[#F0F0EF] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.55)]"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-[25px] font-normal tracking-[-0.02em]">
                  Key Rotated
                </h3>
                <button
                  type="button"
                  onClick={() => setRotatedKeyModal(null)}
                  aria-label="Close rotated key modal"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-[#B4BCBE] transition-colors hover:bg-white/[0.14] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-[13px] leading-[1.5] text-[#B4BCBE]">
                The previous credential for{" "}
                <code className="font-mono text-white">{rotatedKeyModal.agentSlug}</code>{" "}
                is revoked. Save this key now.
              </p>
              <code className="mt-4 block break-all rounded-[12px] border border-white/[0.1] bg-black/30 px-3.5 py-3 font-mono text-[12px]">
                {rotatedKeyModal.key}
              </code>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(rotatedKeyModal.key);
                    showToast("Copied rotated key.");
                  } catch {
                    showToast("Clipboard unavailable — copy manually.", "error");
                  }
                  setRotatedKeyModal(null);
                }}
                className="mt-5 w-full rounded-full bg-[#F5F5F4] py-2.5 text-[13px] font-medium text-[#0E1012] transition-all hover:bg-white active:scale-[0.98]"
              >
                Copy &amp; Close
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className={`fixed bottom-6 right-6 z-[60] flex items-center gap-2 rounded-full border px-4 py-2.5 text-[12.5px] font-medium shadow-[0_18px_40px_-14px_rgba(0,0,0,0.35)] backdrop-blur-md ${
              toast.tone === "error"
                ? "border-[#D67E88]/35 bg-[#2A191B]/95 text-[#F4C4C9]"
                : "border-white/[0.12] bg-[#192021]/95 text-[#F0F0EF]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                toast.tone === "error" ? "bg-[#E07A85]" : "bg-[#68A8A0]"
              }`}
            />
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
