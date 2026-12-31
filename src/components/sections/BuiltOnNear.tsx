import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { site, newTabProps } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";
import { DividerDraw, TextLineReveal } from "@/components/ui/MotionPrimitives";

export default function BuiltOnNear() {
  return (
    <section
      id="built-on-near"
      data-band="dark"
      className="dark-band relative overflow-hidden bg-[#22292A] px-6 py-24 text-[#F0F0EF] dark:bg-[#1C2224] md:px-10 md:py-32"
    >
      {/* Subtle drifting atmospheric glow echoing the NEAR / teal particle crest */}
      <div
        aria-hidden="true"
        className="animate-aura-drift pointer-events-none absolute -right-24 top-10 h-[360px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(104,168,160,0.11)_0%,rgba(143,164,220,0.05)_48%,transparent_72%)] blur-2xl"
      />

      <div className="relative z-10 mx-auto max-w-[1200px]">
        <div className="grid gap-8 pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
          <div>
            <Reveal>
              <div className="mb-5 inline-flex items-center gap-2.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-[12px] font-medium tracking-[0.02em] text-[#C8CFD0]">
                <Image
                  src="/near-dark.png"
                  alt=""
                  width={15}
                  height={15}
                  unoptimized
                  className="h-[15px] w-[15px] rounded-sm object-contain opacity-95"
                />
                <span>NEAR Protocol</span>
                <span
                  aria-hidden="true"
                  className="animate-breathe ml-0.5 h-1.5 w-1.5 rounded-full bg-[#68A8A0]"
                />
              </div>
            </Reveal>
            <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#F0F0EF]">
              <TextLineReveal
                lines={[site.builtOnNear.headlineLine1, site.builtOnNear.headlineLine2]}
                delay={0.05}
              />
            </h2>
          </div>
          <Reveal delay={0.14}>
            <div className="flex max-w-[360px] flex-col gap-4 md:ml-auto md:pb-1.5">
              <p className="text-[15px] leading-[1.6] text-[#B8C0C1]">
                {site.builtOnNear.body}
              </p>
              <a
                href={site.links.docs}
                {...newTabProps}
                className="group inline-flex w-fit items-center gap-1.5 text-[13.5px] font-medium text-[#E5B7D5] transition-colors hover:text-white"
              >
                <span>{site.builtOnNear.cta}</span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </a>
            </div>
          </Reveal>
        </div>

        <DividerDraw tone="dark" />

        <div className="mt-12 grid gap-10 md:mt-14 md:grid-cols-3 md:gap-0">
          {site.builtOnNear.features.map((feature, idx) => (
            <Reveal key={feature.label} delay={idx * 0.09}>
              <div className="flex h-full flex-col gap-3 md:border-l md:border-white/[0.08] md:px-8 md:first:border-l-0 md:first:pl-0 md:last:pr-0">
                <span className="text-[12px] font-medium tabular-nums text-[#8E989A]">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <h3 className="font-serif text-[25px] font-normal leading-[1.2] tracking-[-0.015em] text-[#F0F0EF]">
                  {feature.label}
                </h3>
                <p className="text-[14.5px] leading-[1.65] text-[#B4BCBE]">
                  {feature.desc}
                </p>
              </div>
            </Reveal>
          ))}
        </div>

        {/* Real official chain logo strip */}
        <Reveal delay={0.18}>
          <div className="mt-14 flex flex-wrap items-center justify-between gap-5 border-t border-white/[0.08] pt-8">
            <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#8E989A]">
              Connected across 15 networks
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {[
                { name: "NEAR", src: "/chains/near.png" },
                { name: "Ethereum", src: "/chains/ethereum.png" },
                { name: "Base", src: "/chains/base.png" },
                { name: "Arbitrum", src: "/chains/arbitrum.png" },
                { name: "Optimism", src: "/chains/optimism.png" },
                { name: "Polygon", src: "/chains/polygon.png" },
                { name: "Solana", src: "/chains/solana.png" },
                { name: "Bitcoin", src: "/chains/bitcoin.png" },
                { name: "Sui", src: "/chains/sui.png" },
                { name: "USDC", src: "/chains/usdc.png" },
              ].map((chain) => (
                <Image
                  key={chain.name}
                  data-gsap="chain-wave"
                  src={chain.src}
                  alt={chain.name}
                  title={chain.name}
                  width={36}
                  height={36}
                  unoptimized
                  className="h-9 w-9 shrink-0 rounded-full object-contain opacity-90 transition-all duration-200 hover:scale-110 hover:opacity-100"
                />
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
