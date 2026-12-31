"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { site, href, homeLink, newTabProps } from "@/content/site";
import AutomaLogo from "@/components/ui/AutomaLogo";
import BetaBanner from "@/components/ui/BetaBanner";
import ThemeToggle from "@/components/ui/ThemeToggle";

export default function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [onDark, setOnDark] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const onHome = pathname === "/";
  const primaryHref = homeLink(href("primaryCta") || "#vision", onHome);
  const githubHref = href("github");

  useEffect(() => {
    const sectionIds = site.nav
      .filter((item) => item.href.startsWith("#"))
      .map((item) => item.href.slice(1));

    const update = () => {
      const y = window.scrollY;
      setScrolled(y > 16);

      if (!onHome) {
        setOnDark(false);
        setActiveHash("");
        return;
      }

      // Match the nav tone to whichever band currently sits behind it.
      const navMid = 36;
      const darkBands = document.querySelectorAll<HTMLElement>("[data-band='dark']");
      let insideDark = false;
      darkBands.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= navMid && rect.bottom > navMid) {
          insideDark = true;
        }
      });
      setOnDark(insideDark);

      // Highlight the section link currently occupying the upper viewport.
      let current = "";
      const marker = window.innerHeight * 0.28;
      sectionIds.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= marker && rect.bottom > 100) {
          current = `#${id}`;
        }
      });
      setActiveHash(current);
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setMenuOpen(false);
      }
      update();
    };

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", handleResize);
    };
  }, [onHome]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  const headerTone = menuOpen
    ? onDark
      ? "bg-[#22292A] border-white/[0.08] text-[#F0F0EF] dark:bg-[#1C2224]"
      : "bg-[#F0F0EF] border-black/[0.06] text-[#1F2627] dark:bg-[#171C1D] dark:border-white/[0.08] dark:text-[#F0F0EF]"
    : !scrolled
      ? "bg-transparent border-transparent text-[#1F2627] dark:text-[#F0F0EF]"
      : onDark
        ? "bg-[#22292A]/88 backdrop-blur-md border-white/[0.08] text-[#F0F0EF] dark:bg-[#1C2224]/88"
        : "bg-[#F0F0EF]/90 backdrop-blur-md border-black/[0.06] text-[#1F2627] dark:bg-[#171C1D]/90 dark:border-white/[0.08] dark:text-[#F0F0EF]";

  const linkTone = onDark
    ? "text-[#C2CACB] hover:text-white"
    : "text-[#4D5556] hover:text-[#1F2627] dark:text-[#B4BCBE] dark:hover:text-white";

  const activeLinkTone = onDark
    ? "text-white"
    : "text-[#1F2627] dark:text-white";

  const ctaTone = onDark
    ? "bg-[#F0F0EF] text-[#1F2627] hover:bg-white"
    : "bg-[#22292A] text-[#F0F0EF] hover:bg-[#191F20] dark:bg-[#F0F0EF] dark:text-[#171C1D] dark:hover:bg-white";

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${headerTone}`}
    >
      <BetaBanner />
      <nav
        aria-label="Primary"
        className="mx-auto flex h-[68px] max-w-[1280px] items-center justify-between px-6 md:px-10"
      >
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-[17px] font-semibold tracking-[-0.02em]"
        >
          <AutomaLogo
            size={32}
            variant={onDark ? "light" : "auto"}
            alt="Automa logo"
            priority
            className="transition-transform duration-300 group-hover:scale-105"
          />
          <span>{site.name}</span>
        </Link>

        <ul className="hidden list-none items-center gap-8 p-0 md:flex">
          {site.nav.map((link) => {
            const isActive = onHome && link.href.startsWith("#") && activeHash === link.href;
            return (
              <li key={link.label}>
                <a
                  href={homeLink(link.href, onHome)}
                  aria-current={isActive ? "location" : undefined}
                  {...(link.newTab ? newTabProps : {})}
                  className={`relative py-1.5 text-[13px] font-medium tracking-[-0.01em] transition-colors duration-150 ${
                    isActive ? activeLinkTone : linkTone
                  }`}
                >
                  {link.label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-indicator"
                      aria-hidden="true"
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 32,
                      }}
                      className={`absolute inset-x-0 -bottom-0.5 h-[1.5px] rounded-full transition-colors duration-300 ${
                        onDark ? "bg-[#E5B7D5]" : "bg-[#1F2627] dark:bg-[#E5B7D5]"
                      }`}
                    />
                  )}
                </a>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-4 md:flex">
          {githubHref && (
            <a
              href={githubHref}
              {...newTabProps}
              className={`text-[13px] font-medium transition-colors duration-150 ${linkTone}`}
            >
              GitHub
            </a>
          )}
          <ThemeToggle onDark={onDark} />
          <motion.a
            href={primaryHref}
            whileHover={reduce ? undefined : { y: -1 }}
            whileTap={reduce ? undefined : { scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className={`inline-flex items-center gap-2 rounded-[7px] px-4 py-1.5 text-[13px] font-medium transition-colors duration-150 ${ctaTone}`}
          >
            <span>Launch App</span>
            <span
              className={`rounded-full px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-[0.06em] ${
                onDark
                  ? "bg-[#22292A]/12 text-[#1F2627]"
                  : "bg-white/18 text-white dark:bg-black/15 dark:text-[#171C1D]"
              }`}
            >
              Beta
            </span>
          </motion.a>
        </div>

        <div className="flex items-center gap-2.5 md:hidden">
          <ThemeToggle onDark={onDark} />
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-md"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label="Toggle menu"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={menuOpen ? "close" : "open"}
                initial={reduce ? undefined : { opacity: 0, rotate: -45, scale: 0.85 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={reduce ? undefined : { opacity: 0, rotate: 45, scale: 0.85 }}
                transition={{ duration: 0.16 }}
                className="flex items-center justify-center"
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="mobile-nav"
            initial={reduce ? { opacity: 1 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={`overflow-hidden border-t md:hidden ${
              onDark
                ? "border-white/[0.08] bg-[#22292A] text-[#F0F0EF] dark:bg-[#1C2224]"
                : "border-black/[0.06] bg-[#F0F0EF] text-[#1F2627] dark:border-white/[0.08] dark:bg-[#171C1D] dark:text-[#F0F0EF]"
            }`}
          >
            <div className="px-6 py-5">
              <ul className="m-0 mb-5 flex list-none flex-col gap-4 p-0">
                {site.nav.map((link, idx) => {
                  const isActive = onHome && link.href.startsWith("#") && activeHash === link.href;
                  return (
                    <motion.li
                      key={link.label}
                      initial={reduce ? undefined : { opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.04, duration: 0.22 }}
                    >
                      <a
                        href={homeLink(link.href, onHome)}
                        aria-current={isActive ? "location" : undefined}
                        {...(link.newTab ? newTabProps : {})}
                        onClick={() => setMenuOpen(false)}
                        className={`text-[15px] font-medium ${
                          isActive
                            ? onDark
                              ? "text-[#E5B7D5]"
                              : "text-[#1F2627] dark:text-[#E5B7D5]"
                            : ""
                        }`}
                      >
                        {link.label}
                      </a>
                    </motion.li>
                  );
                })}
                {githubHref && (
                  <motion.li
                    initial={reduce ? undefined : { opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: site.nav.length * 0.04, duration: 0.22 }}
                  >
                    <a
                      href={githubHref}
                      {...newTabProps}
                      onClick={() => setMenuOpen(false)}
                      className="text-[15px] font-medium opacity-80"
                    >
                      GitHub
                    </a>
                  </motion.li>
                )}
              </ul>
              <div className="flex items-center gap-3">
                <a
                  href={primaryHref}
                  onClick={() => setMenuOpen(false)}
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-[7px] px-4 py-2.5 text-[13px] font-medium ${ctaTone}`}
                >
                  <span>Launch App</span>
                  <span className="rounded-full bg-white/18 px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-[0.06em] dark:bg-black/15">
                    Beta
                  </span>
                </a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
