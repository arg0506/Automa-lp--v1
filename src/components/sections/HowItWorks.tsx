import { ArrowRight, ArrowRightLeft, Plug, ShieldCheck } from "lucide-react";
import { site } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";

const icons = [Plug, ShieldCheck, ArrowRightLeft];

export default function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="bg-[#F0F0EF] px-6 py-24 text-[#1F2627] md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <Reveal>
          <div className="grid gap-8 border-b border-black/[0.08] pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
            <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#1F2627]">
              {site.howItWorks.headlineLine1}
              <br />
              {site.howItWorks.headlineLine2}
            </h2>
            <p className="max-w-[360px] text-[15px] leading-[1.6] text-[#4E5657] md:ml-auto md:pb-1.5">
              {site.howItWorks.body}
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-10 md:mt-14 md:grid-cols-3 md:gap-8">
          {site.howItWorks.steps.map((step, idx) => {
            const Icon = icons[idx] ?? Plug;
            const isLast = idx === site.howItWorks.steps.length - 1;
            return (
              <Reveal key={step.number} delay={idx * 0.08}>
                <div className="group relative flex h-full flex-col gap-5 border-t border-black/[0.08] pt-7 md:border-t-0 md:pt-0">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] font-medium tabular-nums tracking-[0.04em] text-[#6E7778]">
                      {step.number} — {step.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-black/[0.07] bg-white/75 text-[#3A4344] transition-colors duration-200 group-hover:border-black/[0.14] group-hover:bg-white">
                        <Icon className="h-[15px] w-[15px]" strokeWidth={1.65} aria-hidden="true" />
                      </span>
                      {!isLast && (
                        <ArrowRight
                          className="hidden h-3.5 w-3.5 text-[#9BA2A3] md:block"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                  <h3 className="font-serif text-[27px] font-normal leading-[1.16] tracking-[-0.015em] text-[#1F2627]">
                    {step.title}
                  </h3>
                  <p className="text-[14.5px] leading-[1.65] text-[#4E5657]">
                    {step.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
