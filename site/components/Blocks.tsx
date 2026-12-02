import Link from "next/link";
import { formatDate, t } from "@/lib/i18n";
import { localHref, type Locale } from "@/lib/locales";
import type { BehavioralSlot, Block, EventEntry, LearningPath, Playbook } from "@/lib/content/types";
import { Button, Chip, conversionAttr, cslp, Icon, Markdown, Section, SectionHead } from "./ui";

const ROLE_TONE: Record<string, "ameth" | "mint" | "sky" | "ink"> = { developer: "mint", seller: "sky", architect: "ameth", agent_builder: "ink" };

export function PathCard({ path, locale }: { path: LearningPath; locale: Locale }) {
  const d = t(locale);
  return (
    <Link href={localHref(locale, `/paths/${path.slug}`)} className="group flex flex-col rounded-2xl bg-white p-6 ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-ameth">
      <div className="flex items-center gap-2">
        <Chip tone={ROLE_TONE[path.role]}>{d.role[path.role]}</Chip>
        <span className="text-xs text-cement">{path.duration_hours} {d.hours} · {path.level ? d.level[path.level as keyof typeof d.level] : ""}</span>
      </div>
      <h3 className="display mt-4 text-3xl" {...cslp(path, "title")}>{path.title}</h3>
      <p className="mt-2 flex-1 text-sm text-ink/80" {...cslp(path, "summary")}>{path.summary}</p>
      <span className="mt-5 text-sm font-semibold text-ameth-shade group-hover:underline">{d.viewPath} →</span>
    </Link>
  );
}

export function EventCard({ event, locale }: { event: EventEntry; locale: Locale }) {
  const d = t(locale);
  const dark = event.format === "build_day";
  return (
    <Link href={localHref(locale, `/events/${event.slug}`)}
      className={`flex flex-col rounded-2xl p-6 transition hover:-translate-y-0.5 ${dark ? "bg-ink text-paper" : "bg-white ring-1 ring-line"}`}>
      <div className="flex items-center justify-between gap-2">
        <Chip tone={dark ? "mint" : "ameth"}>{d.format[event.format]}</Chip>
        <span className={`text-xs ${dark ? "text-ameth-light" : "text-cement"}`}>{event.language?.toUpperCase()}</span>
      </div>
      <p className={`mt-6 text-sm ${dark ? "text-ameth-light" : "text-ameth-shade"}`}>{formatDate(event.starts_at, locale)} · {event.city}</p>
      <h3 className="display mt-1 text-3xl" {...cslp(event, "title")}>{event.title}</h3>
      <p className={`mt-2 flex-1 text-sm ${dark ? "text-paper/80" : "text-ink/80"}`} {...cslp(event, "summary")}>{event.summary}</p>
      <span className="mt-5 text-sm font-semibold">{d.viewEvent} →</span>
    </Link>
  );
}

export function PlaybookCard({ playbook }: { playbook: Playbook }) {
  const industry = playbook.taxonomies?.find((x) => x.taxonomy_uid === "industries")?.term_uid?.replace("_", " ");
  return (
    <article className="flex flex-col rounded-2xl bg-white p-6 ring-1 ring-line">
      <div className="flex flex-wrap gap-2">
        {industry && <Chip tone="sky">{industry}</Chip>}
        {playbook.deal_stage && <Chip>{playbook.deal_stage}</Chip>}
      </div>
      <h3 className="display mt-4 text-3xl" {...cslp(playbook, "title")}>{playbook.title}</h3>
      <p className="mt-2 text-sm text-ink/80" {...cslp(playbook, "summary")}>{playbook.summary}</p>
      <Markdown text={playbook.body} className="mt-4 border-t border-line pt-4 text-sm text-ink/80" />
    </article>
  );
}

