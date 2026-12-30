"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { site, href, homeLink, newTabProps } from "@/content/site";

export default function Footer() {
  const pathname = usePathname();
  const onHome = pathname === "/";

  const communityLinks = [
    { label: "GitHub", url: href("github") },
    { label: "X", url: href("x") },
    { label: "Discord", url: href("discord") },
  ].filter((item): item is { label: string; url: string } => Boolean(item.url));

  const headingClass = "mb-4 text-[13.5px] font-normal text-[#8E9697]";
  const linkClass =
    "text-[14px] leading-[1.6] text-[#3B4243] underline-offset-4 transition-colors duration-150 hover:text-[#1D2425] hover:underline hover:decoration-black/25";

  return (
    <footer className="relative overflow-hidden bg-[#F0F0EF] pt-20 text-[#1D2425] sm:pt-24">
      <div className="relative z-10 mx-auto max-w-[1200px] px-6 md:px-10">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12 md:gap-8">
          {/* Left column: framed brand stamp + copyright */}
          <div className="flex flex-col items-start justify-between gap-8 md:col-span-6">
            <Link
              href={homeLink("#hero", onHome)}
              className="inline-flex items-center gap-2 border border-black/[0.14] bg-[#F0F0EF] px-3.5 py-2 text-[14px] font-semibold uppercase tracking-[0.06em] text-[#1D2425] transition-colors hover:border-black/[0.28]"
            >
              <Image
                src="/Automalogo.png"
                alt="Automa logo"
                width={18}
                height={18}
                className="h-[18px] w-[18px] shrink-0 object-contain brightness-105 contrast-125 mix-blend-multiply"
              />
              <span className="font-serif text-[15px] font-medium tracking-[0.08em]">
                {site.footer.wordmark}
              </span>
            </Link>

            <div className="text-[12.5px] leading-[1.55] text-[#6E7677]">
              <p>{site.footer.legal}.</p>
              <p>All rights reserved.</p>
            </div>
          </div>

          {/* Right-center column: Navigation */}
          <nav aria-label="Navigation" className="md:col-span-3">
            <p className={headingClass}>Navigation</p>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {site.nav.map((link) => (
                <li key={link.label}>
                  <a
                    href={homeLink(link.href, onHome)}
                    {...(link.newTab ? newTabProps : {})}
                    className={linkClass}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Far-right column: Community & Docs */}
          <nav aria-label="Community" className="md:col-span-3">
            <p className={headingClass}>Community</p>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {communityLinks.map((link) => (
                <li key={link.label}>
                  <a href={link.url} {...newTabProps} className={linkClass}>
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <a href="/docs#security-model" {...newTabProps} className={linkClass}>
                  Security model
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </div>

      {/* Monochrome graphite architectural skyline anchored along the bottom edge */}
      <div className="relative z-0 mt-2 w-full select-none overflow-hidden sm:mt-0">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-[#F0F0EF] to-transparent"
        />
        <Image
          src="/footer-skyline.jpg"
          alt=""
          width={1344}
          height={756}
          sizes="100vw"
          className="block h-[280px] w-full object-cover object-bottom brightness-[1.065] contrast-[1.06] mix-blend-multiply sm:h-[380px] md:h-[460px] lg:h-[520px]"
        />
      </div>
    </footer>
  );
}
