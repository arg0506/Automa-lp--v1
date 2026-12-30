"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "next/image";
import { ArrowUp, AudioLines, BookOpen, Plus, X } from "lucide-react";
import { site, newTabProps } from "@/content/site";

type PromptItem = (typeof site.hero.prompts)[number];

const DEMO_PROMPTS = [
  "Pay $12.50 to OpenRouter for inference, cap daily spend at $50",
  "Allow my research agent to buy data feeds up to 5 NEAR a week",
  "Why was payment #408 paused by my recipient allowlist?",
  "Pause all agent payouts if any single API call exceeds $2",
];

const TOPIC_LABELS: Record<string, string> = {
  flow: "Payment Flow · 3 Steps",
  docs: "Security Model · Policy",
  near: "Network · NEAR Protocol",
};

function resolvePrompt(text: string): PromptItem {
  const lower = text.trim().toLowerCase();
  if (lower.includes("near") || lower.includes("fee") || lower.includes("fast")) {
    return site.hero.prompts[2];
  }
  if (
    lower.includes("safe") ||
    lower.includes("limit") ||
    lower.includes("policy") ||
    lower.includes("rule") ||
    lower.includes("doc") ||
    lower.includes("spend") ||
    lower.includes("pause") ||
    lower.includes("allow") ||
    lower.includes("cap")
  ) {
    return site.hero.prompts[1];
  }
  return site.hero.prompts[0];
}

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

