"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import type { ChainId } from "@/lib/automa/chains/types";
import {
  CHAIN_FAMILY_GROUPS,
  OPERATING_CHAINS,
  getOperatingChain,
} from "./chain-options";

interface ChainSelectorProps {
  value: ChainId;
  onChange: (chainId: ChainId) => void;
  align?: "left" | "right";
  compact?: boolean;
}

export function ChainSelector({
  value,
  onChange,
  align = "right",
  compact = false,
}: ChainSelectorProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const active = getOperatingChain(value);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Operating chain: ${active.name}. Click to switch.`}
        className={`inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-white/90 text-[#1D2425] transition-all hover:border-black/[0.22] hover:bg-white dark:border-white/[0.12] dark:bg-[#1E2426] dark:text-[#F0F0EF] dark:hover:border-white/[0.24] ${
          compact ? "px-2.5 py-1.5 text-[12px]" : "px-3 py-1.5 text-[12.5px]"
        }`}
      >
        <Image
          src={active.logo}
          alt=""
          width={16}
          height={16}
          unoptimized
          className="h-4 w-4 shrink-0 rounded-full object-contain"
        />
        <span className="max-w-[104px] truncate font-medium">
          {active.shortName}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#788081] transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label="Select operating blockchain"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute top-full z-50 mt-2 max-h-[68vh] w-[264px] overflow-y-auto rounded-[18px] border border-black/[0.08] bg-white p-1.5 shadow-[0_24px_64px_-20px_rgba(15,18,20,0.28)] [scrollbar-width:thin] dark:border-white/[0.12] dark:bg-[#191F21] ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            {CHAIN_FAMILY_GROUPS.map((grp) => {
              const items = OPERATING_CHAINS.filter((c) => c.family === grp.family);
              return (
                <div key={grp.family} className="mb-1 last:mb-0">
                  <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8C9495]">
                    {grp.label}
                  </div>
                  {items.map((chain) => {
                    const selected = chain.id === active.id;
                    return (
                      <button
                        key={chain.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onChange(chain.id);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-[11px] px-2.5 py-2 text-left transition-colors ${
                          selected
                            ? "bg-[#F2F5F4] text-[#111516] dark:bg-white/[0.09] dark:text-white"
                            : "text-[#3B4243] hover:bg-black/[0.035] dark:text-[#C8CFD0] dark:hover:bg-white/[0.05]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Image
                            src={chain.logo}
                            alt=""
                            width={18}
                            height={18}
                            unoptimized
                            className="h-[18px] w-[18px] shrink-0 rounded-full object-contain"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-[12.5px] font-medium">
                              {chain.name}
                            </span>
                            <span className="block text-[10px] text-[#788081]">
                              {chain.directSigning ? "Live signing" : "Read + MPC"} ·{" "}
                              {chain.env}
                            </span>
                          </span>
                        </span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#4A938A]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
