"use client";

import { motion, useReducedMotion } from "framer-motion";
import { site, newTabProps } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";
import { DividerDraw, TextLineReveal } from "@/components/ui/MotionPrimitives";

export default function FinalCTA() {
  const reduce = useReducedMotion();

  return (
    <section
      id="final-cta"
      data-band="dark"
      className="dark-band relative overflow-hidden bg-[#22292A] px-6 py-24 text-[#F0F0EF] dark:bg-[#1C2224] md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <DividerDraw tone="dark" className="mb-20 md:mb-24" />
      </div>

      {/* Subtle breathing plum/indigo/teal particle aura behind the closer */}
      <div
        aria-hidden="true"
        className="animate-aura-drift pointer-events-none absolute left-1/2 top-1/2 h-[380px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(229,183,213,0.10)_0%,rgba(143,164,220,0.07)_38%,rgba(104,168,160,0.05)_62%,transparent_78%)] blur-2xl"
      />

      <div className="relative z-10 mx-auto max-w-[1200px]">
        <div className="mx-auto flex max-w-[680px] flex-col items-center text-center">
          <h2 className="font-serif text-[clamp(2.6rem,5.2vw,4.1rem)] font-normal leading-[1.04] tracking-[-0.025em] text-[#F0F0EF]">
            <TextLineReveal
              lines={[site.finalCta.headlineLine1, site.finalCta.headlineLine2]}
            />
          </h2>
          <Reveal delay={0.14}>
            <p className="mt-5 max-w-[460px] text-[15px] leading-[1.6] text-[#B8C0C1] sm:text-[16px]">
              {site.finalCta.body}
            </p>
          </Reveal>
          <Reveal delay={0.22}>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <motion.a
                href="/app"
                data-gsap="magnetic"
                whileHover={reduce ? undefined : { y: -2 }}
                whileTap={reduce ? undefined : { scale: 0.97 }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-2 rounded-[8px] bg-[#F0F0EF] px-5 py-2.5 text-[13.5px] font-medium text-[#1F2627] transition-colors hover:bg-white"
              >
                <span>Launch App</span>
                <span className="rounded-full bg-[#1F2627]/12 px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#1F2627]">
                  Beta
                </span>
              </motion.a>
              <motion.a
                href={site.links.docs}
                {...newTabProps}
                whileHover={reduce ? undefined : { y: -2 }}
                whileTap={reduce ? undefined : { scale: 0.97 }}
                transition={{ duration: 0.16 }}
                className="rounded-[8px] border border-white/[0.16] px-5 py-2.5 text-[13.5px] font-medium text-[#F0F0EF] transition-colors hover:border-white/[0.34] hover:bg-white/[0.06]"
              >
                {site.finalCta.secondaryCta}
              </motion.a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
