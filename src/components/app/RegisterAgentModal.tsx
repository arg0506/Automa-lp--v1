"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, KeyRound, X } from "lucide-react";
import type { BudgetPeriod, WalletView } from "@/lib/automa/types";
import { useDialogA11y } from "./useDialogA11y";

interface RegisterAgentModalProps {
  open: boolean;
  wallets: WalletView[];
  busy: boolean;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    role: string;
    walletId: string;
    maxPerPayment: string;
    budgetPeriod: BudgetPeriod;
    budgetLimit: string;
    approvedRecipients: string[];
    requireHumanApprovalForNewRecipients: boolean;
    humanApprovalThreshold?: string | null;
  }) => Promise<string | null>;
}

export function RegisterAgentModal({
  open,
  wallets,
  busy,
  onClose,
  onCreate,
}: RegisterAgentModalProps) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const [maxPerPayment, setMaxPerPayment] = useState("0.05");
  const [budgetPeriod, setBudgetPeriod] = useState<BudgetPeriod>("daily");
  const [budgetLimit, setBudgetLimit] = useState("0.25");
  const [recipientsRaw, setRecipientsRaw] = useState("");
  const [threshold, setThreshold] = useState("");
  const [requireApproval, setRequireApproval] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issuedKey, setIssuedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleClose = () => {
    setError(null);
    setIssuedKey(null);
    setCopied(false);
    setName("");
    setRole("");
    onClose();
  };
  const modalRef = useDialogA11y<HTMLDivElement>(open, handleClose);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosenWallet = walletId || wallets[0]?.id;
    if (!chosenWallet) {
      setError("Create or import a real NEAR wallet first.");
      return;
    }
    const key = await onCreate({
      name,
      role,
      walletId: chosenWallet,
      maxPerPayment,
      budgetPeriod,
      budgetLimit,
      approvedRecipients: recipientsRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      requireHumanApprovalForNewRecipients: requireApproval,
      humanApprovalThreshold: threshold.trim() ? threshold.trim() : null,
    });
    if (key) {
      setIssuedKey(key);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="reg-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.div
            key="reg-modal"
            ref={modalRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Register new agent"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-[520px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[22px] border border-black/[0.1] bg-[#F4F4F2] text-[#1D2425] shadow-2xl dark:border-white/[0.12] dark:bg-[#191F21] dark:text-[#F0F0EF]"
          >
            <div className="relative overflow-hidden border-b border-black/[0.06] bg-gradient-to-br from-[#FFFFFF] to-[#ECECE9] px-7 pb-5 pt-6 dark:border-white/[0.08] dark:from-[#21282A] dark:to-[#171C1D]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-1 right-3 w-[38%] overflow-hidden"
              >
                <Image
                  src="/automa-premium-ring.jpg"
                  alt=""
                  fill
                  unoptimized
                  className="object-contain object-right opacity-90 mix-blend-multiply dark:opacity-75 dark:mix-blend-screen dark:invert-[0.92]"
                />
              </div>
              <div className="relative z-10 flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B7475] dark:text-[#8E989A]">
                    Scoped Credential Provisioning
                  </p>
                  <h2 className="mt-1 font-serif text-[26px] font-normal tracking-[-0.02em]">
                    {issuedKey ? "API Key Issued Once" : "Register an Agent"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close register agent modal"
                  className="rounded-full bg-white/75 p-1.5 text-[#5C6566] backdrop-blur-sm hover:bg-white dark:bg-black/30 dark:text-[#98A2A4] dark:hover:bg-black/50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="px-7 pb-7">

            {issuedKey ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-[10px] border border-[#68A8A0]/40 bg-[#68A8A0]/12 p-4 text-[13px] text-[#1E564F] dark:text-[#B4E0DA]">
                  <div className="flex items-center gap-2 font-medium">
                    <KeyRound className="h-4 w-4" />
                    Save this key now — only its SHA-256 hash is stored.
                  </div>
                  <p className="mt-1 text-[12px] opacity-90">
                    Pass it in the <code className="font-mono">x-agent-key</code>{" "}
                    header when calling <code className="font-mono">/api/v1/payments/requests</code>.
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-[8px] border border-black/12 bg-white px-3 py-2.5 dark:border-white/15 dark:bg-[#151A1B]">
                  <code className="flex-1 break-all font-mono text-[12px]">
                    {issuedKey}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(issuedKey);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1600);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[6px] bg-[#22292A] px-2.5 py-1.5 text-[11.5px] font-medium text-white dark:bg-[#F0F0EF] dark:text-[#171C1D]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full rounded-[8px] bg-[#22292A] py-2.5 text-[13px] font-medium text-white dark:bg-[#F0F0EF] dark:text-[#171C1D]"
                >
                  Done
                </button>
              </div>
            ) : wallets.length === 0 ? (
              <div className="mt-5 space-y-4">
                <p className="text-[13px] text-[#5C6566] dark:text-[#9CA6A8]">
                  You need at least one real NEAR wallet before registering an agent.
                </p>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full rounded-[8px] bg-[#22292A] py-2 text-[13px] font-medium text-white dark:bg-[#F0F0EF] dark:text-[#171C1D]"
                >
                  Go to Wallets
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-[12px]">
                    <span className="text-[#5C6566] dark:text-[#98A2A4]">Agent name</span>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Research Agent"
                      className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 text-[13px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                    />
                  </label>
                  <label className="block text-[12px]">
                    <span className="text-[#5C6566] dark:text-[#98A2A4]">NEAR Wallet</span>
                    <select
                      value={walletId || wallets[0]?.id}
                      onChange={(e) => setWalletId(e.target.value)}
                      className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 text-[12.5px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.network})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block text-[12px]">
                  <span className="text-[#5C6566] dark:text-[#98A2A4]">Role</span>
                  <input
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Buys approved API credits or compute on NEAR"
                    className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 text-[13px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                  />
                </label>

                <div className="grid grid-cols-3 gap-3">
                  <label className="block text-[12px]">
                    <span className="text-[#5C6566] dark:text-[#98A2A4]">Max / tx (NEAR)</span>
                    <input
                      required
                      value={maxPerPayment}
                      onChange={(e) => setMaxPerPayment(e.target.value)}
                      className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 font-mono text-[12.5px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                    />
                  </label>
                  <label className="block text-[12px]">
                    <span className="text-[#5C6566] dark:text-[#98A2A4]">Budget (NEAR)</span>
                    <input
                      required
                      value={budgetLimit}
                      onChange={(e) => setBudgetLimit(e.target.value)}
                      className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 font-mono text-[12.5px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                    />
                  </label>
                  <label className="block text-[12px]">
                    <span className="text-[#5C6566] dark:text-[#98A2A4]">Period</span>
                    <select
                      value={budgetPeriod}
                      onChange={(e) => setBudgetPeriod(e.target.value as BudgetPeriod)}
                      className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 text-[13px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                    >
                      <option value="hourly">Hourly</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </label>
                </div>

                <label className="block text-[12px]">
                  <span className="text-[#5C6566] dark:text-[#98A2A4]">
                    Allowlisted NEAR recipients (comma-separated)
                  </span>
                  <input
                    value={recipientsRaw}
                    onChange={(e) => setRecipientsRaw(e.target.value)}
                    placeholder="receiver.testnet, vendor.testnet"
                    className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 font-mono text-[12px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                  />
                </label>

                <div className="grid grid-cols-2 items-center gap-3">
                  <label className="block text-[12px]">
                    <span className="text-[#5C6566] dark:text-[#98A2A4]">
                      Human approval ≥ NEAR
                    </span>
                    <input
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                      placeholder="Optional"
                      className="mt-1 w-full rounded-[7px] border border-black/12 bg-white px-3 py-2 font-mono text-[12px] outline-none dark:border-white/14 dark:bg-[#151A1B]"
                    />
                  </label>
                  <label className="mt-5 flex items-center gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={requireApproval}
                      onChange={(e) => setRequireApproval(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#22292A]"
                    />
                    Review unlisted recipients
                  </label>
                </div>

                {error && (
                  <p className="text-[12px] text-[#9A424B] dark:text-[#EBB0B7]">{error}</p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-[7px] border border-black/12 px-4 py-2 text-[12.5px] dark:border-white/14"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-[7px] bg-[#22292A] px-4 py-2 text-[12.5px] font-medium text-white disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#171C1D]"
                  >
                    {busy ? "Creating…" : "Create Agent & Issue Key"}
                  </button>
                </div>
              </form>
            )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
