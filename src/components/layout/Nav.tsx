"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { site, href, homeLink, newTabProps } from "@/content/site";

export default function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [onDark, setOnDark] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const pathname = usePathname();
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
      ? "bg-[#22292A] border-white/[0.08] text-[#F0F0EF]"
      : "bg-[#F0F0EF] border-black/[0.06] text-[#1F2627]"
    : !scrolled
      ? "bg-transparent border-transparent text-[#1F2627]"
      : onDark
        ? "bg-[#22292A]/88 backdrop-blur-md border-white/[0.08] text-[#F0F0EF]"
        : "bg-[#F0F0EF]/90 backdrop-blur-md border-black/[0.06] text-[#1F2627]";

  const linkTone = onDark
    ? "text-[#C2CACB] hover:text-white"
    : "text-[#4D5556] hover:text-[#1F2627]";

  const activeLinkTone = onDark ? "text-white" : "text-[#1F2627]";

  const ctaTone = onDark
    ? "bg-[#F0F0EF] text-[#1F2627] hover:bg-white"
    : "bg-[#22292A] text-[#F0F0EF] hover:bg-[#191F20]";

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${headerTone}`}
    >
      <nav
        aria-label="Primary"
        className="mx-auto flex h-[68px] max-w-[1280px] items-center justify-between px-6 md:px-10"
      >
        <Link
          href="/"
          className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em]"
        >
          <Image
            src="/Automalogo.png"
            alt="Automa logo"
            width={22}
            height={22}
            priority
            className={`h-[22px] w-[22px] shrink-0 object-contain transition-[filter] duration-300 ${
              onDark
                ? "invert brightness-110 contrast-125 mix-blend-screen"
                : "brightness-105 contrast-125 mix-blend-multiply"
            }`}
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
                  className={`relative py-1 text-[13px] font-medium tracking-[-0.01em] transition-colors duration-150 ${
                    isActive ? activeLinkTone : linkTone
                  }`}
                >
                  {link.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 -bottom-0.5 h-[1.5px] rounded-full transition-colors duration-300 ${
                        onDark ? "bg-[#E5B7D5]" : "bg-[#1F2627]"
                      }`}
                    />
                  )}
                </a>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-5 md:flex">
          {githubHref && (
            <a
              href={githubHref}
              {...newTabProps}
              className={`text-[13px] font-medium transition-colors duration-150 ${linkTone}`}
            >
              GitHub
            </a>
          )}
          <a
            href={primaryHref}
            className={`rounded-[7px] px-4 py-1.5 text-[13px] font-medium transition-all duration-150 active:scale-[0.98] ${ctaTone}`}
          >
            {site.hero.primaryCta}
          </a>
        </div>

        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded-md md:hidden"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-label="Toggle menu"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {menuOpen && (
        <div
          className={`border-t px-6 py-5 md:hidden ${
            onDark
              ? "border-white/[0.08] bg-[#22292A] text-[#F0F0EF]"
              : "border-black/[0.06] bg-[#F0F0EF] text-[#1F2627]"
          }`}
        >
          <ul className="m-0 mb-5 flex list-none flex-col gap-4 p-0">
            {site.nav.map((link) => {
              const isActive = onHome && link.href.startsWith("#") && activeHash === link.href;
              return (
                <li key={link.label}>
                  <a
                    href={homeLink(link.href, onHome)}
                    aria-current={isActive ? "location" : undefined}
                    {...(link.newTab ? newTabProps : {})}
                    onClick={() => setMenuOpen(false)}
                    className={`text-[15px] font-medium ${
                      isActive
                        ? onDark
                          ? "text-[#E5B7D5]"
                          : "text-[#1F2627]"
                        : ""
                    }`}
                  >
                    {link.label}
                  </a>
                </li>
              );
            })}
            {githubHref && (
              <li>
                <a
                  href={githubHref}
                  {...newTabProps}
                  onClick={() => setMenuOpen(false)}
                  className="text-[15px] font-medium opacity-80"
                >
                  GitHub
                </a>
              </li>
            )}
          </ul>
          <div className="flex items-center gap-3">
            <a
              href={primaryHref}
              onClick={() => setMenuOpen(false)}
              className={`inline-flex flex-1 items-center justify-center rounded-[7px] px-4 py-2.5 text-[13px] font-medium ${ctaTone}`}
            >
              {site.hero.primaryCta}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