export default function Hero() {
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  // Live typing preview shown while the input is idle
  const [typedDemo, setTypedDemo] = useState(DEMO_PROMPTS[0]);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  // Interactive response state
  const [thinking, setThinking] = useState(false);
  const [active, setActive] = useState<PromptItem | null>(null);
  const [streamedAnswer, setStreamedAnswer] = useState("");

  // Realistic human-paced typewriter loop inside the hero box when idle
  useEffect(() => {
    if (reducedMotion || focused || query.length > 0 || active || thinking) {
      return;
    }

    let promptIndex = 0;
    let charIndex = DEMO_PROMPTS[0].length;
    let deleting = true;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      const target = DEMO_PROMPTS[promptIndex];

      if (!deleting) {
        charIndex += 1;
        setTypedDemo(target.slice(0, charIndex));

        if (charIndex >= target.length) {
          deleting = true;
          timer = setTimeout(tick, 2200);
          return;
        }
        // Subtle variance mimics real typing cadence
        const lastChar = target[charIndex - 1];
        const delay = lastChar === " " ? 55 : lastChar === "," ? 160 : 32 + ((charIndex * 17) % 28);
        timer = setTimeout(tick, delay);
      } else {
        charIndex -= 2;
        if (charIndex <= 0) {
          charIndex = 0;
          deleting = false;
          promptIndex = (promptIndex + 1) % DEMO_PROMPTS.length;
          setTypedDemo("");
          timer = setTimeout(tick, 420);
          return;
        }
        setTypedDemo(target.slice(0, charIndex));
        timer = setTimeout(tick, 18);
      }
    };

    // Keep the initial prompt readable on first paint before cycling.
    timer = setTimeout(tick, 2200);
    return () => clearTimeout(timer);
  }, [reducedMotion, focused, query, active, thinking]);

  // Brief thinking dots + smooth streamed response driven by state transitions
  useEffect(() => {
    if (!active || reducedMotion) {
      return;
    }

    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | undefined;

    const thinkTimer = setTimeout(() => {
      if (cancelled) return;
      setThinking(false);
      const full = active.answer;
      let idx = 0;
      interval = setInterval(() => {
        idx += 3;
        if (idx >= full.length) {
          setStreamedAnswer(full);
          if (interval) clearInterval(interval);
        } else {
          setStreamedAnswer(full.slice(0, idx));
        }
      }, 18);
    }, 480);

    return () => {
      cancelled = true;
      clearTimeout(thinkTimer);
      if (interval) clearInterval(interval);
    };
  }, [active, reducedMotion]);

  const startResponse = (item: PromptItem) => {
    setActive(item);
    if (reducedMotion) {
      setThinking(false);
      setStreamedAnswer(item.answer);
    } else {
      setThinking(true);
      setStreamedAnswer("");
    }
  };

  const selectPrompt = (item: PromptItem) => {
    setQuery(item.query);
    startResponse(item);
  };

  const clearPreview = () => {
    setActive(null);
    setThinking(false);
    setStreamedAnswer("");
    setQuery("");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const text = query.trim();
    if (!text) {
      // Pressing submit while idle runs the currently previewed demo prompt
      const current = typedDemo || DEMO_PROMPTS[0];
      setQuery(current);
      startResponse(resolvePrompt(current));
      return;
    }
    startResponse(resolvePrompt(text));
  };

  const showLiveDemo = !focused && query.length === 0 && !active && !thinking;
  const answerDone = Boolean(active && streamedAnswer.length >= active.answer.length);

  return (
    <section
      id="hero"
      className="relative flex flex-col overflow-hidden bg-[#F0F0EF] pt-[68px] text-[#1D2425]"
    >
      {/* Foreground copy + floating command box always sit above the horizon layer */}
      <div className="relative z-20 mx-auto flex w-full max-w-[820px] flex-col items-center px-6 pt-12 text-center sm:pt-16 md:pt-20">
        <h1
          className="hero-rise font-serif text-[clamp(3.1rem,6vw,4.95rem)] font-normal leading-[1.02] tracking-[-0.03em] text-[#1D2425]"
          style={{ ["--d" as string]: "40ms" }}
        >
          {site.hero.headlineSans}
          <br />
          {site.hero.headlineSerif}
        </h1>

        <p
          className="hero-rise mt-4 max-w-[600px] text-[15px] leading-[1.55] tracking-[-0.01em] text-[#4E5657] sm:text-[15.5px]"
          style={{ ["--d" as string]: "120ms" }}
        >
          {site.hero.subtitle}
        </p>

        <form
          onSubmit={handleSubmit}
          className="hero-rise mt-10 w-full max-w-[548px] rounded-[15px] border border-white/[0.08] bg-gradient-to-b from-[#252D2E] to-[#1E2526] px-5 pt-5 pb-4 text-left text-[#F0F0EF] shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_32px_70px_-18px_rgba(18,26,27,0.48),0_12px_28px_-10px_rgba(18,26,27,0.28)] transition-[border-color,box-shadow] duration-200 focus-within:border-white/[0.18] focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_34px_76px_-18px_rgba(18,26,27,0.56),0_12px_28px_-10px_rgba(18,26,27,0.34)] sm:mt-11 sm:px-6"
          style={{ ["--d" as string]: "200ms" }}
        >
          <div className="relative min-h-[52px]">
            <label htmlFor="automa-prompt" className="sr-only">
              Ask about Automa
            </label>
            <textarea
              ref={inputRef}
              id="automa-prompt"
              rows={2}
              value={query}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                } else if (e.key === "Escape" && (active || thinking)) {
                  e.preventDefault();
                  clearPreview();
                }
              }}
              placeholder={focused ? site.hero.promptPlaceholder : ""}
              className="relative z-10 w-full resize-none bg-transparent text-[14.5px] leading-[1.55] text-[#F0F2F2] placeholder-[#9CA5A6] outline-none caret-[#E5B7D5]"
            />

            {showLiveDemo && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 text-[14.5px] leading-[1.55] text-[#E4E9E9]"
              >
                <span>{typedDemo}</span>
                <span className="ml-[1px] inline-block h-[1.1em] w-[1.5px] translate-y-[2px] animate-pulse bg-[#E5B7D5]" />
              </div>
            )}
          </div>

          {(thinking || active) && (
            <div
              role="status"
              aria-live="polite"
              className="mt-2.5 rounded-[10px] border border-white/[0.09] bg-white/[0.04] px-3.5 py-3 text-[13px] leading-[1.55] text-[#DCE2E2]"
            >
              {active && (
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-[#949E9F]">
                    {TOPIC_LABELS[active.id] ?? "Automa"}
                  </span>
                  <button
                    type="button"
                    onClick={clearPreview}
                    aria-label="Clear preview"
                    className="shrink-0 rounded p-0.5 text-[#9AA4A5] transition-colors hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-start justify-between gap-3">
                {thinking ? (
                  <div className="flex items-center gap-2 py-0.5 text-[#AAB3B4]">
                    <span className="flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E5B7D5] [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C4A5D8] [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#7EA5AA]" />
                    </span>
                    <span className="text-[12.5px]">Checking policy rules…</span>
                  </div>
                ) : (
                  <p>
                    {streamedAnswer}
                    {!answerDone && (
                      <span
                        aria-hidden="true"
                        className="ml-[1px] inline-block h-[1em] w-[1.5px] translate-y-[2px] animate-pulse bg-[#E5B7D5]"
                      />
                    )}
                  </p>
                )}
                {!active && (
                  <button
                    type="button"
                    onClick={clearPreview}
                    aria-label="Clear preview"
                    className="shrink-0 rounded p-0.5 text-[#9AA4A5] transition-colors hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {answerDone && active && (
                <a
                  href={active.href}
                  {...("external" in active && active.external ? newTabProps : {})}
                  className="mt-2 inline-block text-[12px] font-medium text-[#E5B7D5] transition-colors hover:text-white"
                >
                  {active.linkLabel} →
                </a>
              )}
            </div>
          )}

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto whitespace-nowrap text-[12px] text-[#C4CCCD] [scrollbar-width:none] sm:gap-3.5">
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                aria-label="Focus prompt input"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#9FA9AA] transition-colors hover:text-white"
              >
                <AudioLines className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => selectPrompt(site.hero.prompts[0])}
                className="inline-flex shrink-0 items-center gap-1.5 transition-colors hover:text-white"
              >
                <Plus className="h-3.5 w-3.5 text-[#9FA9AA]" />
                <span>{site.hero.prompts[0].label}</span>
              </button>

              <button
                type="button"
                onClick={() => selectPrompt(site.hero.prompts[1])}
                className="inline-flex shrink-0 items-center gap-1.5 transition-colors hover:text-white"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#9FA9AA]" />
                <span>{site.hero.prompts[1].label}</span>
              </button>

              <button
                type="button"
                onClick={() => selectPrompt(site.hero.prompts[2])}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.11] bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-[#CDD4D5] transition-colors hover:border-white/[0.24] hover:text-white"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#68A8A0]" aria-hidden="true" />
                <span>{site.hero.prompts[2].label}</span>
              </button>
            </div>

            <button
              type="submit"
              aria-label="Submit prompt"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[#FFFFFF] text-[#1D2425] shadow-[0_1px_2px_rgba(0,0,0,0.28)] transition-all duration-150 hover:bg-[#F2F2F0] active:scale-95"
            >
              <ArrowUp className="h-4 w-4 stroke-[2.2]" />
            </button>
          </div>
        </form>
      </div>

      {/* Particles pulled up cleanly behind the lower edge of the card (z-0 < z-20) */}
      <div className="relative z-0 -mt-12 w-full select-none overflow-hidden sm:-mt-16 md:-mt-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-[#F0F0EF] to-transparent"
        />
        <Image
          src="/particle-horizon.jpg"
          alt=""
          width={1344}
          height={756}
          priority
          sizes="100vw"
          className="block h-[230px] w-full object-cover object-[50%_58%] sm:h-[290px] md:h-[340px] lg:h-[360px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t from-[#22292A] via-[#22292A]/55 to-transparent"
        />
      </div>
    </section>
  );
}
