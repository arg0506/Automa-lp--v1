"use client";

import { useSyncExternalStore, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

type ViewTransitionDoc = Document & {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

type WipeParticle = {
  angle: number;
  bandOffset: number;
  tangentialDrift: number;
  size: number;
  alpha: number;
  color: string;
  lag: number;
  twinklePhase: number;
};

const STORAGE_KEY = "automa-theme";
const WIPE_DURATION_MS = 1450;
const PARTICLE_TAIL_MS = 480;

const DARK_PALETTE = [
  "104, 168, 160", // sage / teal
  "143, 164, 220", // lavender / indigo
  "229, 183, 213", // muted plum
  "216, 176, 136", // warm amber
  "34, 41, 42",    // deep slate core
  "240, 240, 239", // bright pearl spark
];

const LIGHT_PALETTE = [
  "104, 168, 160", // sage / teal
  "143, 164, 220", // lavender / indigo
  "229, 183, 213", // muted plum
  "216, 176, 136", // warm amber
  "240, 240, 239", // warm paper spark
  "29, 36, 37",    // crisp ink speck
];

function easeOutExpoish(t: number) {
  // Smooth, unhurried ease matching cubic-bezier(0.25, 0.85, 0.35, 1)
  return 1 - Math.pow(1 - t, 2.35);
}

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  window.addEventListener("storage", callback);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getThemeServerSnapshot(): "light" | "dark" {
  return "light";
}

function applyTheme(next: "light" | "dark") {
  const root = document.documentElement;
  root.classList.toggle("dark", next === "dark");
  root.style.colorScheme = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage errors (private browsing, quota, etc.)
  }
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = next === "dark" ? "#171C1D" : "#F0F0EF";
  }
}

/**
 * Renders an expanding stippled particle wave synchronized with the View Transition clip-path.
 * Uses a manual popover overlay when supported so particles float strictly above the view transition top layer.
 */
