import Link from "next/link";
import type { ReactNode } from "react";
import { localHref, type Locale } from "@/lib/locales";
import type { Cta, Tags } from "@/lib/content/types";

/** Live Preview edit tag for a field (empty object in fixtures mode). */
export function cslp(obj: { $?: Tags } | undefined, field: string): Record<string, string> {
  return (obj?.$?.[field] as Record<string, string> | undefined) ?? {};
}

const BUTTON = {
  primary: "bg-ameth text-ink hover:bg-ameth-light",
  secondary: "border border-current hover:bg-white/10",
  ghost: "underline underline-offset-4",
};

export function Button({ cta, locale, dark = false }: { cta?: Cta; locale: Locale; dark?: boolean }) {
  if (!cta?.label) return null;
  const style = cta.style ?? "primary";
  const tone = style === "secondary" && !dark ? "hover:bg-ink/5" : "";
  return (
    <Link href={localHref(locale, cta.href)} {...cslp(cta, "label")}
      className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${BUTTON[style]} ${tone}`}>
      {cta.label}
      <span aria-hidden>→</span>
    </Link>
  );
}

export function Section({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 ${className}`}>{children}</section>
  );
}

export function SectionHead({ heading, intro, tags }: { heading?: string; intro?: string; tags?: { $?: Tags } }) {
  return (
    <div className="mb-10 max-w-3xl">
      {heading && <h2 className="display text-4xl sm:text-5xl" {...cslp(tags, "heading")}>{heading}</h2>}
      {intro && <p className="mt-3 text-lg text-cement" {...cslp(tags, "intro")}>{intro}</p>}
    </div>
  );
}

export function Chip({ children, tone = "ameth" }: { children: ReactNode; tone?: "ameth" | "mint" | "sky" | "ink" }) {
  const tones = { ameth: "bg-ameth-subtle text-ameth-shade", mint: "bg-mint text-ink", sky: "bg-sky/30 text-ink", ink: "bg-ink text-paper" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** Minimal markdown: paragraphs and **bold**. Content is rendered as text, never as HTML. */
export function Markdown({ text, className = "" }: { text?: string; className?: string }) {
  if (!text) return null;
  return (
    <div className={`prose-md ${className}`}>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>
          {para.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith("**") && part.endsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : <span key={j}>{part}</span>,
          )}
        </p>
      ))}
    </div>
  );
}

const ICONS: Record<string, string> = {
  rocket: "M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3-1 6-1 6-1s0 3-1 6l-6 6-5-5 6-6zM9 10l-4 1-2 3 4 1M14 15l-1 4-3 2-1-4",
  badge: "M12 3l2.5 2 3.2-.3.7 3.1 2.6 1.9-1.4 2.9 1.4 2.9-2.6 1.9-.7 3.1-3.2-.3L12 21l-2.5-2-3.2.3-.7-3.1L3 14.3l1.4-2.9L3 8.5l2.6-1.9.7-3.1 3.2.3L12 3zM9 12l2 2 4-4",
  people: "M16 20v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 20v-1a4 4 0 00-3-3.9M16 4.1a3.5 3.5 0 010 6.8",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  code: "M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14",
};

export function Icon({ name, className = "h-6 w-6" }: { name?: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICONS[name ?? "spark"] ?? ICONS.spark} />
    </svg>
  );
}

/** Personalize conversion marker: only genuine "join a Build Day" CTAs (links to a Build Day event page). */
export function conversionAttr(href: string | undefined): Record<string, string> {
  return href && /\/events\/build-day-/.test(href) ? { "data-pz-conversion": "join_build_day" } : {};
}
