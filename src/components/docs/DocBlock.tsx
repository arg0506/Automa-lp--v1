import { AlertTriangle, Ban, Code2, Info, Lightbulb, ShieldAlert, Tag, Target } from "lucide-react";
import type { Block } from "@/content/docs";
import Diagram from "@/components/docs/Diagrams";

const statusStyles: Record<string, string> = {
  Production:
    "border-[#5D948A]/35 bg-[#5D948A]/12 text-[#2E5E56] dark:border-[#78B6AB]/35 dark:bg-[#78B6AB]/15 dark:text-[#AEE0D6]",
  "Test environments":
    "border-[#A67CA1]/35 bg-[#A67CA1]/12 text-[#6B4667] dark:border-[#D895C3]/35 dark:bg-[#D895C3]/15 dark:text-[#EFC8E2]",
  "In development":
    "border-[#6F82B8]/35 bg-[#6F82B8]/12 text-[#3F4F7D] dark:border-[#8FA4DC]/35 dark:bg-[#8FA4DC]/15 dark:text-[#C5D3F4]",
  Planned:
    "border-black/[0.12] bg-black/[0.04] text-[#4E5657] dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-[#C8CFD0]",
};

export function StatusPill({
  status,
  tone = "light",
}: {
  status: string;
  tone?: "light" | "dark";
}) {
  const darkStyles: Record<string, string> = {
    Production: "border-[#78B6AB]/35 bg-[#78B6AB]/15 text-[#AEE0D6]",
    "Test environments": "border-[#D895C3]/35 bg-[#D895C3]/15 text-[#EFC8E2]",
    "In development": "border-[#8FA4DC]/35 bg-[#8FA4DC]/15 text-[#C5D3F4]",
    Planned: "border-white/[0.14] bg-white/[0.06] text-[#C8CFD0]",
  };
  const palette = tone === "dark" ? darkStyles : statusStyles;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-[0.02em] ${
        palette[status] ?? palette.Planned
      }`}
    >
      {status}
    </span>
  );
}

function CalloutIcon({ label }: { label: string }) {
  const cls = "h-4 w-4";
  if (/fail/i.test(label)) return <ShieldAlert className={cls} aria-hidden="true" />;
  if (/important|reporting/i.test(label)) return <AlertTriangle className={cls} aria-hidden="true" />;
  if (/do not/i.test(label)) return <Ban className={cls} aria-hidden="true" />;
  if (/working api/i.test(label)) return <Code2 className={cls} aria-hidden="true" />;
  if (/illustrative|advice/i.test(label)) return <Lightbulb className={cls} aria-hidden="true" />;
  if (/core rule|challenge/i.test(label)) return <Target className={cls} aria-hidden="true" />;
  if (/status/i.test(label)) return <Tag className={cls} aria-hidden="true" />;
  return <Info className={cls} aria-hidden="true" />;
}

function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={i} className="font-semibold text-[#1D2425] dark:text-[#F0F0EF]">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={i}
              className="rounded border border-black/[0.08] bg-black/[0.045] px-1.5 py-px font-mono text-[0.85em] text-[#1D2425] dark:border-white/[0.12] dark:bg-white/[0.08] dark:text-[#F0F0EF]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return part;
      })}
    </>
  );
}

export default function DocBlock({ block }: { block: Block }) {
  switch (block.type) {
    case "p":
      return (
        <p className="text-[15px] leading-[1.8] text-[#4E5657] dark:text-[#B8C0C1]">
          <Rich text={block.text} />
        </p>
      );

    case "h3":
      return (
        <h3 className="mt-8 flex items-center gap-3 font-serif text-[22px] font-normal tracking-[-0.015em] text-[#1D2425] first:mt-0 dark:text-[#F0F0EF]">
          <span aria-hidden="true" className="h-px w-5 bg-[#22292A]/40 dark:bg-white/35" />
          {block.text}
        </h3>
      );

    case "list":
      return (
        <ul className="flex list-none flex-col gap-2.5 p-0 text-[15px] leading-[1.7] text-[#4E5657] dark:text-[#B8C0C1]">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3">
              <span
                aria-hidden="true"
                className="mt-[0.72em] h-1.5 w-1.5 shrink-0 rounded-full bg-[#22292A]/45 dark:bg-[#E5B7D5]/65"
              />
              <span>
                <Rich text={item} />
              </span>
            </li>
          ))}
        </ul>
      );

    case "olist":
      return (
        <ol className="flex list-none flex-col gap-3 p-0 text-[15px] leading-[1.7] text-[#4E5657] dark:text-[#B8C0C1]">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-4">
              <span className="w-7 shrink-0 pt-0.5 text-[12px] font-medium tabular-nums text-[#788081] dark:text-[#8E989A]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>
                <Rich text={item} />
              </span>
            </li>
          ))}
        </ol>
      );

    case "defs":
      return (
        <dl className="divide-y divide-black/[0.06] overflow-hidden rounded-[14px] border border-black/[0.07] bg-white/75 dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-[#21282A]">
          {block.items.map((item) => (
            <div
              key={item.term}
              className="grid gap-1.5 px-5 py-4 transition-colors hover:bg-white dark:hover:bg-[#262E30] sm:grid-cols-[210px_minmax(0,1fr)] sm:gap-6"
            >
              <dt className="text-sm font-medium text-[#1D2425] dark:text-[#F0F0EF]">{item.term}</dt>
              <dd className="text-sm leading-[1.7] text-[#4E5657] dark:text-[#B8C0C1]">
                <Rich text={item.text} />
              </dd>
            </div>
          ))}
        </dl>
      );

    case "table":
      return (
        <div className="overflow-x-auto rounded-[14px] border border-black/[0.07] bg-white/75 dark:border-white/[0.08] dark:bg-[#21282A]">
          <table className="w-full min-w-[460px] border-collapse text-left text-sm">
            <thead className="bg-black/[0.025] text-[11px] font-medium uppercase tracking-[0.12em] text-[#6E7778] dark:bg-white/[0.04] dark:text-[#8E989A]">
              <tr>
                {block.head.map((h) => (
                  <th key={h} scope="col" className="px-5 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr
                  key={row[0]}
                  className="border-t border-black/[0.06] align-top transition-colors hover:bg-white dark:border-white/[0.06] dark:hover:bg-[#262E30]"
                >
                  {row.map((cell, i) => (
                    <td
                      key={`${row[0]}-${i}`}
                      className={`px-5 py-3 leading-relaxed ${
                        i === 0 ? "font-medium text-[#1D2425] dark:text-[#F0F0EF]" : "text-[#4E5657] dark:text-[#B8C0C1]"
                      }`}
                    >
                      <Rich text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "code":
      return (
        <div className="overflow-hidden rounded-[14px] border border-white/[0.06] bg-[#22292A] shadow-[0_18px_40px_-20px_rgba(24,33,34,0.45)] dark:border-white/[0.1] dark:bg-[#111516]">
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-4 py-2.5">
            <span className="h-2 w-2 rounded-full bg-white/[0.16]" />
            <span className="h-2 w-2 rounded-full bg-white/[0.16]" />
            <span className="h-2 w-2 rounded-full bg-white/[0.16]" />
            <span className="ml-2 text-[11px] uppercase tracking-[0.1em] text-[#98A2A4]">
              {block.lang}
            </span>
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-[1.75] text-[#E6EBEB]">
            <code>{block.text}</code>
          </pre>
        </div>
      );

    case "note":
      return (
        <div className="rounded-[14px] border border-black/[0.08] bg-[#E8E8E6] p-5 dark:border-white/[0.1] dark:bg-[#21282A] sm:p-6">
          <div className="flex gap-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#22292A] text-[#F0F0EF] dark:bg-[#F0F0EF] dark:text-[#171C1D]">
              <CalloutIcon label={block.label} />
            </span>
            <div>
              <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#555E60] dark:text-[#8E989A]">
                {block.label}
              </p>
              <p className="text-[14.5px] leading-[1.7] text-[#353D3E] dark:text-[#D2D9DA]">
                <Rich text={block.text} />
              </p>
            </div>
          </div>
        </div>
      );

    case "diagram":
      return (
        <figure className="scroll-rise my-2">
          <Diagram name={block.name} />
          <figcaption className="mt-3 flex items-start gap-2 px-1 text-[13px] leading-relaxed text-[#6E7778] dark:text-[#8E989A]">
            <span className="mt-[0.65em] h-px w-4 shrink-0 bg-[#22292A]/35 dark:bg-white/30" aria-hidden="true" />
            <span>{block.caption}</span>
          </figcaption>
        </figure>
      );
  }
}