function launchParticleWipe(
  originX: number,
  originY: number,
  endRadius: number,
  toDark: boolean,
) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText =
    "position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:0;border:0;background:transparent;pointer-events:none;z-index:2147483647;overflow:hidden;";

  const canPopover = "popover" in canvas && typeof canvas.showPopover === "function";
  if (canPopover) {
    canvas.setAttribute("popover", "manual");
  }

  document.body.appendChild(canvas);
  if (canPopover) {
    try {
      canvas.showPopover();
    } catch {
      // Fall back to z-index layering if popover top layer is unavailable
    }
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const palette = toDark ? DARK_PALETTE : LIGHT_PALETTE;
  const count = Math.min(950, Math.max(520, Math.round((width * height) / 1700)));
  const particles: WipeParticle[] = [];

  for (let i = 0; i < count; i++) {
    const r = Math.random();
    let color = palette[0];
    if (r < 0.24) color = palette[0];
    else if (r < 0.44) color = palette[1];
    else if (r < 0.68) color = palette[2];
    else if (r < 0.80) color = palette[3];
    else if (r < 0.91) color = palette[4];
    else color = palette[5];

    particles.push({
      angle: Math.random() * Math.PI * 2,
      // Dense band riding the advancing wipe ring with soft inner/outer dust
      bandOffset: (Math.random() - 0.42) * 145 * Math.pow(Math.random(), 0.72),
      tangentialDrift: (Math.random() - 0.5) * 0.08,
      size: 0.9 + Math.pow(Math.random(), 1.8) * 3.1,
      alpha: 0.38 + Math.random() * 0.58,
      color,
      lag: Math.random() * 0.14,
      twinklePhase: Math.random() * Math.PI * 2,
    });
  }

  const start = performance.now();
  const totalMs = WIPE_DURATION_MS + PARTICLE_TAIL_MS;
  let raf = 0;

  const draw = (now: number) => {
    const elapsed = now - start;
    const rawT = Math.min(1, elapsed / WIPE_DURATION_MS);
    const tailT = elapsed <= WIPE_DURATION_MS ? 0 : Math.min(1, (elapsed - WIPE_DURATION_MS) / PARTICLE_TAIL_MS);

    ctx.clearRect(0, 0, width, height);

    // Subtle soft chromatic ring glow riding the exact wipe frontier
    if (rawT > 0.02 && rawT < 0.98) {
      const ringRadius = easeOutExpoish(rawT) * endRadius;
      const ringAlpha = Math.sin(rawT * Math.PI) * 0.26;
      const grad = ctx.createRadialGradient(
        originX,
        originY,
        Math.max(0, ringRadius - 75),
        originX,
        originY,
        ringRadius + 40,
      );
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.55, toDark ? `rgba(229,183,213,${ringAlpha.toFixed(3)})` : `rgba(104,168,160,${ringAlpha.toFixed(3)})`);
      grad.addColorStop(0.78, toDark ? `rgba(143,164,220,${(ringAlpha * 0.65).toFixed(3)})` : `rgba(229,183,213,${(ringAlpha * 0.65).toFixed(3)})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.beginPath();
      ctx.fillStyle = grad;
      ctx.arc(originX, originY, ringRadius + 40, 0, Math.PI * 2);
      ctx.fill();
    }

    const masterFade = (1 - tailT) * Math.min(1, elapsed / 75);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const localT = Math.min(1, Math.max(0, (elapsed / WIPE_DURATION_MS) - p.lag * 0.55));
      if (localT <= 0) continue;

      const eased = easeOutExpoish(localT);
      const radius = eased * endRadius + p.bandOffset * (0.45 + 0.7 * localT);
      if (radius < 0) continue;

      const angle = p.angle + p.tangentialDrift * localT;
      const x = originX + Math.cos(angle) * radius;
      const y = originY + Math.sin(angle) * radius;

      if (x < -12 || x > width + 12 || y < -12 || y > height + 12) continue;

      const edgeFade = rawT > 0.8 ? 1 - (rawT - 0.8) / 0.2 : 1;
      const twinkle = 0.75 + 0.25 * Math.sin(elapsed * 0.015 + p.twinklePhase);
      const a = Math.max(0, p.alpha * masterFade * (0.35 + 0.65 * edgeFade) * twinkle);
      if (a <= 0.01) continue;

      ctx.beginPath();
      ctx.fillStyle = `rgba(${p.color}, ${a.toFixed(3)})`;
      ctx.arc(x, y, p.size * (1 - tailT * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }

    if (elapsed < totalMs) {
      raf = requestAnimationFrame(draw);
    } else {
      cancelAnimationFrame(raf);
      if (canPopover) {
        try {
          canvas.hidePopover();
        } catch {
          // Ignore if already detached
        }
      }
      canvas.remove();
    }
  };

  raf = requestAnimationFrame(draw);
}

export default function ThemeToggle({ onDark = false }: { onDark?: boolean }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot,
  );
  const reduce = useReducedMotion();
  const isDark = theme === "dark";

  const handleToggle = (e: MouseEvent<HTMLButtonElement>) => {
    const next: "light" | "dark" = isDark ? "light" : "dark";
    const toDark = next === "dark";
    const doc = document as ViewTransitionDoc;

    if (!doc.startViewTransition || reduce) {
      applyTheme(next);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        applyTheme(next);
      });
    });

    transition.ready
      .then(() => {
        launchParticleWipe(x, y, endRadius, toDark);
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: WIPE_DURATION_MS,
            easing: "cubic-bezier(0.25, 0.85, 0.35, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        // Fallback if transition was skipped or aborted
      });
  };

  const toneClass = onDark
    ? "border-white/[0.14] bg-white/[0.06] text-[#E6EBEB] hover:border-white/[0.28] hover:bg-white/[0.12]"
    : "border-black/[0.1] bg-black/[0.03] text-[#2C3435] hover:border-black/[0.2] hover:bg-black/[0.06] dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-[#E6EBEB] dark:hover:border-white/[0.28] dark:hover:bg-white/[0.12]";

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 active:scale-95 ${toneClass}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={reduce ? undefined : { opacity: 0, rotate: -60, scale: 0.7 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={reduce ? undefined : { opacity: 0, rotate: 60, scale: 0.7 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center justify-center"
        >
          {isDark ? (
            <Sun className="h-[15px] w-[15px]" strokeWidth={1.8} />
          ) : (
            <Moon className="h-[15px] w-[15px]" strokeWidth={1.8} />
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
