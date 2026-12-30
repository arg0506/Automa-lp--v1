"use client";

import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/cn";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Thin top-edge gradient progress bar tied to page scroll depth. */
export function ScrollProgressBar() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 32,
    restDelta: 0.001,
  });

  if (reduce) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: "0% 50%" }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] bg-gradient-to-r from-[#68A8A0] via-[#8FA4DC] to-[#E5B7D5]"
    />
  );
}

/** Masked baseline-slide reveal for multi-line display headings.
 * Observes the outer non-transformed box so overflow-hidden never prevents whileInView from firing.
 */
export function TextLineReveal({
  lines,
  className,
  delay = 0,
}: {
  lines: string[];
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <span className={cn("block", className)}>
        {lines.map((line, idx) => (
          <span key={`${line}-${idx}`} className="block">
            {line}
          </span>
        ))}
      </span>
    );
  }

  return (
    <motion.span
      className={cn("block", className)}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: "some" }}
    >
      {lines.map((line, idx) => (
        <span key={`${line}-${idx}`} className="block overflow-hidden pb-[0.08em] -mb-[0.08em]">
          <motion.span
            className="block will-change-transform"
            variants={{
              hidden: { y: "100%", opacity: 0 },
              visible: {
                y: "0%",
                opacity: 1,
                transition: {
                  duration: 0.72,
                  delay: delay + idx * 0.09,
                  ease: EASE,
                },
              },
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </motion.span>
  );
}

/** Hairline horizontal rule that draws itself smoothly from left to right. */
export function DividerDraw({
  className,
  delay = 0.08,
  tone = "light",
}: {
  className?: string;
  delay?: number;
  tone?: "light" | "dark";
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      aria-hidden="true"
      initial={reduce ? { scaleX: 1 } : { scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.85, delay, ease: EASE }}
      style={{ transformOrigin: "0% 50%" }}
      className={cn(
        "h-px w-full",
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
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      initial={reduce ? { scaleY: 1 } : { scaleY: 0 }}
      whileInView={{ scaleY: 1 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.7, delay, ease: EASE }}
      style={{ transformOrigin: "50% 0%" }}
      className={cn("hidden w-px bg-white/[0.09] md:block", className)}
    />
  );
}

/** Subtle scroll-linked parallax wrapper for artwork and horizon layers. */
export function ParallaxShift({
  children,
  className,
  offset = 32,
}: {
  children: ReactNode;
  className?: string;
  offset?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <motion.div
        style={reduce ? undefined : { y }}
        className="h-full w-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

/** Interactive editorial card with soft cursor-tracking pearl spotlight and spring lift. */
export function SpotlightCard({
  children,
  className,
  tone = "light",
}: {
  children: ReactNode;
  className?: string;
  tone?: "light" | "dark";
}) {
  const reduce = useReducedMotion();
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });

  const handleMove = (e: MouseEvent<HTMLElement>) => {
    if (reduce) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  };

  return (
    <motion.article
      onMouseMove={handleMove}
      onMouseLeave={() => setSpot((prev) => ({ ...prev, active: false }))}
      whileHover={reduce ? undefined : { y: -4 }}
      transition={{ duration: 0.28, ease: EASE }}
      className={cn("relative overflow-hidden", className)}
    >
      {!reduce && (
        <span
          aria-hidden="true"
          style={{
            background:
              tone === "dark"
                ? `radial-gradient(280px circle at ${spot.x}% ${spot.y}%, rgba(229,183,213,0.11), rgba(104,168,160,0.06) 45%, transparent 72%)`
                : `radial-gradient(260px circle at ${spot.x}% ${spot.y}%, rgba(143,164,220,0.14), rgba(229,183,213,0.08) 45%, transparent 72%)`,
            opacity: spot.active ? 1 : 0,
          }}
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
        />
      )}
      <div className="relative z-10 flex h-full flex-col">{children}</div>
    </motion.article>
  );
}
