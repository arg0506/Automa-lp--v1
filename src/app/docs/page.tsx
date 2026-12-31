import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BookText,
  Code2,
  FileJson,
  Gauge,
  HelpCircle,
  Handshake,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Lock,
  Map,
  Network,
  Plug,
  Receipt,
  RotateCcw,
  Scale,
  ShieldCheck,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import DocBlock, { StatusPill } from "@/components/docs/DocBlock";
import DocsSidebar from "@/components/docs/DocsSidebar";
import { ScrollProgressBar } from "@/components/ui/MotionPrimitives";
import { DocsStructuredData } from "@/components/seo/StructuredData";
import AutomaLogo from "@/components/ui/AutomaLogo";
import BetaBanner from "@/components/ui/BetaBanner";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { docs, docGroups, type DocSection } from "@/content/docs";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: docs.title,
  description:
    "Automa documentation: the problem, the policy-controlled approach, wallets, payments, architecture, security, and roadmap for programmable financial infrastructure for AI agents on NEAR Protocol.",
  alternates: {
    canonical: "/docs",
  },
  openGraph: {
    title: `${docs.title} — ${site.name}`,
    description:
      "Product and technical architecture documentation for programmable, policy-controlled AI agent payments on NEAR Protocol.",
    url: "https://automa.xyz/docs",
    type: "article",
  },
  twitter: {
    card: "summary_large_image",
    title: `${docs.title} — ${site.name}`,
    description:
      "Product and technical architecture documentation for programmable, policy-controlled AI agent payments on NEAR Protocol.",
  },
};

const sectionIcons: Record<string, LucideIcon> = {
  introduction: BookOpen,
  "the-problem": AlertTriangle,
  "the-automa-approach": Scale,
  "core-concepts": Layers,
  "how-automa-works": Workflow,
  "wallets-and-fund-management": Wallet,
  "spending-policies-and-permissions": Gauge,
  "payments-and-transaction-lifecycle": Receipt,
  "agent-and-service-integration": Plug,
  "dashboard-and-activity-monitoring": LayoutDashboard,
  "near-protocol-and-network-design": Network,
  "security-model": ShieldCheck,
  "privacy-and-data-handling": Lock,
  "failure-handling-and-recovery": RotateCcw,
  "use-cases": Lightbulb,
  "developer-concepts": Code2,
  "illustrative-api-and-workflow-examples": FileJson,
  "limitations-and-risks": AlertTriangle,
  "roadmap-considerations": Map,
  faq: HelpCircle,
  glossary: BookText,
  "responsible-use": Handshake,
};

const quickStart: { href: string; icon: LucideIcon; title: string; body: string }[] = [
  {
    href: "#introduction",
    icon: BookOpen,
    title: "Start here",
    body: "What Automa is, the problem it addresses, and who it is for.",
  },
  {
    href: "#near-protocol-and-network-design",
    icon: Network,
    title: "Architecture",
    body: "What runs on-chain, what runs off-chain, and where trust sits.",
  },
  {
    href: "#payments-and-transaction-lifecycle",
    icon: Workflow,
    title: "Payments",
    body: "From payment request to verified settlement, state by state.",
  },
  {
    href: "#security-model",
    icon: ShieldCheck,
    title: "Security",
    body: "Threats, safeguards, and the limits you should plan around.",
  },
];

const sidebarGroups = docGroups.map((group) => ({
  group,
  items: docs.sections
    .filter((s) => s.group === group)
    .map((s) => ({ id: s.id, number: s.number, title: s.title })),
}));

