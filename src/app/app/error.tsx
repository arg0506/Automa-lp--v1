"use client";

import Link from "next/link";
import AutomaLogo from "@/components/ui/AutomaLogo";

export default function ConsoleError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main"
      className="automa-app-bg flex min-h-screen flex-col items-center justify-center bg-[#F5F5F3] px-6 text-center text-[#1D2425] dark:bg-[#151A1B] dark:text-[#F0F0EF]"
    >
      <AutomaLogo size={40} variant="auto" />
      <p className="mt-7 font-mono text-[11.5px] font-medium uppercase tracking-[0.18em] text-[#873B43] dark:text-[#EBB0B7]">
        Console Error
      </p>
      <h1 className="mt-2 font-serif text-[clamp(2rem,4vw,2.9rem)] font-normal leading-[1.08] tracking-[-0.02em]">
        Console paused unexpectedly.
      </h1>
      <p className="mt-3 max-w-[430px] text-[14.5px] leading-[1.6] text-[#5C6566] dark:text-[#9CA6A8]">
        Your policies, agents, and session are safe. Retry to reload the workspace.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-[#1D2425] px-5 py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0F1314] dark:bg-[#F0F0EF] dark:text-[#151A1B] dark:hover:bg-white"
        >
          Reload console
        </button>
        <Link
          href="/docs"
          className="rounded-full border border-black/[0.12] bg-white px-5 py-2.5 text-[13px] font-medium text-[#1D2425] transition-colors hover:border-black/[0.24] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF]"
        >
          Read docs
        </Link>
      </div>
    </main>
  );
}
