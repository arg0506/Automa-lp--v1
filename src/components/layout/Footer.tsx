"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { site, href, homeLink, newTabProps } from "@/content/site";
import AutomaLogo from "@/components/ui/AutomaLogo";
import { Reveal } from "@/components/ui/Reveal";

export default function Footer() {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const reduce = useReducedMotion();
  const skylineRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: skylineRef,
    offset: ["start end", "end end"],
  });
  const skylineY = useTransform(scrollYProgress, [0, 1], [34, 0]);
  const skylineScale = useTransform(scrollYProgress, [0, 1], [1.04, 1]);

  const communityLinks = [
    { label: "GitHub", url: href("github") },
    { label: "X", url: href("x") },
    { label: "Discord", url: href("discord") },
  ].filter((item): item is { label: string; url: string } => Boolean(item.url));

  const headingClass = "mb-4 text-[13.5px] font-normal text-[#8E9697] dark:text-[#7E898B]";
  const linkClass =
    "inline-block text-[14px] leading-[1.6] text-[#3B4243] underline-offset-4 transition-all duration-150 hover:translate-x-0.5 hover:text-[#1D2425] hover:underline hover:decoration-black/25 dark:text-[#C0C8C9] dark:hover:text-white dark:hover:decoration-white/30";

  return (
    <footer className="relative overflow-hidden border-t border-transparent bg-[#F0F0EF] pt-20 text-[#1D2425] dark:border-white/[0.06] dark:bg-[#171C1D] dark:text-[#F0F0EF] sm:pt-24">
      <div className="relative z-10 mx-auto max-w-[1200px] px-6 md:px-10">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12 md:gap-8">
          {/* Left column: framed brand stamp + copyright */}
          <Reveal className="flex flex-col items-start justify-between gap-8 md:col-span-6">
            <Link
              href={homeLink("#hero", onHome)}
              className="group inline-flex items-center gap-2 border border-black/[0.14] bg-[#F0F0EF] px-3.5 py-2 text-[14px] font-semibold uppercase tracking-[0.06em] text-[#1D2425] transition-all duration-200 hover:-translate-y-0.5 hover:border-black/[0.28] hover:shadow-[0_10px_24px_-16px_rgba(29,36,37,0.3)] dark:border-white/[0.16] dark:bg-[#171C1D] dark:text-[#F0F0EF] dark:hover:border-white/[0.32]"
            >
              <AutomaLogo
                size={18}
                variant="auto"
                alt="Automa logo"
                className="transition-transform duration-300 group-hover:scale-110"
              />
              <span className="font-serif text-[15px] font-medium tracking-[0.08em]">
                {site.footer.wordmark}
              </span>
            </Link>

            <div className="text-[12.5px] leading-[1.55] text-[#6E7677] dark:text-[#8E989A]">
              <p>{site.footer.legal}.</p>
              <p>All rights reserved.</p>
            </div>
          </Reveal>

          {/* Right-center column: Navigation */}
          <Reveal delay={0.08} className="md:col-span-3">
            <nav aria-label="Navigation">
              <p className={headingClass}>Navigation</p>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {site.nav.map((link) => (
                  <li key={link.label}>
                    <a
                      href={homeLink(link.href, onHome)}
                      {...(link.newTab ? newTabProps : {})}
                      className={linkClass}
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </Reveal>

          {/* Far-right column: Community & Docs */}
          <Reveal delay={0.14} className="md:col-span-3">
            <nav aria-label="Community">
              <p className={headingClass}>Community</p>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {communityLinks.map((link) => (
                  <li key={link.label}>
                    <a href={link.url} {...newTabProps} className={linkClass}>
                      {link.label}
                    </a>
                  </li>
                ))}
                <li>
                  <a href="/docs#security-model" {...newTabProps} className={linkClass}>
                    Security model
                  </a>
                </li>
              </ul>
            </nav>
          </Reveal>
        </div>
      </div>

      {/* Monochrome architectural skyline (graphite on paper / silver-etched on dark slate) */}
      <div
        ref={skylineRef}
        className="relative z-0 mt-2 w-full select-none overflow-hidden sm:mt-0"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-[#F0F0EF] to-transparent dark:from-[#171C1D]"
        />
        <motion.div
          style={reduce ? undefined : { y: skylineY, scale: skylineScale }}
          className="will-change-transform"
        >
          <Image
            src="/footer-skyline.webp"
            alt=""
            width={1344}
            height={756}
            loading="lazy"
            decoding="async"
            unoptimized
            sizes="100vw"
            className="block h-[280px] w-full object-cover object-bottom brightness-[1.065] contrast-[1.06] mix-blend-multiply dark:invert dark:brightness-[0.82] dark:contrast-[1.15] dark:mix-blend-screen dark:opacity-55 sm:h-[380px] md:h-[460px] lg:h-[520px]"
          />
        </motion.div>
      </div>
    </footer>
  );
}
