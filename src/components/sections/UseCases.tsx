import { site } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";

export default function UseCases() {
  return (
    <section
      id="use-cases"
      className="border-t border-black/[0.06] bg-[#F0F0EF] px-6 py-24 text-[#1F2627] md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <Reveal>
          <div className="grid gap-8 border-b border-black/[0.08] pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
            <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#1F2627]">
              {site.useCases.headlineLine1}
              <br />
              {site.useCases.headlineLine2}
            </h2>
            <p className="max-w-[360px] text-[15px] leading-[1.6] text-[#4E5657] md:ml-auto md:pb-1.5">
              {site.useCases.body}
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-5 md:mt-14 md:grid-cols-3">
          {site.useCases.items.map((item, idx) => (
            <Reveal key={item.number} delay={idx * 0.08}>
              <article className="flex h-full flex-col justify-between gap-8 rounded-[16px] border border-black/[0.07] bg-white/75 p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.13] hover:bg-white hover:shadow-[0_18px_38px_-24px_rgba(29,36,37,0.22)] sm:p-8">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between text-[12px] text-[#6E7778]">
                    <span className="font-medium tabular-nums">{item.number}</span>
                    <span className="rounded-full border border-black/[0.08] bg-[#F4F4F2] px-2.5 py-0.5 text-[11px] font-medium text-[#4E5657]">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="font-serif text-[26px] font-normal leading-[1.18] tracking-[-0.015em] text-[#1F2627]">
                    {item.title}
                  </h3>
                  <p className="text-[14.5px] leading-[1.65] text-[#4E5657]">
                    {item.description}
                  </p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
