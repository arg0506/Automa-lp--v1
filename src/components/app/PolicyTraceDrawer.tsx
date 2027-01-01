"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Minus,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type { PaymentRequestRecord } from "@/lib/automa/types";
import { PaymentStatusBadge } from "./StatusBadge";
import { useDialogA11y } from "./useDialogA11y";

interface PolicyTraceDrawerProps {
  request: PaymentRequestRecord | null;
  busy: boolean;
  onClose: () => void;
  onDecision: (id: string, action: "approve" | "reject", note?: string) => void;
  onReconcile: (id: string) => void;
  onCancel: (id: string) => void;
}

export function PolicyTraceDrawer({
  request,
  busy,
  onClose,
  onDecision,
  onReconcile,
  onCancel,
}: PolicyTraceDrawerProps) {
  const [note, setNote] = useState("");
  const drawerRef = useDialogA11y<HTMLElement>(Boolean(request), onClose);

  return (
    <AnimatePresence>
      {request && (
        <>
          <motion.div
            key="trace-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[4px]"
          />
          <motion.aside
            key="trace-panel"
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Payment request trace"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 36, mass: 0.9 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col border-l border-black/[0.07] bg-[#F6F6F4] text-[#1D2425] shadow-[0_0_80px_-20px_rgba(15,20,22,0.28)] dark:border-white/[0.1] dark:bg-[#161B1D] dark:text-[#F0F0EF]"
          >
            <div className="flex items-start justify-between border-b border-black/[0.08] px-6 py-5 dark:border-white/[0.08]">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[12px] text-[#5C6566] dark:text-[#98A2A4]">
                    {request.requestId}
                  </span>
                  <PaymentStatusBadge status={request.status} />
                </div>
                <h2 className="mt-1.5 font-serif text-[26px] font-normal tracking-[-0.02em]">
                  {request.amountNear} {request.asset}
                  <span className="ml-2 text-[14px] font-sans text-[#5C6566] dark:text-[#98A2A4]">
                    → {request.recipient}
                  </span>
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close trace"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.05] text-[#5C6566] transition-colors hover:bg-black/[0.09] hover:text-[#1D2425] dark:bg-white/[0.08] dark:text-[#98A2A4] dark:hover:bg-white/[0.14] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className="rounded-[14px] border border-black/[0.06] bg-white px-4 py-3.5 text-[13px] leading-[1.55] shadow-[0_6px_20px_-14px_rgba(18,26,27,0.14)] dark:border-white/[0.08] dark:bg-[#202729]">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B7475] dark:text-[#8E989A]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Decision outcome</span>
                  {request.errorCode && (
                    <span className="ml-auto rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[10px] tracking-normal text-[#4E5657] dark:bg-white/[0.08] dark:text-[#C2CACB]">
                      {request.errorCode}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[#262E2F] dark:text-[#DCE2E2]">
                  {request.reason}
                </p>
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 rounded-[14px] border border-black/[0.06] bg-white/80 p-4 text-[12.5px] dark:border-white/[0.08] dark:bg-[#1E2426]">
                <div>
                  <dt className="text-[#6B7475] dark:text-[#8E989A]">Agent</dt>
                  <dd className="mt-0.5 font-mono text-[12px]">{request.agentSlug}</dd>
                </div>
                <div>
                  <dt className="text-[#6B7475] dark:text-[#8E989A]">Network</dt>
                  <dd className="mt-0.5 font-mono text-[12px]">NEAR {request.network}</dd>
                </div>
                <div>
                  <dt className="text-[#6B7475] dark:text-[#8E989A]">Fee Buffer</dt>
                  <dd className="mt-0.5 tabular-nums">
                    {request.estimatedFeeNear} NEAR
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B7475] dark:text-[#8E989A]">
                    Idempotency Key
                  </dt>
                  <dd className="mt-0.5 truncate font-mono text-[11.5px]">
                    {request.idempotencyKey}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[#6B7475] dark:text-[#8E989A]">Purpose</dt>
                  <dd className="mt-0.5">{request.purpose}</dd>
                </div>
                {request.txHash && (
                  <div className="col-span-2">
                    <dt className="text-[#6B7475] dark:text-[#8E989A]">
                      On-Chain Transaction Hash
                    </dt>
                    <dd className="mt-0.5 flex items-center gap-2 break-all font-mono text-[11.5px] text-[#27605A] dark:text-[#9DD1CA]">
                      <span>{request.txHash}</span>
                      {request.explorerUrl && (
                        <a
                          href={request.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 underline"
                          aria-label="Open in NearBlocks"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-6">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7475] dark:text-[#8E989A]">
                  10-Step Policy Pipeline Trace
                </h3>
                <ol className="mt-3 space-y-2">
                  {request.policyChecks.map((check) => {
                    const icon =
                      check.status === "pass" ? (
                        <Check className="h-3.5 w-3.5 text-[#27605A] dark:text-[#9DD1CA]" />
                      ) : check.status === "review" ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#8A4E77] dark:text-[#F4D5E9]" />
                      ) : check.status === "fail" ? (
                        <X className="h-3.5 w-3.5 text-[#9A424B] dark:text-[#EBB0B7]" />
                      ) : (
                        <Minus className="h-3.5 w-3.5 text-[#8B9394]" />
                      );
                    const ring =
                      check.status === "pass"
                        ? "border-[#68A8A0]/35 bg-[#68A8A0]/12"
                        : check.status === "review"
                          ? "border-[#B07A9F]/35 bg-[#E5B7D5]/22"
                          : check.status === "fail"
                            ? "border-[#9B4E56]/35 bg-[#9B4E56]/12"
                            : "border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.04]";
                    return (
                      <motion.li
                        key={`${check.step}-${check.name}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(check.step * 0.025, 0.25),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="flex items-start gap-3 rounded-[14px] border border-black/[0.05] bg-white px-3.5 py-3 shadow-[0_4px_14px_-12px_rgba(18,26,27,0.12)] dark:border-white/[0.07] dark:bg-[#202729]"
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${ring}`}
                        >
                          {icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-medium">
                              {String(check.step).padStart(2, "0")}. {check.name}
                            </span>
                            {check.code && (
                              <span className="font-mono text-[10px] text-[#6B7475] dark:text-[#98A2A4]">
                                {check.code}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11.5px] leading-[1.45] text-[#5C6566] dark:text-[#9CA6A8]">
                            {check.detail}
                          </p>
                        </div>
                      </motion.li>
                    );
                  })}
                </ol>
              </div>
            </div>

            {(request.status === "awaiting_approval" ||
              request.status === "pending_confirmation" ||
              request.status === "submitted") && (
              <div className="border-t border-black/[0.08] bg-white px-6 py-4 dark:border-white/[0.08] dark:bg-[#1E2426]">
                {request.status === "awaiting_approval" && (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Optional owner decision note…"
                      className="w-full rounded-[12px] bg-[#F2F2F3] px-4 py-2.5 text-[12.5px] outline-none transition-all focus:bg-[#EAEAEB] focus:ring-2 focus:ring-black/[0.08] dark:bg-white/[0.08] dark:focus:bg-white/[0.11]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          onDecision(request.requestId, "approve", note);
                          setNote("");
                        }}
                        className="flex-1 rounded-full bg-[#0B0C0E] px-4 py-2.5 text-[12.5px] font-medium text-white transition-all hover:bg-[#1E2024] active:scale-[0.98] disabled:opacity-50 dark:bg-[#F5F5F4] dark:text-[#0E1012]"
                      >
                        Approve &amp; Broadcast
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          onDecision(request.requestId, "reject", note);
                          setNote("");
                        }}
                        className="rounded-full border border-[#9B4E56]/35 px-4 py-2.5 text-[12.5px] font-medium text-[#873B43] transition-colors hover:bg-[#9B4E56]/10 active:scale-[0.98] dark:text-[#EBB0B7]"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onCancel(request.requestId)}
                        className="rounded-full border border-black/[0.12] px-3.5 py-2.5 text-[12.5px] font-medium transition-colors hover:bg-black/[0.03] active:scale-[0.98] dark:border-white/15"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {(request.status === "pending_confirmation" ||
                  request.status === "submitted") && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onReconcile(request.requestId)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B0C0E] px-4 py-2.5 text-[12.5px] font-medium text-white transition-all hover:bg-[#1E2024] active:scale-[0.98] disabled:opacity-50 dark:bg-[#F5F5F4] dark:text-[#0E1012]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reconcile via NEAR RPC
                  </button>
                )}
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
