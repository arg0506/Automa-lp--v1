import Image from "next/image";
import { site } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";

export default function Vision() {
  return (
    <section
      id="vision"
      data-band="dark"
      className="dark-band bg-[#22292A] px-6 pt-12 pb-24 text-[#F0F0EF] sm:pt-16 sm:pb-28 md:px-10 md:pt-20 md:pb-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <Reveal>
          <div className="grid gap-8 border-b border-white/[0.09] pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
            <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#F0F0EF]">
              {site.vision.headlineLine1}
              <br />
              {site.vision.headlineLine2}
            </h2>
            <p className="max-w-[360px] text-[15px] leading-[1.6] text-[#B8C0C1] md:ml-auto md:pb-1.5">
              {site.vision.body}
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-6 md:mt-14 md:grid-cols-2">
          {site.vision.cards.map((card, idx) => (
            <Reveal key={card.index} delay={idx * 0.08}>
              <article className="group flex h-full flex-col overflow-hidden rounded-[16px] border border-white/[0.06] bg-[#282F31] transition-colors duration-300 hover:border-white/[0.12]">
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#282F31]">
                  <Image
                    src={card.image}
                    alt={card.alt}
                    fill
                    sizes="(max-width: 768px) 100vw, 580px"
                    className="object-cover transition-all duration-700 ease-out group-hover:scale-[1.03] group-hover:brightness-[1.06] [mask-image:radial-gradient(ellipse_90%_86%_at_50%_50%,black_62%,transparent_100%)]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#282F31] to-transparent"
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
              </article>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.1}>
          <div className="mt-14 grid gap-8 border-t border-white/[0.09] pt-10 md:mt-16 md:grid-cols-3 md:gap-0">
            {site.vision.pillars.map((pillar) => (
              <div
                key={pillar.index}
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
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
