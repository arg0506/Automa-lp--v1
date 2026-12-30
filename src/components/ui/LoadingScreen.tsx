"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { site } from "@/content/site";

type Particle = {
  x: number;
  y: number;
  band: number;
  radius: number;
  alpha: number;
  phase: number;
  speed: number;
  color: string;
  drift: boolean;
  driftSpeed: number;
};

const PALETTE = [
  "104, 168, 160", // sage / teal
  "143, 164, 220", // lavender / indigo
  "229, 183, 213", // muted plum
  "216, 176, 136", // warm amber
  "94, 136, 140",  // deep slate teal
];

const TOTAL_DURATION_MS = 1750;
const EXIT_DURATION_MS = 650;

function subscribeReducedMotion(callback: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function getStatusLabel(progress: number) {
  if (progress < 38) return "Initializing agent rails";
  if (progress < 78) return "Syncing policy layer";
  if (progress < 100) return "Connecting NEAR settlement";
  return "Ready";
}

function buildParticles(width: number, height: number): Particle[] {
  const density = Math.min(2600, Math.max(1200, Math.round((width * height) / 480)));
  const particles: Particle[] = [];

  for (let i = 0; i < density; i++) {
    const u = Math.random();
    const isDrift = i % 15 === 0;
    // Cluster dots organically across the lower horizon ridge
    const spread = Math.pow(Math.random(), 1.45);
    const band = isDrift ? Math.random() * 0.65 : spread;

    // Color follows the banner's left-to-right gradient: teal -> amber -> plum -> indigo
    let color = PALETTE[0];
    if (u < 0.28) {
      color = Math.random() < 0.72 ? PALETTE[0] : PALETTE[4];
    } else if (u < 0.48) {
      color = Math.random() < 0.48 ? PALETTE[3] : PALETTE[2];
    } else if (u < 0.72) {
      color = Math.random() < 0.68 ? PALETTE[2] : PALETTE[1];
    } else {
      color = Math.random() < 0.66 ? PALETTE[1] : PALETTE[2];
    }

    particles.push({
      x: u * width,
      y: Math.random(),
      band,
      radius: isDrift ? 0.8 + Math.random() * 1.15 : 0.65 + Math.random() * 1.4,
      alpha: isDrift ? 0.22 + Math.random() * 0.42 : 0.28 + Math.random() * 0.62,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 0.7,
      color,
      drift: isDrift,
      driftSpeed: 0.14 + Math.random() * 0.28,
    });
  }

  return particles;
}

export default function LoadingScreen() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const finishRef = useRef<(() => void) | null>(null);
  const finishedRef = useRef(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);

  // Smooth eased progress + automatic curtain reveal
  useEffect(() => {
    const start = performance.now();
    const duration = reducedMotion ? 450 : TOTAL_DURATION_MS;
    let raf = 0;
    let exitTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      cancelAnimationFrame(raf);
      if (exitTimer) clearTimeout(exitTimer);
      setProgress(100);
      setExiting(true);
      exitTimer = setTimeout(() => setDone(true), reducedMotion ? 220 : EXIT_DURATION_MS);
    };
    finishRef.current = finish;

    const tick = (now: number) => {
      if (finishedRef.current) return;
      const t = Math.min(1, (now - start) / duration);
      // Smooth cubic ease-out with slight mid-load cadence
      const eased = 1 - Math.pow(1 - t, 2.6);
      setProgress(Math.round(eased * 100));

      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        exitTimer = setTimeout(finish, reducedMotion ? 60 : 180);
      }
    };

    raf = requestAnimationFrame(tick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finish();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      finishRef.current = null;
      cancelAnimationFrame(raf);
      if (exitTimer) clearTimeout(exitTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [reducedMotion]);

  // Ambient stippled particle horizon rendered on crisp Retina canvas
  useEffect(() => {
    if (done) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles = buildParticles(width, height);
    let raf = 0;
    const startTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = buildParticles(width, height);
    };

    const draw = (now: number) => {
      const elapsed = (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, height);

      const baseLine = height * 0.72;
      const maxSpread = height * 0.34;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const nx = p.x / width;

        // Dual layered harmonic wave matching the stippled hero horizon
        const ridge =
          Math.sin(nx * Math.PI * 2.1 + elapsed * 0.45) * (height * 0.048) +
          Math.cos(nx * Math.PI * 3.8 - elapsed * 0.32 + 0.8) * (height * 0.026) +
          Math.sin(nx * Math.PI * 1.15 - 0.5) * (height * 0.032);

        let py: number;
        let alpha = p.alpha;

        if (p.drift) {
          // Gentle ascending sparks drifting up from the crest
          const cycle = (p.y + elapsed * p.driftSpeed * 0.22) % 1;
          py = baseLine + ridge - cycle * (height * 0.42);
          alpha *= Math.sin(cycle * Math.PI);
        } else {
          const offset = p.band * maxSpread;
          const shimmer = Math.sin(elapsed * p.speed + p.phase) * 5;
          // Concentrate denser dots along the crest and smoothly down into slate
          py = baseLine + ridge + offset - height * 0.06 + shimmer;
          if (p.band < 0.14) {
            alpha *= 0.82 + 0.18 * Math.sin(elapsed * 2 + p.phase);
          }
        }

        if (py < -8 || py > height + 8) continue;

        ctx.beginPath();
        ctx.fillStyle = `rgba(${p.color}, ${alpha.toFixed(3)})`;
        ctx.arc(p.x, py, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    draw(startTime);

    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [done, reducedMotion]);

  if (done) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Automa"
      aria-hidden={exiting}
      onClick={() => finishRef.current?.()}
      className={`automa-loader fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#1D2425] text-[#F0F0EF] transition-[opacity,transform] duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? "pointer-events-none -translate-y-4 opacity-0" : "opacity-100"
      }`}
    >
      {/* Subtle radial atmosphere matching the hero command card & brand avatar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_56%_at_50%_40%,#2B3436_0%,#22292A_55%,#181E1F_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_48%_36%_at_56%_82%,rgba(229,183,213,0.14)_0%,transparent_70%),radial-gradient(ellipse_42%_34%_at_24%_84%,rgba(104,168,160,0.14)_0%,transparent_70%)]"
      />

      {/* Live stippled particle horizon */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-transform duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          exiting ? "scale-[1.04]" : "scale-100"
        }`}
      />

      {/* Soft dark bottom anchor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#181E1F] to-transparent"
      />

      {/* Centered brand mark, wordmark & minimal hairline progress */}
      <div
        className={`relative z-10 flex flex-col items-center px-6 transition-all duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          exiting ? "-translate-y-3 opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_20px_50px_-16px_rgba(0,0,0,0.55)] backdrop-blur-sm">
          <Image
            src="/Automalogo.png"
            alt=""
            width={34}
            height={34}
            priority
            className="h-[34px] w-[34px] object-contain invert brightness-110 contrast-125 mix-blend-screen"
          />
        </div>

        <p className="font-serif text-[32px] font-normal leading-none tracking-[-0.02em] text-[#F0F0EF]">
          {site.name}
        </p>

        <div className="mt-7 w-[200px]">
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.1]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#68A8A0] via-[#8FA4DC] to-[#E5B7D5] transition-[width] duration-100 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] tracking-[0.04em] text-[#98A2A4]">
            <span>{getStatusLabel(progress)}</span>
            <span className="tabular-nums text-[#DCE2E2]">
              {String(progress).padStart(2, "0")}%
            </span>
          </div>
        </div>
      </div>

      <span className="pointer-events-none absolute bottom-6 text-[10.5px] uppercase tracking-[0.16em] text-white/30">
        Built on NEAR Protocol
      </span>
    </div>
  );
}
