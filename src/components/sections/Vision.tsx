import Image from "next/image";
import { site } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";
import {
  DividerDraw,
  ParallaxShift,
  SpotlightCard,
  TextLineReveal,
} from "@/components/ui/MotionPrimitives";

export default function Vision() {
  return (
    <section
      id="vision"
      data-band="dark"
      className="dark-band relative overflow-hidden bg-[#22292A] px-6 pt-12 pb-24 text-[#F0F0EF] dark:bg-[#1C2224] sm:pt-16 sm:pb-28 md:px-10 md:pt-20 md:pb-32"
    >
      {/* Ambient ultra-soft horizon sheen */}
      <div
        aria-hidden="true"
        className="animate-aura-drift pointer-events-none absolute -top-24 left-1/4 h-[360px] w-[620px] rounded-full bg-[radial-gradient(circle,rgba(104,168,160,0.08)_0%,rgba(229,183,213,0.05)_45%,transparent_72%)] blur-2xl"
      />

      <div className="relative z-10 mx-auto max-w-[1200px]">
        <div className="grid gap-8 pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
          <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#F0F0EF]">
            <TextLineReveal
              lines={[site.vision.headlineLine1, site.vision.headlineLine2]}
            />
          </h2>
          <Reveal delay={0.14}>
            <p className="max-w-[360px] text-[15px] leading-[1.6] text-[#B8C0C1] md:ml-auto md:pb-1.5">
              {site.vision.body}
            </p>
          </Reveal>
        </div>

        <DividerDraw tone="dark" />

        <div className="mt-12 grid gap-6 md:mt-14 md:grid-cols-2">
          {site.vision.cards.map((card, idx) => (
            <Reveal key={card.index} delay={idx * 0.1}>
              <SpotlightCard
                tone="dark"
                className="group h-full rounded-[16px] border border-white/[0.06] bg-[#282F31] transition-colors duration-300 hover:border-white/[0.14] dark:bg-[#22292B]"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#282F31] dark:bg-[#22292B]">
                  <ParallaxShift offset={14} className="h-full w-full">
                    <div className="relative h-[116%] w-full -top-[8%]">
                      <Image
                        src={card.image}
                        alt={card.alt}
                        fill
                        loading="lazy"
                        decoding="async"
                        unoptimized
                        sizes="(max-width: 768px) 100vw, 580px"
                        className="object-cover transition-all duration-700 ease-out group-hover:scale-[1.04] group-hover:brightness-[1.08] [mask-image:radial-gradient(ellipse_90%_86%_at_50%_50%,black_62%,transparent_100%)]"
                      />
                    </div>
                  </ParallaxShift>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#282F31] to-transparent dark:from-[#22292B]"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-3 p-7 sm:p-8">
                  <span className="text-[12px] font-medium tabular-nums tracking-[0.04em] text-[#8E989A]">
                    {card.index}
                  </span>
                  <h3 className="font-serif text-[26px] font-normal leading-[1.18] tracking-[-0.015em] text-[#F0F0EF]">
                    {card.title}
                  </h3>
                  <p className="max-w-[440px] text-[14.5px] leading-[1.65] text-[#B4BCBE]">
                    {card.body}
                  </p>
                </div>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>

        <DividerDraw tone="dark" className="mt-14 md:mt-16" delay={0.1} />

        <div className="grid gap-8 pt-10 md:grid-cols-3 md:gap-0">
          {site.vision.pillars.map((pillar, idx) => (
            <Reveal
              key={pillar.index}
              delay={0.08 + idx * 0.08}
              className="flex flex-col gap-2.5 md:border-l md:border-white/[0.08] md:px-8 md:first:border-l-0 md:first:pl-0 md:last:pr-0"
            >
              <span className="text-[12px] font-medium tabular-nums text-[#8E989A]">
                {pillar.index}
              </span>
              <h3 className="text-[15px] font-medium tracking-[-0.01em] text-[#F0F0EF]">
                {pillar.title}
              </h3>
              <p className="text-[14px] leading-[1.6] text-[#AEB6B8]">
                {pillar.body}
              </p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
