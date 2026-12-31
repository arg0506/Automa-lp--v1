"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { site } from "@/content/site";

type MorphParticle = {
  x: number;
  y: number;
  sx: number; // scattered start position
  sy: number;
  tx: number; // target pixel inside Automa logo mark
  ty: number;
  ex: number; // outward exit target
  ey: number;
  radius: number;
  alpha: number;
  color: string;
  phase: number;
  delay: number;
  speed: number;
};

const PALETTE = [
  "238, 240, 239", // crisp alabaster silver
  "224, 228, 227", // brushed platinum
  "104, 168, 160", // muted Automa teal
  "143, 164, 220", // soft slate indigo
  "229, 183, 213", // signature muted plum
];

// Total timeline:
// 0..820ms   -> particles swirl in & coalesce into the exact Automa logo shape
// 820..1220ms -> crisp hold & shimmer while wordmark reveals
// 1220..1620ms -> gentle outward dissolve & curtain fade revealing the app
const GATHER_MS = 820;
const HOLD_END_MS = 1220;
const TOTAL_MS = 1620;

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

function easeOutExpo(t: number) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -9.5 * t);
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Sample opaque bright pixels from the actual Automa mark PNG so particles
 * coalesce precisely into the real geometric brand logo.
 */
function sampleLogoPoints(
  img: HTMLImageElement,
  cx: number,
  cy: number,
  logoSize: number,
): Array<{ x: number; y: number; nx: number }> {
  const off = document.createElement("canvas");
  const res = 220;
  off.width = res;
  off.height = res;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) return [];

  octx.clearRect(0, 0, res, res);
  octx.drawImage(img, 0, 0, res, res);
  const { data } = octx.getImageData(0, 0, res, res);

  // Target ~1200–1700 sharp particles depending on viewport size
  const step = logoSize >= 210 ? 3 : 4;
  const raw: Array<{ x: number; y: number; nx: number }> = [];

  for (let y = 0; y < res; y += step) {
    for (let x = 0; x < res; x += step) {
      const i = (y * res + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      const lum = (r + g + b) / 3;
      // automa-mark-light.png has a bright white "A" mark on black/transparent background
      if (a > 120 && lum > 110) {
        const px = cx + (x / res - 0.5) * logoSize;
        const py = cy + (y / res - 0.5) * logoSize;
        raw.push({
          x: px + (Math.random() - 0.5) * 1.4,
          y: py + (Math.random() - 0.5) * 1.4,
          nx: x / res,
        });
      }
    }
  }

  return raw;
}

/**
 * Fallback procedural "A" arc coordinates rendered immediately if image decode
 * hasn't finished yet on frame 0.
 */
function sampleFallbackPoints(
  cx: number,
  cy: number,
  size: number,
): Array<{ x: number; y: number; nx: number }> {
  const pts: Array<{ x: number; y: number; nx: number }> = [];
  for (let i = 0; i < 620; i++) {
    const t = Math.random();
    const angle = Math.PI * (0.12 + t * 0.76);
    const spread = (Math.random() - 0.5) * (size * 0.14);
    const x = cx - Math.cos(angle) * (size * 0.32) + spread;
    const y = cy - Math.sin(angle) * (size * 0.36) + size * 0.16;
    pts.push({ x, y, nx: (x - (cx - size / 2)) / size });
  }
  return pts;
}

function buildParticles(
  points: Array<{ x: number; y: number; nx: number }>,
  width: number,
  height: number,
): MorphParticle[] {
  const cx = width / 2;
  const cy = height / 2 - 18;
  const maxDim = Math.max(width, height);

  return points.map((pt, idx) => {
    const angle = Math.random() * Math.PI * 2;
    const dist = maxDim * (0.28 + Math.random() * 0.5);
    const sx = cx + Math.cos(angle) * dist;
    const sy = cy + Math.sin(angle) * dist * 0.78;

    const dx = pt.x - cx;
    const dy = pt.y - cy;
    const outAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.35;
    const outDist = maxDim * (0.16 + Math.random() * 0.32);

    // Subtle brushed silver core with faint teal/plum/indigo edge tints
    let color = PALETTE[0];
    if (idx % 7 === 0) {
      color = pt.nx < 0.38 ? PALETTE[2] : pt.nx < 0.65 ? PALETTE[3] : PALETTE[4];
    } else if (idx % 3 === 0) {
      color = PALETTE[1];
    }

    return {
      x: sx,
      y: sy,
      sx,
      sy,
      tx: pt.x,
      ty: pt.y,
      ex: pt.x + Math.cos(outAngle) * outDist,
      ey: pt.y + Math.sin(outAngle) * outDist,
      radius: 1.0 + Math.random() * 1.15,
      alpha: 0.55 + Math.random() * 0.42,
      color,
      phase: Math.random() * Math.PI * 2,
      delay: Math.random() * 0.28,
      speed: 1.1 + Math.random() * 1.6,
    };
  });
}

