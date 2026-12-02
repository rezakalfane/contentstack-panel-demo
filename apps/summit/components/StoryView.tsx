"use client";

import Link from "next/link";
import { assetUrl, bucket, bySlug, href, uiStrings, cslp, type Locale, type StorefrontData } from "@storefront/core";
import { ProductCards } from "@/components/Blocks";
import { Markdown } from "@/app/[locale]/expedition-studio/Markdown";
import { useTimeTravel } from "@/components/TimeTravel";

export function StoryView({
  baseData,
  locale,
  slug,
}: {
  baseData: StorefrontData;
  locale: Locale;
  slug: string;
}) {
  const { data: summit, releases, changeOf, showDiff, jumpTo } = useTimeTravel(baseData);
  const story = bySlug(bucket(summit, locale, "story"), slug);

  if (!story) {
    // Check if this story exists in a future scheduled release so scrubbing backwards gives a helpful prompt
    const upcoming = releases.find((r) =>
      r.items.some((it) => it.contentType === "story" && it.entry?.slug === slug),
    );
    if (upcoming) {
      const when = new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(upcoming.scheduledMs));
      return (
        <main className="notice">
          <div className="eyebrow">Scheduled content</div>
          <h1 className="h2" style={{ marginTop: 10 }}>Not published yet at this date</h1>
          <p style={{ maxWidth: 520, margin: "0 auto 24px" }}>
            This story is scheduled for <strong>{when}</strong> in the{" "}
            <strong>{upcoming.name}</strong> release.
          </p>
          <button type="button" className="btn" onClick={() => jumpTo(upcoming.scheduledMs)}>
            Jump to {upcoming.name} →
          </button>
        </main>
      );
    }
    return (
      <main className="notice">
        <h1 className="h2">Story not found</h1>
        <Link className="btn" href={href(locale, "/")}>Back to SUMMIT</Link>
      </main>
    );
  }

  const img = assetUrl(story.cover?.image);
  const products = bucket(summit, locale, "product");
  const related = ((story.related_products ?? []) as { slug: string }[])
    .map((r) => bySlug(products, r.slug))
    .filter(Boolean) as any[];
  const ctaLabel =
    story.cta?.label ||
    (locale === "fr" ? "Voir l’équipement" : locale === "de" ? "Ausrüstung ansehen" : "Explore gear");
  const sc = changeOf(locale, "story", story.slug ?? story.uid);

  return (
    <main>
      <section className={`story${showDiff && sc ? " tt-diff-ring" : ""}`}>
        {showDiff && sc && (
          <div className="tt-diff-tag">
            {sc.kind === "added" ? "Added" : "Updated"} · {sc.releaseName}
          </div>
        )}
        {img && <img src={img} alt={story.cover?.alt ?? story.title} />}
        <div className="copy">
          <div className="eyebrow" style={{ color: "#c7d2ff" }} {...cslp(story, "kicker")}>
            {story.kicker}
          </div>
          <h1 className="h-hero" style={{ fontSize: "clamp(40px,6vw,84px)" }} {...cslp(story, "title")}>
            {story.title}
          </h1>
          <p style={{ fontSize: 18, maxWidth: 680 }} {...cslp(story, "summary")}>
            {story.summary}
          </p>
        </div>
      </section>
      <section style={{ padding: "48px 5%", maxWidth: 820, fontSize: 18, lineHeight: 1.65 }} {...cslp(story, "body")}>
        <Markdown text={story.body ?? ""} />
        <Link className="btn" href={href(locale, "/products")} style={{ marginTop: 22 }}>
          {ctaLabel}
        </Link>
      </section>
      {related.length > 0 && (
        <section style={{ padding: "24px 5% 64px" }}>
          <div className="eyebrow">
            {locale === "fr" ? "Équipement recommandé" : locale === "de" ? "Empfohlene Ausrüstung" : "Featured gear"}
          </div>
          <h2 className="h2" style={{ marginBottom: 20 }}>
            {locale === "fr" ? "Dans cet article" : locale === "de" ? "In dieser Geschichte" : "In this story"}
          </h2>
          <ProductCards products={related} locale={locale} strings={uiStrings(summit, locale)} />
        </section>
      )}
    </main>
  );
}
