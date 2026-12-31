"use client";

import { useState, type FormEvent } from "react";
import { Check, Copy, Trash2 } from "lucide-react";
import type {
  DashboardSnapshot,
  WebhookEventName,
  WebhookPublic,
} from "@/lib/automa/types";

interface WebhooksPanelProps {
  webhooks: WebhookPublic[];
  onUpdated: (snapshot: DashboardSnapshot) => void;
  onToast: (message: string, tone?: "ok" | "error") => void;
}

const ALL_EVENTS: WebhookEventName[] = [
  "payment.confirmed",
  "payment.rejected",
  "payment.awaiting_approval",
  "payment.failed",
  "agent.status_changed",
];

export function WebhooksPanel({
  webhooks,
  onUpdated,
  onToast,
}: WebhooksPanelProps) {
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<WebhookEventName[]>([
    "payment.confirmed",
    "payment.rejected",
    "payment.awaiting_approval",
  ]);
  const [busy, setBusy] = useState(false);
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const toggleEvent = (ev: WebhookEventName) => {
    setEvents((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev],
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, events }),
      });
      const json = (await res.json()) as {
        snapshot?: DashboardSnapshot;
        signingSecretOnce?: string;
        error?: string;
      };
      if (!res.ok || !json.snapshot || !json.signingSecretOnce) {
        throw new Error(json.error || "Failed to add webhook.");
      }
      onUpdated(json.snapshot);
      setIssuedSecret(json.signingSecretOnce);
      setUrl("");
      onToast("Webhook added.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/webhooks/${id}`, { method: "DELETE" });
      const json = (await res.json()) as DashboardSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || "Delete failed.");
      onUpdated(json);
      onToast("Webhook deleted.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {issuedSecret && (
        <div className="rounded-[18px] border border-white/[0.1] bg-[#1D2425] p-5 text-[#F0F0EF]">
          <p className="text-[12.5px] font-medium text-[#9DD1CA]">
            Save this HMAC-SHA256 signing secret now — shown only once.
          </p>
          <div className="mt-3 flex flex-col gap-2 rounded-[12px] border border-white/[0.1] bg-black/25 px-4 py-3 sm:flex-row sm:items-center">
            <code className="flex-1 break-all font-mono text-[12px]">
              {issuedSecret}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(issuedSecret);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/[0.1] px-3 py-1 text-[11.5px] text-[#E5B7D5] hover:bg-white/[0.16] hover:text-white"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="space-y-5 rounded-[22px] border border-black/[0.07] bg-white p-6 shadow-[0_18px_46px_-28px_rgba(18,26,27,0.16)] dark:border-white/[0.08] dark:bg-[#1B2224] sm:p-7"
      >
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081]">
            Event Delivery
          </p>
          <h2 className="mt-1 font-serif text-[23px] font-normal tracking-[-0.02em]">
            Add signed webhook endpoint
          </h2>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            required
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-service.com/webhooks/automa"
            className="flex-1 rounded-full border border-black/[0.1] bg-[#FAFAF9] px-5 py-2.5 font-mono text-[12.5px] outline-none focus:border-[#1D2425] dark:border-white/[0.12] dark:bg-[#151A1B] dark:focus:border-[#68A8A0]"
          />
          <button
            type="submit"
            disabled={busy || events.length === 0}
            className="rounded-full bg-[#1D2425] px-6 py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0D1112] disabled:opacity-45 dark:bg-[#F0F0EF] dark:text-[#151A1B]"
          >
            Add endpoint
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {ALL_EVENTS.map((ev) => {
            const active = events.includes(ev);
            return (
              <button
                key={ev}
                type="button"
                onClick={() => toggleEvent(ev)}
                className={`rounded-full border px-3.5 py-1.5 font-mono text-[11.5px] transition-colors ${
                  active
                    ? "border-[#1D2425] bg-[#1D2425] text-[#F5F5F3] dark:border-[#F0F0EF] dark:bg-[#F0F0EF] dark:text-[#151A1B]"
                    : "border-black/[0.1] text-[#5C6566] hover:border-black/[0.25] dark:border-white/[0.12] dark:text-[#9CA6A8]"
                }`}
              >
                {ev}
              </button>
            );
          })}
        </div>
      </form>

      {webhooks.length === 0 ? (
        <p className="py-10 text-center text-[14px] text-[#6B7475] dark:text-[#8E989A]">
          No webhook endpoints configured yet.
        </p>
      ) : (
        <div className="divide-y divide-black/[0.07] border-t border-black/[0.07] dark:divide-white/[0.08] dark:border-white/[0.08]">
          {webhooks.map((wh) => (
            <div
              key={wh.id}
              className="flex flex-wrap items-center justify-between gap-4 py-5"
            >
              <div className="min-w-0">
                <div className="truncate font-mono text-[13px] font-medium">
                  {wh.url}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#6B7475] dark:text-[#8E989A]">
                  <span>{wh.events.join(" · ")}</span>
                  {wh.lastStatus !== null && (
                    <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-mono text-[10.5px] dark:bg-white/[0.08]">
                      HTTP {wh.lastStatus}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDelete(wh.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#9B4E56]/30 px-3.5 py-1.5 text-[12px] font-medium text-[#873B43] hover:bg-[#9B4E56]/10 dark:text-[#EBB0B7]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
