import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssistantPageConfig } from "@/components/assistant/AssistantPageConfig";
import { InspectorStateScript } from "@/components/InspectorStateScript";
import { LyticsResourceView } from "@/components/LyticsTracker";
import { lyticsAccountId } from "@/lib/lytics";
import { Chip, cslp } from "@/components/ui";
import { getEvent } from "@/lib/content";
import { formatDate, t } from "@/lib/i18n";
import { isLocale } from "@/lib/locales";
import { previewParams } from "@/lib/request";

export async function generateMetadata({ params }: PageProps<"/[locale]/events/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const event = await getEvent(slug, locale);
  return { title: event?.title, description: event?.seo?.ai_summary ?? event?.summary };
}

export default async function EventPage({ params, searchParams }: PageProps<"/[locale]/events/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const event = await getEvent(slug, locale, previewParams(sp));
  const lyticsId = lyticsAccountId(typeof sp.live_preview === "string");
  if (!event) notFound();
  const d = t(locale);
  const host = event.host?.[0];

  return (
    <>
      <InspectorStateScript />
      <AssistantPageConfig locale={locale} pathname={`/${locale}/events/${slug}`} />
      {lyticsId && <LyticsResourceView accountId={lyticsId} type="event" category={"developer"} id={event.slug ?? slug} locale={locale} />}
      <div className="bg-ameth-dark text-paper">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <Link href={`/${locale}#events`} className="text-sm text-ameth-light hover:underline">← {d.backHome}</Link>
          <div className="mt-6 flex flex-wrap gap-2">
            <Chip tone="mint">{d.format[event.format]}</Chip>
            <Chip tone="sky">{event.language?.toUpperCase()}</Chip>
            {event.capacity ? <Chip tone="ameth">{event.capacity} {d.seats}</Chip> : null}
          </div>
          <h1 className="display mt-4 text-5xl sm:text-7xl" {...cslp(event, "title")}>{event.title}</h1>
          <p className="mt-3 text-lg text-ameth-light">{formatDate(event.starts_at, locale)} · {event.city}</p>
          <p className="mt-4 max-w-2xl text-lg text-paper/80" {...cslp(event, "summary")}>{event.summary}</p>
          <button type="button" disabled className="mt-8 rounded-full bg-ameth px-6 py-3 text-sm font-semibold text-ink opacity-90">{d.register}</button>
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[2fr_1fr]">
        <section>
          <h2 className="display text-4xl">{d.agenda}</h2>
          <ol className="mt-6 divide-y divide-line rounded-2xl bg-white ring-1 ring-line">
            {event.agenda?.map((a, i) => (
              <li key={i} className="flex gap-6 p-4">
                <span className="w-14 shrink-0 font-semibold text-ameth-shade">{a.time}</span>
                <span {...cslp(a, "title")}>{a.title}</span>
              </li>
            ))}
          </ol>
        </section>
        {host && (
          <aside className="h-fit rounded-2xl bg-white p-6 ring-1 ring-line">
            <p className="text-xs font-semibold uppercase tracking-widest text-cement">{d.host}</p>
            <p className="mt-2 text-lg font-semibold">{host.title}</p>
            <p className="text-sm text-cement">{host.role} · {host.location}</p>
            <p className="mt-2 text-sm">{host.bio}</p>
          </aside>
        )}
      </div>
    </>
  );
}
