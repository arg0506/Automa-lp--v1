"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Check, ExternalLink, RefreshCw, Send, X } from "lucide-react";
import type { AgentView, SubmitPaymentResponse } from "@/lib/automa/types";

interface SimulatorPanelProps {
  agents: AgentView[];
  onCompleted: () => Promise<void>;
  onToast: (message: string, tone?: "ok" | "error") => void;
}

function makeKey() {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function SimulatorPanel({
  agents,
  onCompleted,
  onToast,
}: SimulatorPanelProps) {
  const [apiKey, setApiKey] = useState("");
  const [agentId, setAgentId] = useState(agents[0]?.slug ?? "");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("0.01");
  const [purpose, setPurpose] = useState("Automated API payment on NEAR");
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeKey());
  const [busy, setBusy] = useState(false);
  const [lastStatus, setLastStatus] = useState<number | null>(null);
  const [lastResponse, setLastResponse] =
    useState<SubmitPaymentResponse | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/payments/requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-agent-key": apiKey.trim(),
        },
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          agent_id: agentId,
          asset: "NEAR",
          recipient: recipient.trim(),
          amount: amount.trim(),
          purpose: purpose.trim(),
        }),
      });
      const json = (await res.json()) as SubmitPaymentResponse;
      setLastStatus(res.status);
      setLastResponse(json);
      await onCompleted();
      onToast(
        json.deduplicated
          ? `Deduplicated → ${json.status}`
          : `${json.status} (${json.error_code ?? "ON-CHAIN"})`,
        json.status === "rejected" || json.status === "failed" ? "error" : "ok",
      );
    } catch {
      onToast("Request failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "mt-1.5 w-full rounded-full border border-black/[0.1] bg-white px-4.5 py-2.5 text-[13px] outline-none transition-colors focus:border-[#1D2425] dark:border-white/[0.12] dark:bg-[#192022] dark:focus:border-[#68A8A0]";

  return (
    <div className="grid gap-8 xl:grid-cols-12">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[22px] border border-black/[0.07] bg-white p-6 shadow-[0_18px_46px_-28px_rgba(18,26,27,0.16)] dark:border-white/[0.08] dark:bg-[#1B2224] sm:p-7 xl:col-span-6"
      >
        <div className="border-b border-black/[0.06] pb-3.5 dark:border-white/[0.08]">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081]">
            Live Request Sandbox
          </p>
          <h2 className="mt-1 font-serif text-[23px] font-normal tracking-[-0.02em]">
            POST /api/v1/payments/requests
          </h2>
        </div>

        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#9CA6A8]">Agent API Key</span>
          <input
            required
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="atm_test_..."
            className={`${inputCls} font-mono text-[12.5px]`}
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-[12px]">
            <span className="text-[#5C6566] dark:text-[#9CA6A8]">Agent</span>
            <select
              value={agentId || agents[0]?.slug || ""}
              onChange={(e) => setAgentId(e.target.value)}
              className={`${inputCls} font-mono text-[12.5px]`}
            >
              {agents.length === 0 && (
                <option value="">Register an agent first</option>
              )}
              {agents.map((a) => (
                <option key={a.id} value={a.slug}>
                  {a.slug} ({a.status})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[12px]">
            <span className="text-[#5C6566] dark:text-[#9CA6A8]">Amount (NEAR)</span>
            <input
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`${inputCls} font-mono text-[12.5px]`}
            />
          </label>
        </div>

        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#9CA6A8]">
            Recipient NEAR Account
          </span>
          <input
            required
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="receiver.testnet"
            className={`${inputCls} font-mono text-[12.5px]`}
          />
        </label>

        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#9CA6A8]">Purpose</span>
          <input
            required
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            className={inputCls}
          />
        </label>

        <label className="block text-[12px]">
          <div className="flex items-center justify-between">
            <span className="text-[#5C6566] dark:text-[#9CA6A8]">Idempotency Key</span>
            <button
              type="button"
              onClick={() => setIdempotencyKey(makeKey())}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#3D827A] hover:underline dark:text-[#9DD1CA]"
            >
              <RefreshCw className="h-3 w-3" /> Regenerate
            </button>
          </div>
          <input
            required
            value={idempotencyKey}
            onChange={(e) => setIdempotencyKey(e.target.value)}
            className={`${inputCls} font-mono text-[12px]`}
          />
        </label>

        <button
          type="submit"
          disabled={busy || agents.length === 0}
          className="!mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1D2425] px-5 py-3 text-[13px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0D1112] disabled:opacity-45 dark:bg-[#F0F0EF] dark:text-[#151A1B]"
        >
          <Send className="h-3.5 w-3.5" />
          {busy ? "Evaluating & broadcasting…" : "Submit payment request"}
        </button>
      </form>

      <div className="relative flex flex-col overflow-hidden rounded-[22px] border border-white/[0.08] bg-gradient-to-b from-[#232A2B] to-[#191F20] p-6 text-[#F0F0EF] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_26px_60px_-24px_rgba(18,26,27,0.45)] sm:p-7 xl:col-span-6">
        <span
          aria-hidden="true"
          className="animate-flow-pulse pointer-events-none absolute inset-x-0 top-0 h-px w-1/2 bg-gradient-to-r from-transparent via-[#68A8A0]/70 to-transparent"
        />
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#9DA8AA]">
            Policy Trace &amp; Output
          </span>
          {lastStatus !== null && (
            <span className="rounded-full bg-white/[0.09] px-2.5 py-0.5 font-mono text-[11px] text-[#E5B7D5]">
              HTTP {lastStatus}
              {lastResponse?.deduplicated ? " · DEDUP" : ""}
            </span>
          )}
        </div>

        {!lastResponse ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center text-[13.5px] text-[#8E989A]">
            <p className="max-w-[300px] leading-[1.6]">
              Send a real agent request to inspect the 10-step policy trace and NEAR settlement hash.
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-1 flex-col gap-4">
            {lastResponse.explorer_url && (
              <a
                href={lastResponse.explorer_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#9DD1CA] hover:text-white"
              >
                Open transaction on NearBlocks <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {(lastResponse.policy_checks ?? []).map((c) => {
                const Icon =
                  c.status === "pass"
                    ? Check
                    : c.status === "review"
                      ? AlertTriangle
                      : c.status === "fail"
                        ? X
                        : null;
                const cls =
                  c.status === "pass"
                    ? "text-[#9DD1CA]"
                    : c.status === "review"
                      ? "text-[#F4D5E9]"
                      : c.status === "fail"
                        ? "text-[#EBB0B7]"
                        : "text-[#6D7779]";
                return (
                  <div
                    key={`${c.step}-${c.name}`}
                    className={`flex items-center gap-2 border-b border-white/[0.06] py-1.5 text-[11.5px] ${cls}`}
                  >
                    <span className="font-mono text-[10px] opacity-70">
                      {String(c.step).padStart(2, "0")}
                    </span>
                    <span className="truncate">{c.name}</span>
                    {Icon && <Icon className="ml-auto h-3 w-3 shrink-0" />}
                  </div>
                );
              })}
            </div>
            <pre className="max-h-[240px] flex-1 overflow-auto rounded-[12px] border border-white/[0.08] bg-black/25 p-4 font-mono text-[11px] leading-[1.55] text-[#DCE2E2]">
              {JSON.stringify(lastResponse, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
