"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUp,
  Bot,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import AutomaLogo from "@/components/ui/AutomaLogo";
import { useDialogA11y } from "./useDialogA11y";
import {
  DEFAULT_BYOK_MODELS,
  type ByokConfig,
  type ByokProvider,
} from "@/lib/automa/chat-config";
import type {
  ChatHistoryTurn,
  ChatResponsePayload,
  ProposedPaymentAction,
} from "@/lib/automa/chat-agent";
import type { DashboardSnapshot, WalletView } from "@/lib/automa/types";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  provider?: string;
  engineMode?: "byok" | "server" | "local";
  model?: string;
  proposedPayment?: ProposedPaymentAction;
  proposalResolved?: "executed" | "cancelled";
  executedRequest?: ChatResponsePayload["executedRequest"];
}

interface ChatPanelProps {
  wallets: WalletView[];
  onUpdated: (snapshot: DashboardSnapshot) => void;
  onConnectWallet: () => void;
  onToast: (message: string, tone?: "ok" | "error") => void;
}

const BYOK_STORAGE_KEY = "automa-byok-config";

const PROVIDER_META: Record<
  ByokProvider,
  { label: string; placeholder: string; hint: string }
> = {
  openai: {
    label: "OpenAI",
    placeholder: "sk-proj-...",
    hint: "Uses your OpenAI API key directly.",
  },
  anthropic: {
    label: "Anthropic",
    placeholder: "sk-ant-...",
    hint: "Uses Claude via your Anthropic API key.",
  },
  gemini: {
    label: "Google Gemini",
    placeholder: "AIza...",
    hint: "Uses Google AI Studio Gemini API key.",
  },
  openai_compatible: {
    label: "OpenRouter / Custom",
    placeholder: "sk-or-v1-...",
    hint: "Any HTTPS OpenAI-compatible endpoint.",
  },
};

const SUGGESTION_CARDS = [
  {
    title: "Check balance",
    prompt: "What is my balance?",
    icon: Wallet,
    tint: "bg-[#68A8A0]/14 text-[#1E564F] ring-[#68A8A0]/25 dark:text-[#9DD1CA]",
  },
  {
    title: "Sync wallets",
    prompt: "Sync my wallets",
    icon: RefreshCw,
    tint: "bg-[#8FA4DC]/16 text-[#344A7E] ring-[#8FA4DC]/28 dark:text-[#B8C7F0]",
  },
  {
    title: "Pending approvals",
    prompt: "Show pending approvals",
    icon: ShieldCheck,
    tint: "bg-[#E5B7D5]/22 text-[#7A3F67] ring-[#C27DAE]/28 dark:text-[#ECCBE0]",
  },
  {
    title: "Active agents",
    prompt: "List my agents",
    icon: Bot,
    tint: "bg-[#4DA2FF]/12 text-[#23548E] ring-[#4DA2FF]/22 dark:text-[#9DC8FA]",
  },
] as const;