function SectionBlock({ section }: { section: DocSection }) {
  const Icon = sectionIcons[section.id] ?? BookOpen;
  return (
    <section
      id={section.id}
      aria-labelledby={`${section.id}-heading`}
      className="scroll-rise scroll-mt-24 border-t border-black/[0.08] py-16 first:border-t-0 first:pt-0 dark:border-white/[0.08]"
    >
      <header className="mb-9 flex items-start gap-4">
        <span className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-black/[0.08] bg-white/80 text-[#22292A] dark:border-white/[0.1] dark:bg-[#21282A] dark:text-[#DCE2E2]">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081] dark:text-[#8E989A]">
            {section.number} · {section.group}
          </p>
          <h2
            id={`${section.id}-heading`}
            className="font-serif text-[clamp(1.85rem,3.4vw,2.45rem)] font-normal leading-[1.12] tracking-[-0.02em] text-[#1D2425] dark:text-[#F0F0EF]"
          >
            {section.title}
          </h2>
        </div>
      </header>
      <div className="flex flex-col gap-5">
        {section.blocks.map((block, i) => (
          <DocBlock key={i} block={block} />
        ))}
      </div>
    </section>
  );
}

function DocsTopBar() {
  return (
    <header className="sticky top-0 z-50 border-b border-black/[0.06] bg-[#F0F0EF]/92 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#171C1D]/92">
      <BetaBanner />
      <div className="mx-auto flex h-[68px] max-w-[1280px] items-center justify-between px-6 md:px-10">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[17px] font-semibold tracking-[-0.02em] text-[#1D2425] dark:text-[#F0F0EF]"
          >
            <AutomaLogo size={30} variant="auto" alt="Automa logo" priority />
            <span>{site.name}</span>
          </Link>
          <span className="h-4 w-px bg-black/[0.12] dark:bg-white/[0.14]" aria-hidden="true" />
          <span className="rounded border border-black/[0.1] bg-white/70 px-2 py-0.5 text-[11px] font-medium tracking-[0.04em] text-[#555E60] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#C8CFD0]">
            Docs
          </span>
        </div>

        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="hidden text-[13px] font-medium text-[#4D5556] transition-colors hover:text-[#1D2425] dark:text-[#B4BCBE] dark:hover:text-white sm:inline"
          >
            Back to Home
          </Link>
          <ThemeToggle />
          <Link
            href="/#vision"
            className="rounded-[7px] bg-[#22292A] px-4 py-1.5 text-[13px] font-medium text-[#F0F0EF] transition-colors hover:bg-[#191F20] dark:bg-[#F0F0EF] dark:text-[#171C1D] dark:hover:bg-white"
          >
            {site.hero.primaryCta}
          </Link>
        </div>
      </div>
    </header>
  );
}

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-[#F0F0EF] text-[#1D2425] dark:bg-[#171C1D] dark:text-[#F0F0EF]">
      <DocsStructuredData />
      <ScrollProgressBar />
      <a
        href="#docs-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-[#22292A] focus:px-4 focus:py-2 focus:text-xs focus:text-[#F0F0EF] dark:focus:bg-[#F0F0EF] dark:focus:text-[#171C1D]"
      >
        Skip to content
      </a>

      <DocsTopBar />

      {/* Editorial Docs Hero */}
      <div className="relative overflow-hidden border-b border-black/[0.06] dark:border-white/[0.06]">
        <div className="mx-auto max-w-[1280px] px-6 pt-16 pb-16 sm:pt-24 md:px-10">
          <div className="max-w-3xl">
            <p className="mb-4 text-[12px] font-medium uppercase tracking-[0.14em] text-[#788081] dark:text-[#8E989A]">
              {docs.title}
            </p>
            <h1 className="font-serif text-[clamp(2.8rem,5.8vw,4.6rem)] font-normal leading-[1.03] tracking-[-0.028em] text-[#1D2425] dark:text-[#F0F0EF]">
              {docs.eyebrowSans}
              <br />
              {docs.headlineSerif}
            </h1>
            <p className="mt-5 max-w-2xl text-[15.5px] leading-[1.7] text-[#4E5657] dark:text-[#B4BCBE] sm:text-[16.5px]">
              {docs.intro}
            </p>
          </div>

          {/* Signature dark slate status panel matching the hero floating card */}
          <div className="mt-12 grid gap-px overflow-hidden rounded-[16px] border border-white/[0.06] bg-white/[0.08] text-[#F0F0EF] shadow-[0_26px_60px_-20px_rgba(18,26,27,0.34)] dark:border-white/[0.1] dark:shadow-[0_26px_60px_-20px_rgba(0,0,0,0.65)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
            <div className="bg-[#22292A] p-7 dark:bg-[#1E2426] sm:p-8">
              <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-[#98A2A4]">
                Documentation status
              </p>
              <p className="text-[14px] leading-[1.7] text-[#C8CFD0]">{docs.status}</p>
              <p className="mt-6 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-[#98A2A4]">
                Network focus
                <span className="rounded border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 text-[#F0F0EF]">
                  {docs.network}
                </span>
              </p>
            </div>
            <dl className="grid bg-[#262E2F] p-7 dark:bg-[#232A2C] sm:grid-cols-2 sm:gap-x-8 sm:gap-y-6 sm:p-8">
              {docs.statusLegend.map((item) => (
                <div key={item.label} className="mb-5 flex flex-col gap-2 sm:mb-0">
                  <dt>
                    <StatusPill status={item.label} tone="dark" />
                  </dt>
                  <dd className="text-[13px] leading-relaxed text-[#BCC4C5]">{item.text}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Quick start cards */}
          <div className="mt-12">
            <p className="mb-4 text-[11px] font-medium uppercase tracking-[0.12em] text-[#788081] dark:text-[#8E989A]">
              Start with
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {quickStart.map((card) => (
                <a
                  key={card.title}
                  href={card.href}
                  className="group flex flex-col gap-4 rounded-[14px] border border-black/[0.07] bg-white/75 p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.14] hover:bg-white dark:border-white/[0.08] dark:bg-[#21282A] dark:hover:border-white/[0.18] dark:hover:bg-[#262E30]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#22292A] text-[#F0F0EF] dark:bg-[#F0F0EF] dark:text-[#171C1D]">
                    <card.icon className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="flex items-center gap-1.5 text-[14.5px] font-medium text-[#1D2425] dark:text-[#F0F0EF]">
                      {card.title}
                      <ArrowUpRight
                        className="h-3.5 w-3.5 text-[#788081] transition-colors group-hover:text-[#1D2425] dark:text-[#8E989A] dark:group-hover:text-white"
                        aria-hidden="true"
                      />
                    </p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#555E60] dark:text-[#B4BCBE]">{card.body}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main reading layout */}
      <div
        id="docs-main"
        className="mx-auto grid max-w-[1280px] gap-12 px-6 pt-16 pb-20 md:px-10 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-16"
      >
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pb-6 pr-2 pt-1">
            <DocsSidebar groups={sidebarGroups} />
          </div>
        </aside>

        <div className="min-w-0 max-w-[820px]">
          <details className="mb-10 rounded-[14px] border border-black/[0.08] bg-white/75 p-5 dark:border-white/[0.09] dark:bg-[#21282A] lg:hidden">
            <summary className="flex cursor-pointer items-center justify-between text-sm font-medium text-[#1D2425] dark:text-[#F0F0EF]">
              All sections
              <ArrowRight className="h-4 w-4 text-[#788081] dark:text-[#8E989A]" aria-hidden="true" />
            </summary>
            <div className="mt-5">
              <DocsSidebar groups={sidebarGroups} />
            </div>
          </details>

          {docs.sections.map((section) => (
            <SectionBlock key={section.id} section={section} />
          ))}

          <div className="mt-10 flex flex-col gap-4 border-t border-black/[0.08] pt-8 text-[12.5px] text-[#6E7778] dark:border-white/[0.08] dark:text-[#8E989A] sm:flex-row sm:items-center sm:justify-between">
            <p>{site.footer.legal}. All rights reserved.</p>
            <Link href="/" className="text-[#3B4243] transition-colors hover:text-[#1D2425] dark:text-[#C8CFD0] dark:hover:text-white">
              Back to Automa
            </Link>
          </div>
        </div>
      </div>

      {/* Matching monochrome skyline finish */}
      <div className="relative w-full select-none overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-[#F0F0EF] to-transparent dark:from-[#171C1D]"
        />
        <Image
          src="/footer-skyline.webp"
          alt=""
          width={1344}
          height={756}
          loading="lazy"
          decoding="async"
          unoptimized
          sizes="100vw"
          className="block h-[220px] w-full object-cover object-bottom brightness-[1.065] contrast-[1.06] mix-blend-multiply dark:invert dark:brightness-[0.82] dark:contrast-[1.15] dark:mix-blend-screen dark:opacity-55 sm:h-[300px] md:h-[360px]"
        />
      </div>
    </div>
  );
}
