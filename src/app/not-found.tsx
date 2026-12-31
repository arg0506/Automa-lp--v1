import Link from "next/link";
import AutomaLogo from "@/components/ui/AutomaLogo";

export default function NotFound() {
  return (
    <main
      id="main"
      className="flex min-h-screen flex-col items-center justify-center bg-[#F0F0EF] px-6 text-center text-[#1D2425] dark:bg-[#171C1D] dark:text-[#F0F0EF]"
    >
      <Link href="/" aria-label="Automa home" className="mb-8 inline-flex">
        <AutomaLogo size={42} variant="auto" priority />
      </Link>
      <p className="font-mono text-[11.5px] font-medium uppercase tracking-[0.18em] text-[#6B7475] dark:text-[#8E989A]">
        Error 404
      </p>
      <h1 className="mt-3 font-serif text-[clamp(2.4rem,5vw,3.6rem)] font-normal leading-[1.06] tracking-[-0.025em]">
        Page not found.
      </h1>
      <p className="mt-3 max-w-[420px] text-[14.5px] leading-[1.6] text-[#5C6566] dark:text-[#9CA6A8]">
        The route you requested doesn&apos;t exist or may have moved. Head back home or open the Beta Console.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-full bg-[#1D2425] px-5 py-2.5 text-[13px] font-medium text-[#F5F5F3] transition-colors hover:bg-[#0F1314] dark:bg-[#F0F0EF] dark:text-[#151A1B] dark:hover:bg-white"
        >
          Back home
        </Link>
        <Link
          href="/app"
          className="rounded-full border border-black/[0.12] bg-white px-5 py-2.5 text-[13px] font-medium text-[#1D2425] transition-colors hover:border-black/[0.24] dark:border-white/[0.14] dark:bg-[#1E2426] dark:text-[#F0F0EF]"
        >
          Open console
        </Link>
        <Link
          href="/docs"
          className="px-3 py-2 text-[13px] font-medium text-[#5C6566] underline underline-offset-4 transition-colors hover:text-[#1D2425] dark:text-[#9CA6A8] dark:hover:text-white"
        >
          Docs
        </Link>
      </div>
    </main>
  );
}