function loadStoredByok(): ByokConfig | null {
  if (typeof window === "undefined") return null;
  try {
    // Scrub legacy plaintext localStorage entry so keys stay scoped to this tab session
    window.localStorage.removeItem(BYOK_STORAGE_KEY);
    const raw = window.sessionStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ByokConfig>;
    if (
      parsed.provider &&
      parsed.provider in PROVIDER_META &&
      typeof parsed.apiKey === "string" &&
      parsed.apiKey.trim()
    ) {
      return {
        provider: parsed.provider,
        apiKey: parsed.apiKey.trim(),
        model: parsed.model?.trim() || DEFAULT_BYOK_MODELS[parsed.provider],
        baseUrl: parsed.baseUrl?.trim() || undefined,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function ChatPanel({
  wallets,
  onUpdated,
  onConnectWallet,
  onToast,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [walletId, setWalletId] = useState(
    wallets.find((w) => w.custodyType === "custodial")?.id ?? wallets[0]?.id ?? "",
  );
  const [busy, setBusy] = useState(false);

  // BYOK state (stored strictly in the user's browser localStorage)
  const [byok, setByok] = useState<ByokConfig | null>(null);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [draftProvider, setDraftProvider] = useState<ByokProvider>("openai");
  const [draftApiKey, setDraftApiKey] = useState("");
  const [draftModel, setDraftModel] = useState(DEFAULT_BYOK_MODELS.openai);
  const [draftBaseUrl, setDraftBaseUrl] = useState("https://openrouter.ai/api/v1");
  const [showKeyText, setShowKeyText] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const keyModalRef = useDialogA11y<HTMLDivElement>(keyModalOpen, () =>
    setKeyModalOpen(false),
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(
        () => setCopiedMsgId((cur) => (cur === id ? null : cur)),
        1500,
      );
    } catch {
      onToast("Could not access clipboard.", "error");
    }
  };

  const msgCounterRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = loadStoredByok();
      if (saved) {
        setByok(saved);
        setDraftProvider(saved.provider);
        setDraftApiKey(saved.apiKey);
        setDraftModel(saved.model || DEFAULT_BYOK_MODELS[saved.provider]);
        if (saved.baseUrl) setDraftBaseUrl(saved.baseUrl);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const nextId = (prefix: string) => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy]);

  const openKeyModal = () => {
    if (byok) {
      setDraftProvider(byok.provider);
      setDraftApiKey(byok.apiKey);
      setDraftModel(byok.model || DEFAULT_BYOK_MODELS[byok.provider]);
      setDraftBaseUrl(byok.baseUrl || "https://openrouter.ai/api/v1");
    }
    setShowKeyText(false);
    setKeyModalOpen(true);
  };

  const handleSaveByok = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedKey = draftApiKey.trim();
    if (!cleanedKey) {
      onToast("Enter an API key first.", "error");
      return;
    }
    const candidate: ByokConfig = {
      provider: draftProvider,
      apiKey: cleanedKey,
      model: draftModel.trim() || DEFAULT_BYOK_MODELS[draftProvider],
      baseUrl:
        draftProvider === "openai_compatible"
          ? draftBaseUrl.trim()
          : undefined,
    };

    setTestingKey(true);
    try {
      const res = await fetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_key", byok: candidate }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        provider?: ByokProvider;
        model?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "API key verification failed.");
      }

      window.sessionStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(candidate));
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
      setByok(candidate);
      setKeyModalOpen(false);
      onToast(`Connected ${PROVIDER_META[candidate.provider].label} (${candidate.model}).`);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Could not verify API key.",
        "error",
      );
    } finally {
      setTestingKey(false);
    }
  };

  const handleClearByok = () => {
    try {
      window.sessionStorage.removeItem(BYOK_STORAGE_KEY);
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    } catch {
      // ignore
    }
    setByok(null);
    setDraftApiKey("");
    setKeyModalOpen(false);
    onToast("API key removed from this browser.");
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || busy) return;
    setInput("");

    const history: ChatHistoryTurn[] = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.text,
    }));

    const userMsg: ChatMessage = {
      id: nextId("u"),
      role: "user",
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const res = await fetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history,
          walletId: walletId || wallets[0]?.id || undefined,
          byok: byok ?? undefined,
        }),
      });
      const json = (await res.json()) as ChatResponsePayload & { error?: string };
      if (!res.ok) throw new Error(json.error || "Chat request failed.");
      if (json.snapshot) onUpdated(json.snapshot);

      setMessages((prev) => [
        ...prev,
        {
          id: nextId("a"),
          role: "assistant",
          text: json.reply,
          provider: json.provider,
          engineMode: json.engineMode,
          model: json.model,
          proposedPayment: json.proposedPayment,
          executedRequest: json.executedRequest,
        },
      ]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Chat failed.";
      onToast(message, "error");
      setMessages((prev) => [
        ...prev,
        {
          id: nextId("ae"),
          role: "assistant",
          text: `Could not complete that request: ${message}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPayment = async (
    msgId: string,
    proposal: ProposedPaymentAction,
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          executePayment: {
            walletId: proposal.walletId,
            recipient: proposal.recipient,
            amountNear: proposal.amountNear,
            purpose: proposal.purpose,
            idempotencyKey: `chat-${msgId}`,
          },
        }),
      });
      const json = (await res.json()) as ChatResponsePayload & { error?: string };
      if (!res.ok) throw new Error(json.error || "Execution failed.");
      if (json.snapshot) onUpdated(json.snapshot);

      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === msgId ? { ...m, proposalResolved: "executed" as const } : m,
        ),
        {
          id: nextId("ax"),
          role: "assistant",
          text: json.reply,
          executedRequest: json.executedRequest,
        },
      ]);
      onToast(
        json.executedRequest?.status === "confirmed"
          ? `Sent ${proposal.amountNear} NEAR on-chain.`
          : `Transfer status: ${json.executedRequest?.status ?? "updated"}.`,
        json.executedRequest?.status === "failed" ? "error" : "ok",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Execution failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelProposal = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, proposalResolved: "cancelled" as const } : m,
      ),
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-190px)] min-h-[540px] max-w-[820px] flex-col overflow-hidden rounded-[26px] border border-black/[0.07] bg-white/85 shadow-[0_24px_70px_-34px_rgba(18,26,27,0.18)] backdrop-blur-md dark:border-white/[0.08] dark:bg-[#171D1F]/90 md:h-[calc(100vh-154px)]">
      {/* Refined top header bar */}
      <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-3.5 dark:border-white/[0.07] sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F3] ring-1 ring-black/[0.06] dark:bg-[#21282A] dark:ring-white/[0.1]">
            <AutomaLogo size={18} variant="auto" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[13.5px] font-medium tracking-[-0.01em] text-[#111516] dark:text-[#F0F0EF]">
              <span>Automa Assistant</span>
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  byok ? "bg-[#68A8A0]" : "bg-[#8FA4DC]"
                }`}
              />
            </div>
            <p className="truncate text-[11px] text-[#788081]">
              {byok
                ? `${PROVIDER_META[byok.provider].label} · ${byok.model}`
                : "Built-in treasury parser · Bring your own LLM key anytime"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={openKeyModal}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.09] bg-[#FAFAF9] px-3 py-1.5 text-[11.5px] font-medium text-[#2E3637] transition-colors hover:border-black/[0.2] hover:bg-white dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#DCE2E2] dark:hover:bg-white/[0.09]"
          >
            <KeyRound className="h-3 w-3 opacity-75" />
            <span className="hidden sm:inline">
              {byok ? "API Key" : "Connect AI key"}
            </span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Start a new chat"
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-[#6B7475] transition-colors hover:bg-black/[0.04] hover:text-[#111516] dark:text-[#9CA6A8] dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">New</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable conversation stage */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-5 py-6 [scrollbar-width:thin] sm:px-7"
      >
        {messages.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-full flex-col items-center justify-center py-4 text-center"
          >
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
              className="relative mb-5 h-[132px] w-[132px] select-none sm:h-[148px] sm:w-[148px]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(104,168,160,0.18)_0%,rgba(143,164,220,0.14)_42%,rgba(229,183,213,0.10)_68%,transparent_80%)] blur-xl"
              />
              <Image
                src="/automa-premium-ring.jpg"
                alt="Automa metallic coin ring"
                fill
                priority
                unoptimized
                className="relative object-contain mix-blend-multiply dark:opacity-85 dark:mix-blend-screen dark:invert-[0.92]"
              />
            </motion.div>

            <h1 className="font-serif text-[clamp(1.9rem,3.6vw,2.55rem)] font-normal leading-[1.08] tracking-[-0.025em]">
              What would you like to move?
            </h1>
            <p className="mt-2.5 max-w-[420px] text-[13.5px] leading-[1.55] text-[#6B7475] dark:text-[#9CA6A8]">
              Check balances, review policies, or prepare transfers — every on-chain spend pauses for your confirmation.
            </p>

            {/* Clean 2x2 interactive prompt grid */}
            <div className="mt-7 grid w-full max-w-[540px] grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
              {SUGGESTION_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => void sendMessage(card.prompt)}
                    className="group flex items-start gap-3 rounded-[16px] border border-black/[0.07] bg-[#FAFAF9] p-3.5 transition-all hover:-translate-y-0.5 hover:border-black/[0.16] hover:bg-white hover:shadow-[0_10px_24px_-16px_rgba(18,26,27,0.2)] dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-white/[0.18] dark:hover:bg-white/[0.06]"
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 transition-transform group-hover:scale-105 ${card.tint}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#1D2425] dark:text-[#F0F0EF]">
                        {card.title}
                      </div>
                      <div className="mt-0.5 truncate text-[11.5px] text-[#788081]">
                        {card.prompt}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        ) : (
          <div className="space-y-6 py-2">
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className={`group flex ${m.role === "user" ? "justify-end" : "items-start gap-3"}`}
              >
                {m.role === "assistant" && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5F5F3] ring-1 ring-black/[0.06] dark:bg-[#21282A] dark:ring-white/[0.1]">
                    <AutomaLogo size={16} variant="auto" />
                  </span>
                )}

                <div
                  className={
                    m.role === "user"
                      ? "max-w-[82%] rounded-[20px] rounded-br-[6px] bg-[#14191A] px-4.5 py-2.5 text-[14px] leading-[1.55] text-[#F5F5F3] shadow-sm dark:bg-[#F0F0EF] dark:text-[#111516] sm:max-w-[74%]"
                      : "min-w-0 max-w-[90%] space-y-3 pt-0.5 sm:max-w-[84%]"
                  }
                >
                  <div className="flex items-start gap-2">
                    <p className="whitespace-pre-line break-words text-[14px] leading-[1.65] text-inherit">
                      {m.text}
                    </p>
                    {m.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(m.id, m.text)}
                        aria-label="Copy response"
                        className="mt-0.5 shrink-0 rounded-md p-1 text-[#8C9495] opacity-0 transition-opacity hover:bg-black/[0.04] hover:text-[#111516] group-hover:opacity-100 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        {copiedMsgId === m.id ? (
                          <Check className="h-3.5 w-3.5 text-[#4A938A]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {m.role === "assistant" && m.engineMode === "byok" && m.model && (
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#788081]">
                      via {m.provider} · {m.model}
                    </p>
                  )}

                  {/* Interactive Transfer Confirmation Card */}
                  {m.proposedPayment && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden rounded-[18px] border border-black/[0.08] bg-white text-[#1D2425] shadow-[0_18px_42px_-22px_rgba(18,26,27,0.22)] dark:border-white/[0.12] dark:bg-[#1D2425] dark:text-[#F0F0EF]"
                    >
                      <div className="border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.11em] text-[#6B7475] dark:text-[#9CA6A8]">
                          <span>Confirm transfer · NEAR {m.proposedPayment.network}</span>
                          {m.proposalResolved && (
                            <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[10px] dark:bg-white/[0.1]">
                              {m.proposalResolved}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap items-baseline gap-2">
                          <span className="font-serif text-[28px] font-normal tabular-nums leading-none">
                            {m.proposedPayment.amountNear} NEAR
                          </span>
                          <span className="break-all font-mono text-[12px] text-[#6B7475] dark:text-[#9CA6A8]">
                            → {m.proposedPayment.recipient}
                          </span>
                        </div>
                      </div>

                      <dl className="grid grid-cols-1 gap-3 px-5 py-3.5 text-[12px] sm:grid-cols-2">
                        <div>
                          <dt className="text-[#788081]">From wallet</dt>
                          <dd className="mt-0.5 truncate font-mono text-[11.5px]">
                            {m.proposedPayment.walletAccountId}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#788081]">Spendable / Est. Fee</dt>
                          <dd className="mt-0.5 font-mono text-[11.5px] tabular-nums">
                            {m.proposedPayment.spendableNear} / {m.proposedPayment.estimatedFeeNear}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-[#788081]">Purpose</dt>
                          <dd className="mt-0.5">{m.proposedPayment.purpose}</dd>
                        </div>
                      </dl>

                      {m.proposedPayment.warning && (
                        <div className="border-t border-[#9B4E56]/20 bg-[#9B4E56]/8 px-5 py-2.5 text-[12px] text-[#873B43] dark:text-[#F0BCC2]">
                          {m.proposedPayment.warning}
                        </div>
                      )}

                      {!m.proposalResolved && (
                        <div className="flex flex-col gap-2 border-t border-black/[0.06] px-5 py-3.5 dark:border-white/[0.08] sm:flex-row sm:items-center">
                          {m.proposedPayment.canSign ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleConfirmPayment(m.id, m.proposedPayment!)
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1D2425] px-4 py-2.5 text-[12.5px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0D1112] disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Confirm &amp; send on-chain
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={onConnectWallet}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1D2425] px-4 py-2.5 text-[12.5px] font-medium text-[#F5F5F3] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                              Manage wallet key
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCancelProposal(m.id)}
                            className="inline-flex items-center justify-center gap-1 rounded-full border border-black/[0.12] px-4 py-2.5 text-[12.5px] font-medium dark:border-white/[0.14]"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* Real On-Chain Result Card */}
                  {m.executedRequest && (
                    <div className="rounded-[14px] border border-[#68A8A0]/35 bg-[#68A8A0]/10 px-4 py-3 text-[12.5px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#1E564F] dark:text-[#9DD1CA]">
                          {m.executedRequest.status}
                        </span>
                        {m.executedRequest.explorerUrl && (
                          <a
                            href={m.executedRequest.explorerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#1E564F] underline underline-offset-4 dark:text-[#9DD1CA]"
                          >
                            NearBlocks <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      {m.executedRequest.txHash && (
                        <p className="mt-1 break-all font-mono text-[11px] opacity-80">
                          {m.executedRequest.txHash}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}

            {busy && (
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5F5F3] ring-1 ring-black/[0.06] dark:bg-[#21282A] dark:ring-white/[0.1]">
                  <AutomaLogo size={16} variant="auto" />
                </span>
                <div className="flex items-center gap-2 rounded-full bg-[#F7F7F6] px-3.5 py-1.5 text-[12px] text-[#6B7475] dark:bg-white/[0.05] dark:text-[#9CA6A8]">
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#68A8A0] [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8FA4DC] [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C27DAE]" />
                  </span>
                  <span>Thinking…</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Docked floating composer */}
      <div className="border-t border-black/[0.05] bg-[#FAFAF9]/90 px-4 py-3.5 dark:border-white/[0.06] dark:bg-[#141A1B]/85 sm:px-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-[20px] border border-black/[0.09] bg-white p-2 shadow-[0_12px_32px_-20px_rgba(18,26,27,0.2)] transition-all focus-within:border-black/[0.2] focus-within:shadow-[0_14px_36px_-18px_rgba(18,26,27,0.26)] dark:border-white/[0.11] dark:bg-[#1C2325] dark:focus-within:border-white/[0.24]"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              aria-label="Message Automa Assistant"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder='Message Automa or "send 0.01 NEAR to receiver.testnet"'
              className="max-h-28 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[14px] leading-[1.45] outline-none placeholder-[#8C9495] dark:placeholder-[#727E80]"
            />
            <motion.button
              type="submit"
              whileTap={{ scale: 0.92 }}
              disabled={busy || !input.trim()}
              aria-label="Send message"
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#173634] via-[#213347] to-[#3A2740] text-[#F5F5F3] shadow-sm transition-all hover:brightness-115 disabled:opacity-30 dark:from-[#9DD1CA] dark:via-[#B8C7F0] dark:to-[#ECCBE0] dark:text-[#111516]"
            >
              <ArrowUp className="h-4 w-4 stroke-[2.2]" />
            </motion.button>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.05] px-3 pt-2 text-[11px] text-[#788081] dark:border-white/[0.06]">
            <div className="flex items-center gap-2">
              {wallets.length > 0 ? (
                <select
                  aria-label="Active NEAR wallet"
                  value={walletId || wallets[0]?.id}
                  onChange={(e) => setWalletId(e.target.value)}
                  className="max-w-[200px] truncate bg-transparent font-mono text-[11px] text-[#4E5657] outline-none dark:text-[#B4BCBE]"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.availableNear} NEAR)
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={onConnectWallet}
                  className="text-[11px] font-medium text-[#1D2425] underline underline-offset-2 dark:text-[#F0F0EF]"
                >
                  Connect wallet to send
                </button>
              )}
            </div>
            <span className="hidden sm:inline">Enter to send · Shift+Enter newline</span>
          </div>
        </form>
      </div>

      {/* BYOK API Key Modal */}
      <AnimatePresence>
        {keyModalOpen && (
          <>
            <motion.div
              key="byok-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setKeyModalOpen(false)}
              className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[3px]"
            />
            <motion.div
              key="byok-modal"
              ref={keyModalRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label="Bring your own AI API key"
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[460px] rounded-t-[24px] border border-black/[0.08] bg-[#FAFAF9] p-6 text-[#1D2425] shadow-2xl dark:border-white/[0.12] dark:bg-[#1B2123] dark:text-[#F0F0EF] sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[94vw] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[24px] sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-serif text-[26px] font-normal leading-[1.1] tracking-[-0.02em]">
                    Bring your API key
                  </h2>
                  <p className="mt-1.5 text-[12.5px] leading-[1.5] text-[#6B7475] dark:text-[#9CA6A8]">
                    Stored only in this tab&apos;s session storage (cleared when the tab closes) — never saved to Automa&apos;s database.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setKeyModalOpen(false)}
                  aria-label="Close API key settings"
                  className="rounded-full p-1.5 text-[#6B7475] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveByok} className="mt-6 space-y-4">
                <div>
                  <span className="mb-2 block text-[11.5px] font-medium uppercase tracking-[0.08em] text-[#788081]">
                    Provider
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(PROVIDER_META) as ByokProvider[]).map((p) => {
                      const active = draftProvider === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setDraftProvider(p);
                            setDraftModel(DEFAULT_BYOK_MODELS[p]);
                          }}
                          className={`rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                            active
                              ? "border-[#1D2425] bg-[#1D2425] text-[#F5F5F3] dark:border-[#F0F0EF] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                              : "border-black/[0.1] bg-white text-[#4E5657] hover:border-black/[0.25] dark:border-white/[0.12] dark:bg-[#151A1B] dark:text-[#B4BCBE]"
                          }`}
                        >
                          {PROVIDER_META[p].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {draftProvider === "openai_compatible" && (
                  <label className="block text-[12px]">
                    <span className="text-[#5C6566] dark:text-[#9CA6A8]">
                      Base URL (HTTPS)
                    </span>
                    <input
                      required
                      type="url"
                      value={draftBaseUrl}
                      onChange={(e) => setDraftBaseUrl(e.target.value)}
                      placeholder="https://openrouter.ai/api/v1"
                      className="mt-1.5 w-full rounded-full border border-black/[0.11] bg-white px-4 py-2.5 font-mono text-[12px] outline-none focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#151A1B]"
                    />
                  </label>
                )}

                <label className="block text-[12px]">
                  <span className="text-[#5C6566] dark:text-[#9CA6A8]">
                    API Key
                  </span>
                  <div className="relative mt-1.5">
                    <input
                      required
                      type={showKeyText ? "text" : "password"}
                      value={draftApiKey}
                      onChange={(e) => setDraftApiKey(e.target.value)}
                      placeholder={PROVIDER_META[draftProvider].placeholder}
                      className="w-full rounded-full border border-black/[0.11] bg-white py-2.5 pl-4 pr-10 font-mono text-[12px] outline-none focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#151A1B]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeyText((v) => !v)}
                      aria-label={showKeyText ? "Hide key" : "Show key"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#788081] hover:text-[#1D2425] dark:hover:text-white"
                    >
                      {showKeyText ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </label>

                <label className="block text-[12px]">
                  <span className="text-[#5C6566] dark:text-[#9CA6A8]">Model</span>
                  <input
                    required
                    value={draftModel}
                    onChange={(e) => setDraftModel(e.target.value)}
                    placeholder={DEFAULT_BYOK_MODELS[draftProvider]}
                    className="mt-1.5 w-full rounded-full border border-black/[0.11] bg-white px-4 py-2.5 font-mono text-[12px] outline-none focus:border-[#1D2425] dark:border-white/[0.14] dark:bg-[#151A1B]"
                  />
                </label>

                <p className="text-[11.5px] text-[#788081]">
                  {PROVIDER_META[draftProvider].hint} Sent per request solely to relay your chat call.
                </p>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={testingKey}
                    className="flex-1 rounded-full bg-[#1D2425] px-5 py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0D1112] disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                  >
                    {testingKey ? "Verifying key…" : "Verify & save"}
                  </button>
                  {byok && (
                    <button
                      type="button"
                      onClick={handleClearByok}
                      aria-label="Remove saved API key"
                      className="rounded-full border border-[#9B4E56]/30 p-2.5 text-[#873B43] hover:bg-[#9B4E56]/10 dark:text-[#EBB0B7]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
