"use client";

import { useState, type FormEvent } from "react";
import { Plus, Save, ShieldCheck, X } from "lucide-react";
import { STEP_NAMES } from "@/lib/automa/policy-engine";
import type { AgentView, BudgetPeriod, PolicyView } from "@/lib/automa/types";

interface PoliciesPanelProps {
  agents: AgentView[];
  policies: PolicyView[];
  busy: boolean;
  initialAgentId?: string;
  onSavePolicy: (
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
  ) => Promise<void>;
}

function PolicyEditorForm({
  policy,
  agent,
  busy,
  onSavePolicy,
}: {
  policy: PolicyView;
  agent: AgentView | undefined;
  busy: boolean;
  onSavePolicy: PoliciesPanelProps["onSavePolicy"];
}) {
  const [enabled, setEnabled] = useState(policy.enabled);
  const [maxPerPayment, setMaxPerPayment] = useState(policy.maxPerPaymentNear);
  const [budgetPeriod, setBudgetPeriod] = useState<BudgetPeriod>(
    policy.budgetPeriod,
  );
  const [budgetLimit, setBudgetLimit] = useState(policy.budgetLimitNear);
  const [recipients, setRecipients] = useState<string[]>(policy.approvedRecipients);
  const [newRecipient, setNewRecipient] = useState("");
  const [requireNewRecipientApproval, setRequireNewRecipientApproval] =
    useState(policy.requireHumanApprovalForNewRecipients);
  const [threshold, setThreshold] = useState(
    policy.humanApprovalThresholdNear ?? "",
  );
  const [expiresAt, setExpiresAt] = useState(
    policy.expiresAt ? policy.expiresAt.slice(0, 16) : "",
  );

  const addRecipient = () => {
    const cleaned = newRecipient.trim().toLowerCase();
    if (!cleaned || recipients.includes(cleaned)) return;
    setRecipients((prev) => [...prev, cleaned]);
    setNewRecipient("");
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await onSavePolicy(policy.agentId, {
      enabled,
      maxPerPayment,
      budgetPeriod,
      budgetLimit,
      approvedRecipients: recipients,
      requireHumanApprovalForNewRecipients: requireNewRecipientApproval,
      humanApprovalThreshold: threshold.trim() ? threshold.trim() : null,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.08] pb-5 dark:border-white/[0.08]">
        <div>
          <h2 className="font-serif text-[28px] font-normal tracking-[-0.02em]">
            {agent?.name ?? policy.agentSlug}
          </h2>
          <p className="font-mono text-[12px] text-[#6B7475] dark:text-[#8E989A]">
            {policy.agentSlug}
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13px] font-medium">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded accent-[#22292A]"
          />
          {enabled ? "Enabled" : "Disabled (fail closed)"}
        </label>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#98A2A4]">Max / tx (NEAR)</span>
          <input
            required
            value={maxPerPayment}
            onChange={(e) => setMaxPerPayment(e.target.value)}
            className="mt-1.5 w-full rounded-[8px] border border-black/[0.12] bg-white px-3.5 py-2.5 font-mono text-[13px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
          />
        </label>
        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#98A2A4]">Budget limit (NEAR)</span>
          <input
            required
            value={budgetLimit}
            onChange={(e) => setBudgetLimit(e.target.value)}
            className="mt-1.5 w-full rounded-[8px] border border-black/[0.12] bg-white px-3.5 py-2.5 font-mono text-[13px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
          />
        </label>
        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#98A2A4]">Period</span>
          <select
            value={budgetPeriod}
            onChange={(e) => setBudgetPeriod(e.target.value as BudgetPeriod)}
            className="mt-1.5 w-full rounded-[8px] border border-black/[0.12] bg-white px-3.5 py-2.5 text-[13px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
          >
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#98A2A4]">
            Human approval threshold (NEAR)
          </span>
          <input
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            placeholder="Optional"
            className="mt-1.5 w-full rounded-[8px] border border-black/[0.12] bg-white px-3.5 py-2.5 font-mono text-[12.5px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
          />
        </label>
        <label className="block text-[12px]">
          <span className="text-[#5C6566] dark:text-[#98A2A4]">Expiration</span>
          <input
            type="datetime-local"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="mt-1.5 w-full rounded-[8px] border border-black/[0.12] bg-white px-3.5 py-2.5 font-mono text-[12px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
          />
        </label>
      </div>

      <div className="space-y-3 border-t border-black/[0.08] pt-6 dark:border-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-medium">Allowlisted recipients</span>
          <label className="flex items-center gap-2 text-[12.5px] text-[#5C6566] dark:text-[#98A2A4]">
            <input
              type="checkbox"
              checked={requireNewRecipientApproval}
              onChange={(e) => setRequireNewRecipientApproval(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#22292A]"
            />
            Require review for unlisted
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {recipients.map((rec) => (
            <span
              key={rec}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#68A8A0]/35 bg-[#68A8A0]/12 px-3 py-1 font-mono text-[11.5px] text-[#1E564F] dark:text-[#A8DBD4]"
            >
              {rec}
              <button
                type="button"
                onClick={() => setRecipients((p) => p.filter((x) => x !== rec))}
                aria-label={`Remove ${rec}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            value={newRecipient}
            onChange={(e) => setNewRecipient(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addRecipient();
              }
            }}
            placeholder="receiver.testnet"
            className="flex-1 rounded-[8px] border border-black/[0.12] bg-white px-3.5 py-2 font-mono text-[12.5px] outline-none dark:border-white/[0.14] dark:bg-[#1E2426]"
          />
          <button
            type="button"
            onClick={addRecipient}
            className="inline-flex items-center gap-1 rounded-[8px] border border-black/[0.12] px-4 py-2 text-[12.5px] font-medium dark:border-white/[0.14]"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>
      </div>

      <div className="flex justify-end border-t border-black/[0.08] pt-5 dark:border-white/[0.08]">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-[8px] bg-[#22292A] px-5 py-2.5 text-[13px] font-medium text-[#F0F0EF] disabled:opacity-50 dark:bg-[#F0F0EF] dark:text-[#171C1D]"
        >
          <Save className="h-3.5 w-3.5" />
          {busy ? "Saving…" : "Save Policy"}
        </button>
      </div>
    </form>
  );
}

export function PoliciesPanel({
  agents,
  policies,
  busy,
  initialAgentId,
  onSavePolicy,
}: PoliciesPanelProps) {
  const [selectedAgentId, setSelectedAgentId] = useState(
    initialAgentId || agents[0]?.id || policies[0]?.agentId || "",
  );
  const effectiveAgentId =
    initialAgentId && policies.some((p) => p.agentId === initialAgentId)
      ? initialAgentId
      : selectedAgentId;
  const selectedPolicy =
    policies.find((p) => p.agentId === effectiveAgentId) ?? policies[0];
  const selectedAgent = agents.find((a) => a.id === selectedPolicy?.agentId);

  return (
    <div className="border-t border-black/[0.08] pt-6 dark:border-white/[0.08]">
      {agents.length === 0 ? (
        <p className="py-16 text-center text-[14px] text-[#6B7475] dark:text-[#8E989A]">
          Register an agent to configure its spending policy.
        </p>
      ) : (
        <div className="mt-8 space-y-8">
          <div className="flex flex-wrap gap-2">
            {agents.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelectedAgentId(a.id)}
                className={`rounded-full border px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                  a.id === selectedPolicy?.agentId
                    ? "border-[#22292A] bg-[#22292A] text-[#F0F0EF] dark:border-[#F0F0EF] dark:bg-[#F0F0EF] dark:text-[#171C1D]"
                    : "border-black/[0.1] text-[#4E5657] hover:border-black/[0.25] dark:border-white/[0.12] dark:text-[#B4BCBE]"
                }`}
              >
                {a.name}
              </button>
            ))}
          </div>

          <div className="grid gap-12 xl:grid-cols-12">
            <div className="xl:col-span-8">
              {selectedPolicy && (
                <PolicyEditorForm
                  key={`${selectedPolicy.agentId}-${selectedPolicy.updatedAt}`}
                  policy={selectedPolicy}
                  agent={selectedAgent}
                  busy={busy}
                  onSavePolicy={onSavePolicy}
                />
              )}
            </div>
            <aside className="rounded-[16px] border border-white/[0.08] bg-gradient-to-b from-[#252D2E] to-[#1D2425] p-6 text-[#F0F0EF] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] xl:col-span-4">
              <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#E5B7D5]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Evaluation Order
              </div>
              <ol className="mt-5 space-y-2 text-[12.5px]">
                {STEP_NAMES.map((name, idx) => (
                  <li
                    key={name}
                    className="flex items-center gap-3 border-b border-white/[0.06] pb-2 last:border-b-0"
                  >
                    <span className="font-mono text-[10.5px] text-[#9DD1CA]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[#DCE2E2]">{name}</span>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