function Orbit() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      <circle cx="200" cy="200" r="170" fill="none" stroke="#30283c" strokeWidth="1.5" />
      <circle cx="200" cy="200" r="118" fill="none" stroke="#30283c" strokeWidth="1.5" />
      <circle cx="200" cy="200" r="66" fill="#ac75ff" />
      <circle cx="200" cy="30" r="16" fill="#b0f7ba" />
      <circle cx="318" cy="200" r="12" fill="#899cfa" />
      <circle cx="80" cy="282" r="10" fill="#d2b7f9" />
      <circle cx="320" cy="320" r="7" fill="#b0f7ba" />
      <text x="200" y="208" textAnchor="middle" fontSize="22" fill="#1a1919" fontFamily="var(--font-inter)">EMEA</text>
    </svg>
  );
}

export function Blocks({ blocks, locale }: { blocks?: Block[]; locale: Locale }) {
  const d = t(locale);
  return (
    <>
      {(blocks ?? []).map((block, i) => {
        if ("hero" in block) {
          const b = block.hero;
          return (
            <div key={i} className="hero-gradient bg-ink text-paper" data-pz-slot="page.hero">
              <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 md:grid-cols-[1.4fr_1fr]">
                <div>
                  {b.eyebrow && <p className="text-sm font-semibold uppercase tracking-widest text-ameth-light" {...cslp(b, "eyebrow")}>{b.eyebrow}</p>}
                  <h1 className="display mt-4 text-5xl sm:text-7xl" {...cslp(b, "heading")}>{b.heading}</h1>
                  {b.subheading && <p className="mt-6 max-w-2xl text-lg text-paper/80" {...cslp(b, "subheading")}>{b.subheading}</p>}
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Button cta={b.primary_cta} locale={locale} dark />
                    <Button cta={b.secondary_cta && { style: "secondary", ...b.secondary_cta }} locale={locale} dark />
                  </div>
                </div>
                {b.visual !== "none" && (
                  <div className="mx-auto hidden aspect-square w-full max-w-sm md:block">
                    {b.visual === "grid" ? (
                      <div className="grid h-full grid-cols-3 gap-3">
                        {["bg-ameth", "bg-ameth-dark", "bg-mint", "bg-ameth-dark", "bg-sky", "bg-ameth-dark", "bg-ameth-light", "bg-ameth-dark", "bg-ameth"].map((c, j) => (
                          <div key={j} className={`rounded-2xl ${c}`} />
                        ))}
                      </div>
                    ) : <Orbit />}
                  </div>
                )}
              </div>
            </div>
          );
        }
        if ("feature_grid" in block) {
          const b = block.feature_grid;
          return (
            <Section key={i}>
              <SectionHead heading={b.heading} intro={b.intro} tags={b} />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {b.items?.map((item, j) => (
                  <div key={j} className="rounded-2xl bg-white p-6 ring-1 ring-line">
                    <span className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${["bg-ameth", "bg-sky", "bg-mint", "bg-ameth-light"][j % 4]}`}>
                      <Icon name={item.icon} className="h-5 w-5" />
                    </span>
                    <h3 className="mt-5 text-lg font-semibold" {...cslp(item, "title")}>{item.title}</h3>
                    <p className="mt-2 text-sm text-ink/75" {...cslp(item, "text")}>{item.text}</p>
                  </div>
                ))}
              </div>
            </Section>
          );
        }
        if ("path_list" in block) {
          const b = block.path_list;
          return (
            <Section key={i} id="paths">
              <SectionHead heading={b.heading} intro={b.intro} tags={b} />
              <div className="grid gap-4 sm:grid-cols-2">
                {b.paths?.map((p) => <PathCard key={p.uid} path={p} locale={locale} />)}
              </div>
            </Section>
          );
        }
        if ("event_list" in block) {
          const b = block.event_list;
          return (
            <div key={i} className="bg-ameth-subtle">
              <Section id="events">
                <SectionHead heading={b.heading} intro={b.intro} tags={b} />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {b.events?.map((e) => <EventCard key={e.uid} event={e} locale={locale} />)}
                </div>
              </Section>
            </div>
          );
        }
        if ("playbook_list" in block) {
          const b = block.playbook_list;
          return (
            <Section key={i} id="playbooks">
              <SectionHead heading={b.heading} intro={b.intro} tags={b} />
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {b.playbooks?.map((p) => <PlaybookCard key={p.uid} playbook={p} />)}
              </div>
            </Section>
          );
        }
        if ("tier_compare" in block) {
          const b = block.tier_compare;
          return (
            <Section key={i} id="tiers">
              <SectionHead heading={b.heading} tags={b} />
              <div className="grid gap-4 md:grid-cols-3">
                {b.tiers?.map((tier, j) => (
                  <div key={tier.uid} className={`rounded-2xl p-6 ${j === 2 ? "bg-ameth-dark text-paper" : "bg-white ring-1 ring-line"}`}>
                    <h3 className="display text-4xl" {...cslp(tier, "title")}>{tier.title}</h3>
                    <p className={`mt-2 text-sm ${j === 2 ? "text-paper/80" : "text-ink/75"}`}>{tier.summary}</p>
                    <p className={`mt-5 text-xs font-semibold uppercase tracking-widest ${j === 2 ? "text-ameth-light" : "text-cement"}`}>{d.requirements}</p>
                    <ul className="mt-2 space-y-1 text-sm">{tier.requirements?.map((r, k) => <li key={k}>· {r.text}</li>)}</ul>
                    <p className={`mt-5 text-xs font-semibold uppercase tracking-widest ${j === 2 ? "text-ameth-light" : "text-cement"}`}>{d.benefits}</p>
                    <ul className="mt-2 space-y-1 text-sm">{tier.benefits?.map((r, k) => <li key={k}>· {r.text}</li>)}</ul>
                  </div>
                ))}
              </div>
            </Section>
          );
        }
        if ("text" in block) {
          const b = block.text;
          return (
            <Section key={i}>
              <SectionHead heading={b.heading} tags={b} />
              <Markdown text={b.body} className="max-w-3xl text-lg" />
            </Section>
          );
        }
        if ("faq_list" in block) {
          const b = block.faq_list;
          return (
            <Section key={i} id="faq">
              <SectionHead heading={b.heading} tags={b} />
              <div className="divide-y divide-line rounded-2xl bg-white ring-1 ring-line">
                {b.faqs?.map((f) => (
                  <details key={f.uid} className="group p-6">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold" {...cslp(f, "title")}>
                      {f.title}<span className="text-ameth-shade transition group-open:rotate-45">+</span>
                    </summary>
                    <Markdown text={f.answer} className="mt-3 text-ink/80" />
                  </details>
                ))}
              </div>
            </Section>
          );
        }
        if ("cta_banner" in block) {
          const b = block.cta_banner;
          return (
            <Section key={i}>
              <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ameth p-10 md:flex-row md:items-center">
                <div>
                  <h2 className="display text-4xl sm:text-5xl" {...cslp(b, "heading")}>{b.heading}</h2>
                  {b.text && <p className="mt-2 text-ink/80" {...cslp(b, "text")}>{b.text}</p>}
                </div>
                <Link href={localHref(locale, b.cta?.href)} {...conversionAttr(b.cta?.href)} className="rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper hover:bg-ameth-dark">
                  {b.cta?.label} →
                </Link>
              </div>
            </Section>
          );
        }
        return null;
      })}
    </>
  );
}

/** Lytics-personalized slot under the hero (data-pz-slot marks it for tests and analytics). */
export function BehavioralSlotBlock({ slot, locale }: { slot: BehavioralSlot | null; locale: Locale }) {
  if (!slot?.heading) return null;
  return (
    <div className="border-b border-line bg-paper" data-pz-slot="behavioral_slot">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center">
        <div>
          {slot.eyebrow && <p className="text-xs font-semibold uppercase tracking-widest text-ameth-dark" {...cslp(slot, "eyebrow")}>{slot.eyebrow}</p>}
          <h2 className="display mt-1 text-3xl" {...cslp(slot, "heading")}>{slot.heading}</h2>
          {slot.text && <p className="mt-1 max-w-3xl text-sm text-ink/75" {...cslp(slot, "text")}>{slot.text}</p>}
        </div>
        <Button cta={slot.cta} locale={locale} />
      </div>
    </div>
  );
}
