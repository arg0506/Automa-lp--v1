"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowRightLeft, Plug, ShieldCheck } from "lucide-react";
import { site } from "@/content/site";
import { Reveal } from "@/components/ui/Reveal";
import { DividerDraw, TextLineReveal } from "@/components/ui/MotionPrimitives";

const icons = [Plug, ShieldCheck, ArrowRightLeft];

export default function HowItWorks() {
  const reduce = useReducedMotion();

  return (
    <section
      id="how-it-works"
      className="bg-[#F0F0EF] px-6 py-24 text-[#1F2627] dark:bg-[#171C1D] dark:text-[#F0F0EF] md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <div className="grid gap-8 pb-12 md:grid-cols-[1.2fr_0.8fr] md:items-end md:pb-16">
          <h2 className="font-serif text-[clamp(2.4rem,4.7vw,3.65rem)] font-normal leading-[1.06] tracking-[-0.024em] text-[#1F2627] dark:text-[#F0F0EF]">
            <TextLineReveal
              lines={[site.howItWorks.headlineLine1, site.howItWorks.headlineLine2]}
            />
          </h2>
          <Reveal delay={0.14}>
            <p className="max-w-[360px] text-[15px] leading-[1.6] text-[#4E5657] dark:text-[#B4BCBE] md:ml-auto md:pb-1.5">
              {site.howItWorks.body}
            </p>
          </Reveal>
        </div>

        <DividerDraw />

        {/* Animated horizontal signal rail spanning the 3-step pipeline on desktop */}
        <div
          aria-hidden="true"
          className="relative mt-10 hidden h-px w-full overflow-hidden bg-black/[0.06] dark:bg-white/[0.08] md:block"
        >
          {!reduce && (
            <span className="animate-flow-pulse block h-full w-1/3 bg-gradient-to-r from-transparent via-[#68A8A0]/80 to-[#E5B7D5]/70" />
          )}
        </div>

        <div className="mt-10 grid gap-10 md:mt-8 md:grid-cols-3 md:gap-8">
          {site.howItWorks.steps.map((step, idx) => {
            const Icon = icons[idx] ?? Plug;
            const isLast = idx === site.howItWorks.steps.length - 1;
            return (
              <Reveal key={step.number} delay={idx * 0.1}>
                <div className="group relative flex h-full flex-col gap-5 border-t border-black/[0.08] pt-7 dark:border-white/[0.08] md:border-t-0 md:pt-0">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] font-medium tabular-nums tracking-[0.04em] text-[#6E7778] dark:text-[#8E989A]">
                      {step.number} — {step.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <motion.span
                        whileHover={reduce ? undefined : { scale: 1.08, rotate: -3 }}
                        transition={{ type: "spring", stiffness: 360, damping: 20 }}
                        className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-black/[0.07] bg-white/75 text-[#3A4344] transition-colors duration-200 group-hover:border-black/[0.16] group-hover:bg-white group-hover:shadow-sm dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#DCE2E2] dark:group-hover:border-white/[0.22] dark:group-hover:bg-white/[0.1]"
                      >
                        <Icon className="h-[15px] w-[15px]" strokeWidth={1.65} aria-hidden="true" />
                      </motion.span>
                      {!isLast && (
                        <motion.span
                          animate={reduce ? undefined : { x: [0, 3, 0] }}
                          transition={{
                            duration: 2.6,
                            repeat: Infinity,
                            delay: idx * 0.5,
                            ease: "easeInOut",
                          }}
                          className="hidden md:flex"
                        >
                          <ArrowRight
                            className="h-3.5 w-3.5 text-[#9BA2A3] dark:text-[#6E7A7C]"
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                        </motion.span>
                      )}
                    </div>
                  </div>
                  <h3 className="font-serif text-[27px] font-normal leading-[1.16] tracking-[-0.015em] text-[#1F2627] dark:text-[#F0F0EF]">
                    {step.title}
                  </h3>
                  <p className="text-[14.5px] leading-[1.65] text-[#4E5657] dark:text-[#B4BCBE]">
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
