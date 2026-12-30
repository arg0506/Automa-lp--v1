import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { site, newTabProps } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";

export default function BuiltOnNear() {
  return (
    <section
      id="built-on-near"
      data-band="dark"
      className="dark-band bg-[#22292A] px-6 py-24 text-[#F0F0EF] md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <Reveal>
          <div className="grid gap-8 border-b border-white/[0.09] pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
            <div>
              <div className="mb-5 inline-flex items-center gap-2.5 text-[12px] font-medium tracking-[0.02em] text-[#B8C0C1]">
                <Image
                  src="/near-dark.png"
                  alt=""
                  width={16}
                  height={16}
                  className="h-4 w-4 rounded-sm object-contain opacity-90"
                />
                <span>NEAR Protocol</span>
              </div>
              <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#F0F0EF]">
                {site.builtOnNear.headlineLine1}
                <br />
                {site.builtOnNear.headlineLine2}
              </h2>
            </div>
            <div className="flex max-w-[360px] flex-col gap-4 md:ml-auto md:pb-1.5">
              <p className="text-[15px] leading-[1.6] text-[#B8C0C1]">
                {site.builtOnNear.body}
              </p>
              <a
                href={site.links.docs}
                {...newTabProps}
                className="inline-flex w-fit items-center gap-1.5 text-[13.5px] font-medium text-[#E5B7D5] transition-colors hover:text-white"
              >
                <span>{site.builtOnNear.cta}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-10 md:mt-14 md:grid-cols-3 md:gap-0">
          {site.builtOnNear.features.map((feature, idx) => (
            <Reveal key={feature.label} delay={idx * 0.08}>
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
      </div>
    </section>
  );
}
