"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { GSAP_EASE, getGsap, prefersReducedMotion } from "@/lib/gsap";
import { cn } from "@/lib/cn";

/** Thin top-edge gradient progress bar scrubbed directly by GSAP ScrollTrigger. */
export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = barRef.current;
    if (!el || prefersReducedMotion()) return;
    const { gsap } = getGsap();

    const ctx = gsap.context(() => {
      gsap.set(el, { scaleX: 0, transformOrigin: "0% 50%" });
      gsap.to(el, {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: document.documentElement,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.25,
        },
      });
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] origin-left scale-x-0 bg-gradient-to-r from-[#68A8A0] via-[#8FA4DC] to-[#E5B7D5] will-change-transform"
    />
  );
}

/** Masked baseline-slide reveal for multi-line display headings powered by GSAP. */
export function TextLineReveal({
  lines,
  className,
  delay = 0,
}: {
  lines: string[];
  className?: string;
  delay?: number;
}) {
  const wrapperRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || prefersReducedMotion()) return;
    const { gsap } = getGsap();

    const ctx = gsap.context(() => {
      const inner = el.querySelectorAll<HTMLElement>("[data-line-inner]");
      if (!inner.length) return;
      gsap.fromTo(
        inner,
        { yPercent: 105, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.85,
          delay,
          stagger: 0.09,
          ease: GSAP_EASE.display,
          clearProps: "transform",
          scrollTrigger: {
            trigger: el,
            start: "top 92%",
            once: true,
          },
        },
      );
    }, el);

    return () => ctx.revert();
  }, [delay]);

  return (
    <span ref={wrapperRef} className={cn("block", className)}>
      {lines.map((line, idx) => (
        <span
          key={`${line}-${idx}`}
          className="block overflow-hidden pb-[0.08em] -mb-[0.08em]"
        >
          <span data-line-inner className="block will-change-transform">
            {line}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Hairline horizontal rule drawn smoothly from left to right via GSAP ScrollTrigger. */
export function DividerDraw({
  className,
  delay = 0.08,
  tone = "light",
}: {
  className?: string;
  delay?: number;
  tone?: "light" | "dark";
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const { gsap } = getGsap();

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { scaleX: 0, transformOrigin: "0% 50%" },
        {
          scaleX: 1,
          duration: 0.9,
          delay,
          ease: GSAP_EASE.draw,
          scrollTrigger: {
            trigger: el,
            start: "top 94%",
            once: true,
          },
        },
      );
    }, el);

    return () => ctx.revert();
  }, [delay]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        "h-px w-full origin-left",
        tone === "dark" ? "bg-white/[0.09]" : "bg-black/[0.08] dark:bg-white/[0.09]",
        className,
      )}
    />
  );
}

/** Vertical hairline divider for multi-column editorial rows on desktop. */
export function VerticalRule({
  className,
  delay = 0.12,
}: {
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const { gsap } = getGsap();

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { scaleY: 0, transformOrigin: "50% 0%" },
        {
          scaleY: 1,
          duration: 0.75,
          delay,
          ease: GSAP_EASE.draw,
          scrollTrigger: {
            trigger: el,
            start: "top 92%",
            once: true,
          },
        },
      );
    }, el);

    return () => ctx.revert();
  }, [delay]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={cn("hidden w-px origin-top bg-white/[0.09] md:block", className)}
    />
  );
}

/** Subtle scroll-scrubbed parallax wrapper for artwork and horizon layers. */
export function ParallaxShift({
  children,
  className,
  offset = 32,
}: {
  children: ReactNode;
  className?: string;
  offset?: number;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner || prefersReducedMotion()) return;
    const { gsap } = getGsap();

    const ctx = gsap.context(() => {
      gsap.fromTo(
        inner,
        { y: -offset },
        {
          y: offset,
          ease: "none",
          scrollTrigger: {
            trigger: outer,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        },
      );
    }, outer);

    return () => ctx.revert();
  }, [offset]);

  return (
    <div ref={outerRef} className={cn("relative", className)}>
      <div ref={innerRef} className="h-full w-full will-change-transform">
        {children}
      </div>
    </div>
  );
}

/** Interactive editorial card with GSAP quickTo hover lift & cursor-tracking pearl spotlight. */
export function SpotlightCard({
  children,
  className,
  tone = "light",
}: {
  children: ReactNode;
  className?: string;
  tone?: "light" | "dark";
}) {
  const cardRef = useRef<HTMLElement>(null);
  const glowRef = useRef<HTMLSpanElement>(null);
  const liftToRef = useRef<((value: number) => void) | null>(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!card || prefersReducedMotion()) return;
    const { gsap } = getGsap();
    liftToRef.current = gsap.quickTo(card, "y", {
      duration: 0.35,
      ease: GSAP_EASE.editorial,
    });
    return () => {
      liftToRef.current = null;
    };
  }, []);

  const handleMove = (e: MouseEvent<HTMLElement>) => {
    const glow = glowRef.current;
    if (!glow || prefersReducedMotion()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    glow.style.background =
      tone === "dark"
        ? `radial-gradient(280px circle at ${x}% ${y}%, rgba(229,183,213,0.12), rgba(104,168,160,0.07) 45%, transparent 72%)`
        : `radial-gradient(260px circle at ${x}% ${y}%, rgba(143,164,220,0.15), rgba(229,183,213,0.09) 45%, transparent 72%)`;
    glow.style.opacity = "1";
    liftToRef.current?.(-4);
  };

  const handleLeave = () => {
    if (glowRef.current) glowRef.current.style.opacity = "0";
    liftToRef.current?.(0);
  };

  return (
    <article
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={cn("relative overflow-hidden will-change-transform", className)}
    >
      <span
        ref={glowRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
      />
      <div className="relative z-10 flex h-full flex-col">{children}</div>
    </article>
  );
}
