"use client";

import { useState } from "react";
import { X } from "lucide-react";

export default function BetaBanner() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div
      role="status"
      className="relative z-50 flex min-h-[34px] items-center justify-center bg-[#2F2F2F] px-4 py-1.5 text-[12.5px] leading-[1.3] text-[#E5E5E5]"
    >
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss beta notice"
        className="mr-6 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#B3B3B3] transition-colors hover:text-white"
      >
        <X className="h-3.5 w-3.5 stroke-[2]" />
      </button>

      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5">
        <span className="inline-flex items-center rounded-full bg-white px-2.5 py-[2px] text-[11px] font-medium leading-none text-[#1A1A1A]">
          Beta
        </span>
        <span className="tracking-[-0.005em]">
          Automa is unaudited and still in beta, use at your own risk
        </span>
      </div>
    </div>
  );
}
