import { site } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";
import {
  DividerDraw,
  SpotlightCard,
  TextLineReveal,
} from "@/components/ui/MotionPrimitives";

export default function UseCases() {
  return (
    <section
      id="use-cases"
      className="border-t border-black/[0.06] bg-[#F0F0EF] px-6 py-24 text-[#1F2627] dark:border-white/[0.06] dark:bg-[#171C1D] dark:text-[#F0F0EF] md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <div className="grid gap-8 pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
          <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#1F2627] dark:text-[#F0F0EF]">
            <TextLineReveal
              lines={[site.useCases.headlineLine1, site.useCases.headlineLine2]}
            />
          </h2>
          <Reveal delay={0.14}>
            <p className="max-w-[360px] text-[15px] leading-[1.6] text-[#4E5657] dark:text-[#B4BCBE] md:ml-auto md:pb-1.5">
              {site.useCases.body}
            </p>
          </Reveal>
        </div>

        <DividerDraw />

        <div className="mt-12 grid gap-5 md:mt-14 md:grid-cols-3">
          {site.useCases.items.map((item, idx) => (
            <Reveal key={item.number} delay={idx * 0.09}>
              <SpotlightCard
                tone="light"
                className="h-full rounded-[16px] border border-black/[0.07] bg-white/75 p-7 transition-[border-color,background-color,box-shadow] duration-200 hover:border-black/[0.14] hover:bg-white hover:shadow-[0_22px_44px_-24px_rgba(29,36,37,0.22)] dark:border-white/[0.08] dark:bg-[#21282A] dark:hover:border-white/[0.18] dark:hover:bg-[#262E30] dark:hover:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.65)] sm:p-8"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between text-[12px] text-[#6E7778] dark:text-[#8E989A]">
                    <span className="font-medium tabular-nums">{item.number}</span>
                    <span className="rounded-full border border-black/[0.08] bg-[#F4F4F2] px-2.5 py-0.5 text-[11px] font-medium text-[#4E5657] dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#C8CFD0]">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="font-serif text-[26px] font-normal leading-[1.18] tracking-[-0.015em] text-[#1F2627] dark:text-[#F0F0EF]">
                    {item.title}
                  </h3>
                  <p className="text-[14.5px] leading-[1.65] text-[#4E5657] dark:text-[#B4BCBE]">
                    {item.description}
                  </p>
                </div>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
