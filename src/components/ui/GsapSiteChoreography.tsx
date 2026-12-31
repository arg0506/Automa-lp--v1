"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { GSAP_EASE, getGsap, prefersReducedMotion } from "@/lib/gsap";

/**
 * Site-wide GSAP + ScrollTrigger choreography mounted once in RootLayout.
 * Animates /, /docs, and /app seamlessly on route changes while respecting
 * prefers-reduced-motion and cleaning up all ScrollTriggers on unmount.
 */
export default function GsapSiteChoreography() {
  const pathname = usePathname();

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const { gsap, ScrollTrigger } = getGsap();

    let ctx: ReturnType<typeof gsap.context> | null = null;
    const cleanupListeners: Array<() => void> = [];

    const setup = () => {
      ctx = gsap.context(() => {
        // 1. Landing Hero editorial stagger + scroll depth
        const hero = document.querySelector<HTMLElement>("#hero");
        if (hero) {
          const headline = hero.querySelector("h1");
          const subtitle = hero.querySelector("h1 + p");
          const cmdForm = hero.querySelector("form");
          const horizon = hero.querySelector<HTMLElement>("[data-gsap='hero-horizon']");

          const tl = gsap.timeline({
            defaults: { ease: GSAP_EASE.display },
          });
          if (headline) {
            tl.fromTo(
              headline,
              { y: 26, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.9, clearProps: "transform" },
              0.08,
            );
          }
          if (subtitle) {
            tl.fromTo(
              subtitle,
              { y: 18, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.78, clearProps: "transform" },
              0.2,
            );
          }
          if (cmdForm) {
            tl.fromTo(
              cmdForm,
              { y: 28, opacity: 0, scale: 0.985 },
              {
                y: 0,
                opacity: 1,
                scale: 1,
                duration: 0.88,
                clearProps: "transform",
              },
              0.3,
            );
          }

          if (horizon) {
            gsap.to(horizon, {
              yPercent: 14,
              scale: 1.06,
              ease: "none",
              scrollTrigger: {
                trigger: hero,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
            });
          }
        }

        // 2. ChainMarquee scroll-velocity skew (pure floating monochrome logos untouched)
        const marquee = document.querySelector<HTMLElement>("[data-gsap='marquee-track']");
        if (marquee) {
          const skewTo = gsap.quickTo(marquee, "skewX", {
            duration: 0.4,
            ease: GSAP_EASE.editorial,
          });
          let resetTimer: number | null = null;
          ScrollTrigger.create({
            trigger: document.documentElement,
            start: "top top",
            end: "bottom bottom",
            onUpdate(self) {
              const vel = self.getVelocity();
              const targetSkew = Math.max(-5, Math.min(5, vel / 450));
              skewTo(targetSkew);
              if (resetTimer !== null) window.clearTimeout(resetTimer);
              resetTimer = window.setTimeout(() => skewTo(0), 120);
            },
          });
          cleanupListeners.push(() => {
            if (resetTimer !== null) window.clearTimeout(resetTimer);
          });
        }

        // 3. BuiltOnNear floating chain logo wave stagger
        const chainWave = document.querySelectorAll<HTMLElement>("[data-gsap='chain-wave']");
        if (chainWave.length > 0) {
          gsap.fromTo(
            chainWave,
            { y: 16, opacity: 0, scale: 0.88 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              duration: 0.65,
              stagger: 0.045,
              ease: "back.out(1.4)",
              clearProps: "transform",
              scrollTrigger: {
                trigger: chainWave[0],
                start: "top 92%",
                once: true,
              },
            },
          );
        }

        // 4. Atmospheric ambient aura scroll parallax drift
        document.querySelectorAll<HTMLElement>(".animate-aura-drift").forEach((aura) => {
          gsap.fromTo(
            aura,
            { y: -24 },
            {
              y: 36,
              ease: "none",
              scrollTrigger: {
                trigger: aura.parentElement || aura,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        });

        // 5. Docs section staggered entrance
        const docSections = document.querySelectorAll<HTMLElement>("#docs-main section");
        if (docSections.length > 0) {
          docSections.forEach((sec) => {
            gsap.fromTo(
              sec,
              { y: 20, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.72,
                ease: GSAP_EASE.editorial,
                clearProps: "transform",
                scrollTrigger: {
                  trigger: sec,
                  start: "top 92%",
                  once: true,
                },
              },
            );
          });
        }

        // 6. Subtle footer settle
        const footer = document.querySelector<HTMLElement>("footer");
        if (footer) {
          gsap.fromTo(
            footer.querySelectorAll("nav, [data-gsap='footer-col']"),
            { y: 18, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.7,
              stagger: 0.08,
              ease: GSAP_EASE.editorial,
              clearProps: "transform",
              scrollTrigger: {
                trigger: footer,
                start: "top 94%",
                once: true,
              },
            },
          );
        }

        // 7. Magnetic hover micro-physics for primary CTAs (fine pointers only)
        if (window.matchMedia("(pointer: fine)").matches) {
          document.querySelectorAll<HTMLElement>("[data-gsap='magnetic']").forEach((btn) => {
            const xTo = gsap.quickTo(btn, "x", { duration: 0.3, ease: "power3.out" });
            const yTo = gsap.quickTo(btn, "y", { duration: 0.3, ease: "power3.out" });
            const onMove = (e: globalThis.MouseEvent) => {
              const r = btn.getBoundingClientRect();
              xTo((e.clientX - (r.left + r.width / 2)) * 0.16);
              yTo((e.clientY - (r.top + r.height / 2)) * 0.22);
            };
            const onLeave = () => {
              xTo(0);
              yTo(0);
            };
            btn.addEventListener("mousemove", onMove);
            btn.addEventListener("mouseleave", onLeave);
            cleanupListeners.push(() => {
              btn.removeEventListener("mousemove", onMove);
              btn.removeEventListener("mouseleave", onLeave);
            });
          });
        }

        // Refresh ScrollTrigger once fonts finish laying out
        if (document.fonts?.ready) {
          void document.fonts.ready.then(() => ScrollTrigger.refresh());
        }
      });
    };

    const rafId = window.requestAnimationFrame(setup);
    return () => {
      window.cancelAnimationFrame(rafId);
      for (const fn of cleanupListeners) fn();
      ctx?.revert();
    };
  }, [pathname]);

  return null;
}
