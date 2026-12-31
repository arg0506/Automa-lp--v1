"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bot,
  BookOpen,
  Code2,
  Copy,
  Globe2,
  LayoutGrid,
  MessageSquare,
  Plus,
  Search,
  Wallet,
} from "lucide-react";
import { useDialogA11y } from "./useDialogA11y";

export interface PaletteCommand {
  id: string;
  label: string;
  hint: string;
  icon:
    | "overview"
    | "chat"
    | "wallets"
    | "agents"
    | "networks"
    | "activity"
    | "developers"
    | "connect"
    | "register"
    | "docs"
    | "copy";
  onSelect: () => void;
}

const ICONS = {
  overview: LayoutGrid,
  chat: MessageSquare,
  wallets: Wallet,
  agents: Bot,
  networks: Globe2,
  activity: Activity,
  developers: Code2,
  connect: Wallet,
  register: Plus,
  docs: BookOpen,
  copy: Copy,
} as const;

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: PaletteCommand[];
}

export function CommandPalette({ open, onClose, commands }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useDialogA11y<HTMLDivElement>(open, onClose);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q),
    );
  }, [commands, query]);

  const safeActive = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) =>
          filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === "Enter" && filtered[safeActive]) {
        e.preventDefault();
        const cmd = filtered[safeActive];
        setQuery("");
        setActiveIndex(0);
        onClose();
        cmd.onSelect();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, safeActive, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="cmd-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setQuery("");
              onClose();
            }}
            className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[4px] dark:bg-black/60"
          />
          <motion.div
            key="cmd-dialog"
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Quick command palette"
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-1/2 top-[16vh] z-50 w-[92vw] max-w-[480px] -translate-x-1/2 overflow-hidden rounded-[20px] border border-black/[0.09] bg-white shadow-[0_28px_80px_-20px_rgba(18,26,27,0.35)] dark:border-white/[0.12] dark:bg-[#191F21] dark:text-[#F0F0EF]"
          >
            <div className="flex items-center gap-2.5 border-b border-black/[0.07] px-4 py-3 dark:border-white/[0.08]">
              <Search className="h-4 w-4 shrink-0 text-[#788081]" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search commands"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Jump to view or run action…"
                className="w-full bg-transparent text-[13.5px] text-[#1D2425] placeholder-[#8C9495] outline-none dark:text-[#F0F0EF] dark:placeholder-[#727E80]"
              />
              <kbd className="shrink-0 rounded border border-black/[0.1] bg-[#F5F5F3] px-1.5 py-0.5 font-mono text-[10px] text-[#6B7475] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#9CA6A8]">
                Esc
              </kbd>
            </div>

            <div className="max-h-[300px] overflow-y-auto p-1.5 [scrollbar-width:thin]">
              {filtered.length === 0 ? (
                <p className="px-3 py-8 text-center text-[13px] text-[#788081]">
                  No matching commands.
                </p>
              ) : (
                filtered.map((cmd, idx) => {
                  const Icon = ICONS[cmd.icon];
                  const active = idx === safeActive;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        setQuery("");
                        setActiveIndex(0);
                        onClose();
                        cmd.onSelect();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "bg-[#F2F2F0] text-[#111516] dark:bg-white/[0.08] dark:text-white"
                          : "text-[#3B4243] dark:text-[#C8CFD0]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
                        <span className="truncate text-[13px] font-medium">
                          {cmd.label}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] text-[#788081]">
                        {cmd.hint}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
