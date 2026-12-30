"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";

type Item = { id: string; number: string; title: string };
type Group = { group: string; items: Item[] };

export default function DocsSidebar({ groups }: { groups: Group[] }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("");
  const ids = useMemo(() => groups.flatMap((g) => g.items.map((i) => i.id)), [groups]);

  useEffect(() => {
    const targets = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-25% 0px -65% 0px" },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);

  const q = query.trim().toLowerCase();
  const filtered = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !q || i.title.toLowerCase().includes(q)) }))
    .filter((g) => g.items.length > 0);

  return (
    <nav aria-label="Documentation sections" className="flex flex-col gap-6">
      <label className="relative block">
        <span className="sr-only">Search sections</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#788081] dark:text-[#8E989A]"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              setQuery("");
            }
          }}
          placeholder="Search sections"
          className="w-full rounded-[10px] border border-black/[0.08] bg-white/80 py-2 pl-9 pr-3 text-[13px] text-[#1D2425] placeholder:text-[#788081] transition-colors focus:border-[#22292A]/40 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#21282A] dark:text-[#F0F0EF] dark:placeholder:text-[#8E989A] dark:focus:border-white/[0.28] dark:focus:bg-[#262E30]"
        />
      </label>

      {filtered.map((g) => (
        <div key={g.group}>
          <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-[0.12em] text-[#7D8586] dark:text-[#8E989A]">
            {g.group}
          </p>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {g.items.map((item) => {
              const isActive = active === item.id;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={isActive ? "location" : undefined}
                    className={`relative flex items-baseline gap-3 rounded-md px-3 py-1.5 text-[13px] transition-colors ${
                      isActive
                        ? "bg-black/[0.05] font-medium text-[#1D2425] dark:bg-white/[0.08] dark:text-white"
                        : "text-[#555E60] hover:bg-black/[0.03] hover:text-[#1D2425] dark:text-[#AAB3B4] dark:hover:bg-white/[0.04] dark:hover:text-white"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-[#22292A] dark:bg-[#E5B7D5]"
                      />
                    )}
                    <span
                      className={`text-[11px] tabular-nums ${
                        isActive ? "text-[#1D2425] dark:text-[#E5B7D5]" : "text-[#8A9293] dark:text-[#7E898B]"
                      }`}
                    >
                      {item.number}
                    </span>
                    <span>{item.title}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {filtered.length === 0 && (
        <p className="px-3 text-[13px] text-[#6E7778] dark:text-[#8E989A]">No sections match “{query}”.</p>
      )}
    </nav>
  );
}
