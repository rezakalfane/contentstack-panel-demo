import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssistantPageConfig } from "@/components/assistant/AssistantPageConfig";
import { InspectorStateScript } from "@/components/InspectorStateScript";
import { LyticsResourceView } from "@/components/LyticsTracker";
import { lyticsAccountId } from "@/lib/lytics";
import { Chip, cslp } from "@/components/ui";
import { getPath, listEvents } from "@/lib/content";
import { t } from "@/lib/i18n";
import { isLocale } from "@/lib/locales";
import { previewParams } from "@/lib/request";
import { EventCard } from "@/components/Blocks";

export async function generateMetadata({ params }: PageProps<"/[locale]/paths/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const path = await getPath(slug, locale);
  return { title: path?.title, description: path?.seo?.ai_summary ?? path?.summary };
}

export default async function PathPage({ params, searchParams }: PageProps<"/[locale]/paths/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const path = await getPath(slug, locale, previewParams(sp));
  const lyticsId = lyticsAccountId(typeof sp.live_preview === "string");
  if (!path) notFound();
  const d = t(locale);
  const expert = path.expert?.[0];
  const nextEvent = (await listEvents(locale)).find((e) => e.format === "build_day");
  const total = path.modules?.reduce((s, m) => s + (m.minutes ?? 0), 0) ?? 0;

  return (
    <>
      <InspectorStateScript />
      <AssistantPageConfig locale={locale} pathname={`/${locale}/paths/${slug}`} />
      {lyticsId && <LyticsResourceView accountId={lyticsId} type="learning_path" category={path.role ?? "general"} id={path.slug ?? slug} locale={locale} />}
      <div className="bg-ink text-paper">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <Link href={`/${locale}#paths`} className="text-sm text-ameth-light hover:underline">← {d.backHome}</Link>
          <div className="mt-6 flex flex-wrap gap-2">
            <Chip tone="mint">{d.role[path.role]}</Chip>
            {path.level && <Chip tone="ameth">{d.level[path.level as keyof typeof d.level]}</Chip>}
            <Chip tone="sky">{path.duration_hours} {d.hours}</Chip>
          </div>
          <h1 className="display mt-4 text-5xl sm:text-7xl" {...cslp(path, "title")}>{path.title}</h1>
          <p className="mt-4 max-w-2xl text-lg text-paper/80" {...cslp(path, "summary")}>{path.summary}</p>
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[2fr_1fr]">
        <section>
          <h2 className="display text-4xl">{d.modules}</h2>
          <ol className="mt-6 space-y-3">
            {path.modules?.map((m, i) => (
              <li key={i} className="flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-line">
                <span className="display flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ameth-subtle text-xl text-ameth-shade">{i + 1}</span>
                <span className="flex-1 font-medium" {...cslp(m, "title")}>{m.title}</span>
                <Chip tone={m.kind === "lab" ? "mint" : m.kind === "quiz" ? "sky" : "ameth"}>{d.kind[m.kind]}</Chip>
                <span className="w-16 text-right text-sm text-cement">{m.minutes} {d.minutes}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-right text-sm text-cement">{Math.round(total / 6) / 10} {d.hours}</p>
        </section>
        <aside className="space-y-4">
          <div className="rounded-2xl bg-ameth p-6">
            <p className="text-xs font-semibold uppercase tracking-widest">{d.outcome}</p>
            <p className="display mt-2 text-3xl" {...cslp(path, "outcome")}>{path.outcome}</p>
          </div>
          {path.certification && (
            <div className="rounded-2xl bg-white p-6 ring-1 ring-line">
              <p className="text-xs font-semibold uppercase tracking-widest text-cement">{d.certification}</p>
              <p className="mt-2 text-lg font-semibold">{path.certification}</p>
            </div>
          )}
          {expert && (
            <div className="rounded-2xl bg-white p-6 ring-1 ring-line">
              <p className="text-xs font-semibold uppercase tracking-widest text-cement">{d.expert}</p>
              <p className="mt-2 text-lg font-semibold">{expert.title}</p>
              <p className="text-sm text-cement">{expert.role} · {expert.location}</p>
              <p className="mt-2 text-sm">{expert.bio}</p>
            </div>
          )}
          {nextEvent && <EventCard event={nextEvent} locale={locale} />}
        </aside>
      </div>
    </>
  );
}
