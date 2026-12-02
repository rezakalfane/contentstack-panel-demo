"use client";

import { bucket, uiStrings, type Locale, type StorefrontData } from "@storefront/core";
import { BRAND_AUDIENCES, personalizeHome, type PzState } from "@storefront/core/src/personalization";
import { AffinityBand, CollectionTiles, Hero, ProductGrid, Showcase, StoryFeature } from "@/components/Blocks";
import { StudioBanner } from "@/components/StudioBanner";
import { useTimeTravel } from "@/components/TimeTravel";

function fmtShort(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(iso));
}

function sameBlock(a: unknown, b: unknown) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export function HomeView({
  baseData,
  locale,
  pzState,
}: {
  baseData: StorefrontData;
  locale: Locale;
  pzState: PzState;
}) {
  const { data: summit, changeOf, showDiff } = useTimeTravel(baseData);
  const page = bucket(summit, locale, "page")[0];
  const basePage = bucket(baseData, locale, "page")[0];
  if (!page) return null;

  const collections = bucket(summit, locale, "collection");
  const products = bucket(summit, locale, "product");
  const baseProducts = bucket(baseData, locale, "product");
  const stories = bucket(summit, locale, "story");
  const strings = uiStrings(summit, locale);

  const blocks: Record<string, any> = Object.assign({}, ...(page.components ?? []));
  const baseBlocks: Record<string, any> = Object.assign({}, ...(basePage?.components ?? []));

  const featured = products.slice(0, 4);
  const ph = personalizeHome({
    data: summit,
    locale,
    hero: blocks.hero,
    products,
    defaultFeatured: featured,
    state: pzState,
  });

  const featuredStory = stories.find((s) => s.slug === blocks.story_feature?.story?.slug) ?? stories[0];
  const moreStories = stories.filter((s) => s.slug && s.slug !== featuredStory?.slug);

  const audienceName = ph.personalized
    ? BRAND_AUDIENCES.summit?.find((a) => a.key === pzState.audience)?.name ?? pzState.audience
    : null;

  const pageChange = changeOf(locale, "page", page.slug ?? page.uid);
  const heroChanged = showDiff && ((!!pageChange && !sameBlock(blocks.hero, baseBlocks.hero)) || Boolean(audienceName));
  const heroBadge = audienceName
    ? `Personalize · ${audienceName}`
    : pageChange
      ? `Updated · ${pageChange.releaseName} (${fmtShort(pageChange.scheduledAt)})`
      : null;
  const bannerChanged = showDiff && !!pageChange && !sameBlock(blocks.affinity_banner, baseBlocks.affinity_banner);
  const gridHeadingChanged =
    showDiff &&
    !!pageChange &&
    (blocks.product_grid?.kicker !== baseBlocks.product_grid?.kicker ||
      blocks.product_grid?.title !== baseBlocks.product_grid?.title);

  // Detect any featured product whose price or title changed in an active release
  const productPriceChanges = showDiff
    ? ph.featured
        .map((p) => {
          const bp = baseProducts.find((x) => x.slug === p.slug);
          const pc = changeOf(locale, "product", p.slug ?? p.uid);
          if (pc && bp && bp.price_amount !== p.price_amount) return pc;
          return null;
        })
        .filter(Boolean)
    : [];
  const gridMeta = productPriceChanges[0] ?? (gridHeadingChanged ? pageChange : null);
  const gridHighlight = Boolean(gridMeta || (showDiff && audienceName));
  const gridBadge = gridMeta
    ? `Updated · ${gridMeta.releaseName} (${fmtShort(gridMeta.scheduledAt)})`
    : showDiff && audienceName
      ? `Personalize · ${audienceName}`
      : null;

  return (
    <main>
      {blocks.hero && (
        <div className={heroChanged ? "tt-diff-ring" : undefined} style={{ position: "relative" }}>
          {heroChanged && heroBadge && <div className="tt-diff-tag">{heroBadge}</div>}
          <Hero block={ph.hero ?? blocks.hero} locale={locale} />
        </div>
      )}
      {blocks.affinity_banner && (
        <div style={{ padding: "0 0", position: "relative" }}>
          {bannerChanged && pageChange && (
            <div className="tt-diff-tag" style={{ top: -10, right: "calc(5% + 12px)" }}>
              Updated · {pageChange.releaseName} ({fmtShort(pageChange.scheduledAt)})
            </div>
          )}
          <div className={bannerChanged ? "tt-diff-ring" : undefined} style={{ borderRadius: 10 }}>
            <AffinityBand block={blocks.affinity_banner} />
          </div>
        </div>
      )}
      {blocks.collection_tiles && (
        <CollectionTiles block={blocks.collection_tiles} collections={collections} locale={locale} />
      )}
      {blocks.product_grid && (
        <div style={{ position: "relative" }} className={gridHighlight ? "tt-diff-ring" : undefined}>
          {gridHighlight && gridBadge && (
            <div className="tt-diff-tag" style={{ top: 76, right: "5%" }}>
              {gridBadge}
            </div>
          )}
          <ProductGrid block={blocks.product_grid} products={ph.featured} locale={locale} strings={strings} />
        </div>
      )}
      {blocks.story_feature && <StoryFeature story={featuredStory} locale={locale} />}
      {moreStories.map((story) => {
        const sc = changeOf(locale, "story", story.slug ?? story.uid);
        return (
          <div key={story.slug} style={{ position: "relative" }}>
            {showDiff && sc && (
              <div className="tt-diff-tag" style={{ top: 16, right: "calc(5% + 16px)" }}>
                {sc.kind === "added" ? "Added" : "Updated"} · {sc.releaseName} ({fmtShort(sc.scheduledAt)})
              </div>
            )}
            <StoryFeature story={story} locale={locale} />
          </div>
        );
      })}
      <StudioBanner locale={locale} />
      {blocks.platform_showcase && <Showcase block={blocks.platform_showcase} />}
    </main>
  );
}
