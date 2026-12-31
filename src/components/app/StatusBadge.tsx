"use client";

import type { AgentStatus, PaymentStatus, ServiceStatus } from "@/lib/automa/types";

const PAYMENT_STYLES: Record<
  PaymentStatus,
  { label: string; className: string; dot: string }
> = {
  created: {
    label: "Created",
    className:
      "border-black/10 bg-black/[0.04] text-[#4E5657] dark:border-white/15 dark:bg-white/[0.06] dark:text-[#C2CACB]",
    dot: "bg-[#788081]",
  },
  validating: {
    label: "Validating",
    className:
      "border-[#8FA4DC]/40 bg-[#8FA4DC]/10 text-[#3F5386] dark:border-[#8FA4DC]/40 dark:bg-[#8FA4DC]/15 dark:text-[#C9D5F2]",
    dot: "bg-[#8FA4DC]",
  },
  awaiting_approval: {
    label: "Awaiting approval",
    className:
      "border-[#B07A9F]/35 bg-[#E5B7D5]/22 text-[#6B3F5E] dark:border-[#E5B7D5]/35 dark:bg-[#E5B7D5]/14 dark:text-[#F4D5E9]",
    dot: "bg-[#C27DAE]",
  },
  authorized: {
    label: "Authorized",
    className:
      "border-[#68A8A0]/35 bg-[#68A8A0]/12 text-[#27605A] dark:border-[#68A8A0]/40 dark:bg-[#68A8A0]/15 dark:text-[#A8DBD4]",
    dot: "bg-[#68A8A0]",
  },
  submitted: {
    label: "Submitted",
    className:
      "border-[#8FA4DC]/40 bg-[#8FA4DC]/12 text-[#3F5386] dark:border-[#8FA4DC]/40 dark:bg-[#8FA4DC]/15 dark:text-[#C9D5F2]",
    dot: "bg-[#8FA4DC]",
  },
  pending_confirmation: {
    label: "Pending confirmation",
    className:
      "border-[#8FA4DC]/45 bg-[#8FA4DC]/14 text-[#394D80] dark:border-[#8FA4DC]/40 dark:bg-[#8FA4DC]/15 dark:text-[#C9D5F2]",
    dot: "bg-[#8FA4DC] animate-pulse",
  },
  confirmed: {
    label: "Confirmed",
    className:
      "border-[#68A8A0]/40 bg-[#68A8A0]/15 text-[#1E564F] dark:border-[#68A8A0]/40 dark:bg-[#68A8A0]/16 dark:text-[#9DD1CA]",
    dot: "bg-[#4A938A]",
  },
  rejected: {
    label: "Rejected",
    className:
      "border-[#9B4E56]/28 bg-[#9B4E56]/10 text-[#873B43] dark:border-[#D67E88]/35 dark:bg-[#D67E88]/12 dark:text-[#EBB0B7]",
    dot: "bg-[#B55963]",
  },
  failed: {
    label: "Failed",
    className:
      "border-[#9B4E56]/35 bg-[#9B4E56]/14 text-[#7D3139] dark:border-[#D67E88]/40 dark:bg-[#D67E88]/15 dark:text-[#F0BCC2]",
    dot: "bg-[#A8444F]",
  },
  expired: {
    label: "Expired",
    className:
      "border-black/12 bg-black/[0.05] text-[#5C6566] dark:border-white/15 dark:bg-white/[0.06] dark:text-[#9EA8AA]",
    dot: "bg-[#788081]",
  },
  cancelled: {
    label: "Cancelled",
    className:
      "border-black/12 bg-black/[0.05] text-[#5C6566] dark:border-white/15 dark:bg-white/[0.06] dark:text-[#9EA8AA]",
    dot: "bg-[#788081]",
  },
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const s = PAYMENT_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-[-0.005em] ${s.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}

export function AgentStatusBadge({ status }: { status: AgentStatus }) {
  const map: Record<AgentStatus, { label: string; cls: string; dot: string }> = {
    active: {
      label: "Active",
      cls: "border-[#68A8A0]/40 bg-[#68A8A0]/14 text-[#1E564F] dark:text-[#9DD1CA]",
      dot: "bg-[#4A938A]",
    },
    paused: {
      label: "Paused",
      cls: "border-[#B07A9F]/35 bg-[#E5B7D5]/22 text-[#6B3F5E] dark:text-[#F4D5E9]",
      dot: "bg-[#B07A9F]",
    },
    revoked: {
      label: "Revoked",
      cls: "border-[#9B4E56]/30 bg-[#9B4E56]/10 text-[#873B43] dark:text-[#EBB0B7]",
      dot: "bg-[#B55963]",
    },
  };
  const s = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${s.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}

export function ServiceStatusBadge({ status }: { status: ServiceStatus }) {
  const verified = status === "verified";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
        verified
          ? "border-[#68A8A0]/40 bg-[#68A8A0]/14 text-[#1E564F] dark:text-[#9DD1CA]"
          : "border-black/12 bg-black/[0.04] text-[#5C6566] dark:border-white/15 dark:bg-white/[0.05] dark:text-[#9EA8AA]"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${verified ? "bg-[#4A938A]" : "bg-[#788081]"}`}
        aria-hidden="true"
      />
      {verified ? "Verified" : "Disabled"}
    </span>
  );
}
