import { site, newTabProps } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";

export default function FinalCTA() {
  return (
    <section
      id="final-cta"
      data-band="dark"
      className="dark-band border-t border-white/[0.08] bg-[#22292A] px-6 py-24 text-[#F0F0EF] md:px-10 md:py-28"
    >
      <div className="mx-auto max-w-[1200px]">
        <Reveal>
          <div className="mx-auto flex max-w-[680px] flex-col items-center text-center">
            <h2 className="font-serif text-[clamp(2.6rem,5.2vw,4.1rem)] font-normal leading-[1.04] tracking-[-0.025em] text-[#F0F0EF]">
              {site.finalCta.headlineLine1}
              <br />
              {site.finalCta.headlineLine2}
            </h2>
            <p className="mt-5 max-w-[460px] text-[15px] leading-[1.6] text-[#B8C0C1] sm:text-[16px]">
              {site.finalCta.body}
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#vision"
                className="rounded-[8px] bg-[#F0F0EF] px-5 py-2.5 text-[13.5px] font-medium text-[#1F2627] transition-all duration-150 hover:bg-white active:scale-[0.98]"
              >
                {site.finalCta.primaryCta}
              </a>
              <a
                href={site.links.docs}
                {...newTabProps}
                className="rounded-[8px] border border-white/[0.16] px-5 py-2.5 text-[13.5px] font-medium text-[#F0F0EF] transition-all duration-150 hover:border-white/[0.32] hover:bg-white/[0.05] active:scale-[0.98]"
              >
                {site.finalCta.secondaryCta}
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