export default function LoadingScreen({
  sessionKey,
}: {
  /** Optional sessionStorage key so repeat tab switches don't replay unnecessarily */
  sessionKey?: string;
} = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const finishedRef = useRef(false);
  const finishNowRef = useRef<(() => void) | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const [showWordmark, setShowWordmark] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let exitTimer: ReturnType<typeof setTimeout> | undefined;
    if (sessionKey) {
      try {
        if (window.sessionStorage.getItem(sessionKey) === "1") {
          exitTimer = setTimeout(() => setDone(true), 0);
          return () => {
            if (exitTimer) clearTimeout(exitTimer);
          };
        }
        window.sessionStorage.setItem(sessionKey, "1");
      } catch {
        // Ignore storage errors
      }
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let logoImg: HTMLImageElement | null = null;
    let particles: MorphParticle[] = [];
    let ambient: Array<{
      x: number;
      y: number;
      r: number;
      a: number;
      vx: number;
      vy: number;
      c: string;
    }> = [];
    let raf = 0;
    const startTime = performance.now();

    const makeAmbient = () => {
      ambient = Array.from({ length: 64 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.7 + Math.random() * 1.1,
        a: 0.1 + Math.random() * 0.22,
        vx: (Math.random() - 0.5) * 0.18,
        vy: -0.06 - Math.random() * 0.16,
        c: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      }));
    };

    const rebuild = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cx = width / 2;
      const cy = height / 2 - 18;
      const logoSize = Math.min(250, Math.max(150, Math.min(width, height) * 0.31));
      const pts =
        logoImg && logoImg.complete && logoImg.naturalWidth > 0
          ? sampleLogoPoints(logoImg, cx, cy, logoSize)
          : sampleFallbackPoints(cx, cy, logoSize);
      particles = buildParticles(pts, width, height);
      makeAmbient();
    };

    const triggerFinish = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      cancelAnimationFrame(raf);
      if (exitTimer) clearTimeout(exitTimer);
      setExiting(true);
      setProgress(100);
      exitTimer = setTimeout(() => setDone(true), reducedMotion ? 160 : 420);
    };
    finishNowRef.current = triggerFinish;

    rebuild();

    // Load actual Automa logo mark and re-sample exact pixel targets once ready
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      logoImg = img;
      const cx = width / 2;
      const cy = height / 2 - 18;
      const logoSize = Math.min(250, Math.max(150, Math.min(width, height) * 0.31));
      const exactPts = sampleLogoPoints(img, cx, cy, logoSize);
      if (exactPts.length > 100) {
        particles = buildParticles(exactPts, width, height);
      }
    };
    img.src = "/automa-mark-light.png";

    const duration = reducedMotion ? 500 : TOTAL_MS;
    let wordmarkShown = false;

    const frame = (now: number) => {
      if (finishedRef.current) return;
      const elapsed = now - startTime;
      const rawPct = Math.min(1, elapsed / (HOLD_END_MS * (reducedMotion ? 0.35 : 1)));
      setProgress(Math.round(easeOutExpo(rawPct) * 100));

      if (!wordmarkShown && elapsed > (reducedMotion ? 120 : 880)) {
        wordmarkShown = true;
        setShowWordmark(true);
      }

      if (elapsed > (reducedMotion ? 320 : HOLD_END_MS)) {
        setExiting(true);
      }

      ctx.clearRect(0, 0, width, height);

      // Quiet ambient dust drifting behind the morphing mark
      for (let i = 0; i < ambient.length; i++) {
        const d = ambient[i];
        d.x += d.vx;
        d.y += d.vy;
        if (d.y < -6) d.y = height + 6;
        if (d.x < -6) d.x = width + 6;
        if (d.x > width + 6) d.x = -6;
        ctx.fillStyle = `rgba(${d.c}, ${d.a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Render morphing particles taking the exact shape of the Automa logo
      const sec = elapsed * 0.001;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        let x: number;
        let y: number;
        let alpha = p.alpha;

        if (reducedMotion) {
          x = p.tx;
          y = p.ty;
          alpha *= Math.max(0, 1 - Math.max(0, (elapsed - 320) / 220));
        } else if (elapsed <= GATHER_MS) {
          const local = Math.max(0, Math.min(1, (elapsed / GATHER_MS - p.delay) / (1 - p.delay)));
          const e = easeOutExpo(local);
          // Subtle vortex curl as dots travel inward
          const swirl = (1 - e) * 0.85 * Math.sin(p.phase + local * Math.PI);
          const dx = p.tx - p.sx;
          const dy = p.ty - p.sy;
          x = p.sx + dx * e - dy * swirl * 0.2;
          y = p.sy + dy * e + dx * swirl * 0.2;
          alpha *= 0.28 + 0.72 * e;
        } else if (elapsed <= HOLD_END_MS) {
          // Locked cleanly inside the Automa logo silhouette with micro shimmer
          const shimmer = 0.82 + 0.18 * Math.sin(sec * p.speed * 3.1 + p.phase);
          x = p.tx + Math.sin(sec * 2.2 + p.phase) * 0.45;
          y = p.ty + Math.cos(sec * 2.0 + p.phase) * 0.45;
          alpha *= shimmer;
        } else {
          // Outward airy dissolve as app opens
          const outT = Math.min(1, (elapsed - HOLD_END_MS) / (TOTAL_MS - HOLD_END_MS));
          const oe = easeInOutCubic(outT);
          x = p.tx + (p.ex - p.tx) * oe;
          y = p.ty + (p.ey - p.ty) * oe;
          alpha *= 1 - oe;
        }

        if (alpha <= 0.01) continue;
        ctx.fillStyle = `rgba(${p.color}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (elapsed < duration) {
        raf = requestAnimationFrame(frame);
      } else {
        triggerFinish();
      }
    };

    raf = requestAnimationFrame(frame);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") triggerFinish();
    };
    window.addEventListener("resize", rebuild);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      finishNowRef.current = null;
      cancelAnimationFrame(raf);
      if (exitTimer) clearTimeout(exitTimer);
      window.removeEventListener("resize", rebuild);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [reducedMotion, sessionKey]);

  if (done) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Automa"
      aria-hidden={exiting}
      onClick={() => finishNowRef.current?.()}
      className={`automa-loader fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden bg-[#161B1C] text-[#F0F0EF] transition-[opacity,transform] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? "pointer-events-none scale-[1.02] opacity-0" : "opacity-100"
      }`}
    >
      {/* Subtle architectural vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_56%_at_50%_46%,#242D2F_0%,#1A2021_55%,#121617_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_44%_36%_at_50%_46%,rgba(104,168,160,0.08)_0%,rgba(229,183,213,0.05)_48%,transparent_76%)]"
      />

      {/* Live Retina canvas where particles physically form the Automa logo */}
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />

      {/* Wordmark + hairline loader positioned cleanly below the formed particle mark */}
      <div
        className={`relative z-10 mt-[235px] flex flex-col items-center transition-all duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:mt-[255px] ${
          showWordmark && !exiting
            ? "translate-y-0 opacity-100"
            : "translate-y-2.5 opacity-0"
        }`}
      >
        <p className="font-serif text-[29px] font-normal leading-none tracking-[-0.02em] text-[#F0F0EF]">
          {site.name}
        </p>
        <div className="mt-4 h-[1.5px] w-[144px] overflow-hidden rounded-full bg-white/[0.1]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#68A8A0] via-[#E8E9E7] to-[#E5B7D5] transition-[width] duration-75 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => finishNowRef.current?.()}
        className="absolute bottom-6 text-[10px] uppercase tracking-[0.2em] text-white/55 transition-colors hover:text-white/85"
      >
        Tap or press Esc to skip
      </button>
    </div>
  );
}
