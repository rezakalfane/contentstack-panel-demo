// Deterministic 0-AI Cross-Brand × Locale Parity & Drift Radar engine.
// Audits live Contentstack data across SUMMIT · MAISON · VOLT × EN / FR / DE for:
//   1. Localization & Copy Drift (untranslated EN copy, stripped FR/DE accents, DE/FR string expansion risk)
//   2. Editorial & Brand Voice (banned buzzwords, exclamation marks, missing Sources citations)
//   3. Media & DAM Completeness (missing images, missing alt text, local /presentation/ fallbacks vs DAM)
//   4. Workflow & Release Conflicts (unapproved workflow stages, cross-release homepage overlaps)
//
// Each finding carries a DOM target locator so site-heatmap.ts can project a real thermal heatmap directly
// onto the live rendered storefront.

import {
  assetUrl,
  bucket,
  CS_LOCALE,
  LOCALES,
  type Entry,
  type Locale,
  type StorefrontData,
} from "@storefront/core";
import {
  applyTimelineReleases,
  auditReleases,
  type BrandId,
  type BrandMeta,
  type TimelineRelease,
} from "./timeline-types.ts";

export type IssueSeverity = "blocker" | "warning" | "advisory";
export type IssueCategory = "localization" | "brand-check" | "media" | "workflow" | "layout";
export type ThermalBand = "cold" | "mild" | "warm" | "hot";

export type HotspotTarget = {
  section: "hero" | "affinity" | "collections" | "products" | "story" | "showcase" | "page";
  slug?: string;
  contentType?: string;
  entryUid?: string;
  matchText?: string;
  imgSrc?: string;
};

export type RadarIssue = {
  id: string;
  brand: BrandId;
  locale: Locale;
  severity: IssueSeverity;
  /** Thermal heat weight (0.35 advisory · 0.65 warning · 1.0 blocker) */
  weight: number;
  category: IssueCategory;
  title: string;
  detail: string;
  target: HotspotTarget;
  /** Optional Contentstack entry edit URL */
  fixHref?: string;
  /** True when discovered live from rendered iframe DOM geometry */
  fromDom?: boolean;
};

export type MarketCellAudit = {
  brand: BrandId;
  brandLabel: string;
  brandAccent: string;
  stackKey: string;
  locale: Locale;
  score: number; // 0..100 (100 = cold/healthy, 0 = blazing red hotspot)
  band: ThermalBand;
  blockers: number;
  warnings: number;
  advisories: number;
  issues: RadarIssue[];
  stats: {
    products: number;
    stories: number;
    damImages: number;
    fallbackImages: number;
    untranslated: number;
    expansionRisks: number;
  };
};

export type ParityMatrixResult = {
  cells: MarketCellAudit[];
  byKey: Record<string, MarketCellAudit>;
  totalBlockers: number;
  totalWarnings: number;
  totalAdvisories: number;
};

const BANNED_WORDS = [
  "epic",
  "revolutionary",
  "disruptive",
  "world-class",
  "unleash",
  "game-changer",
  "synergy",
  "best-in-class",
];
const ACCENT_RE = /[àâäæçéèêëîïôöœùûüÿß]/gi;

function countWords(text: string): number {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

function accentDensity(text: string): { words: number; per100: number } {
  const words = countWords(text);
  if (words === 0) return { words: 0, per100: 0 };
  const accents = (text.match(ACCENT_RE) ?? []).length;
  return { words, per100: (accents * 100) / words };
}

function normText(s: unknown): string {
  return String(s ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function makeEditUrl(
  appHost: string,
  stackKey: string | undefined,
  ct: string | undefined,
  locale: Locale,
  uid: string | undefined,
): string | undefined {
  if (!stackKey || !ct || !uid) return undefined;
  return `https://${appHost}/#!/stack/${stackKey}/content-type/${ct}/${CS_LOCALE[locale]}/entry/${uid}/edit?branch=main`;
}

export function scoreToBand(score: number): ThermalBand {
  if (score >= 88) return "cold";
  if (score >= 70) return "mild";
  if (score >= 48) return "warm";
  return "hot";
}

function getPageBlocks(data: StorefrontData, locale: Locale): { page?: Entry; blocks: Record<string, any> } {
  const page = bucket(data, locale, "page")[0];
  const blocks: Record<string, any> = page ? Object.assign({}, ...(page.components ?? [])) : {};
  return { page, blocks };
}

/**
 * Computes a complete Brand × Locale parity & drift audit across all brands and locales.
 * When `includeScheduled` is true, evaluates each brand at its latest scheduled release timestamp
 * (or at an explicit `atMsByBrand[brand]`) so upcoming release defects (like Wild Vanoise) surface immediately.
 */
export function auditParityMatrix(opts: {
  baseData: StorefrontData;
  baseDataByBrand?: Partial<Record<BrandId, StorefrontData>>;
  brands: readonly BrandMeta[];
  releases: readonly TimelineRelease[];
  includeScheduled: boolean;
  atMsByBrand?: Partial<Record<BrandId, number | null>>;
  appHost?: string;
}): ParityMatrixResult {
  const appHost = opts.appHost || "eu-app.contentstack.com";
  const releaseAudits = auditReleases(opts.releases);
  const cells: MarketCellAudit[] = [];
  const byKey: Record<string, MarketCellAudit> = {};

  for (const brandMeta of opts.brands) {
    const brand = brandMeta.id;
    const rawBase = opts.baseDataByBrand?.[brand] ?? (brand === "summit" ? opts.baseData : undefined);
    const brandReleases = opts.releases
      .filter((r) => (r.brand ?? "summit") === brand)
      .sort((a, b) => a.scheduledMs - b.scheduledMs);

    const explicitAt = opts.atMsByBrand?.[brand];
    const targetAtMs =
      explicitAt !== undefined
        ? explicitAt
        : opts.includeScheduled && brandReleases.length > 0
          ? brandReleases[brandReleases.length - 1].scheduledMs
          : null;

    const resolvedData =
      rawBase && targetAtMs !== null
        ? applyTimelineReleases(rawBase, brandReleases, targetAtMs).data
        : rawBase;

    const activeReleaseUids = new Set(
      targetAtMs !== null
        ? brandReleases.filter((r) => r.scheduledMs <= targetAtMs).map((r) => r.uid)
        : [],
    );

    const enPageInfo = resolvedData ? getPageBlocks(resolvedData, "en") : { blocks: {} };
    const enProducts = resolvedData ? bucket(resolvedData, "en", "product") : [];
    const enCollections = resolvedData ? bucket(resolvedData, "en", "collection") : [];
    const enStories = resolvedData ? bucket(resolvedData, "en", "story") : [];

    for (const locale of LOCALES) {
      const issues: RadarIssue[] = [];
      let damImages = 0;
      let fallbackImages = 0;
      let untranslated = 0;
      let expansionRisks = 0;

      const products = resolvedData ? bucket(resolvedData, locale, "product") : [];
      const collections = resolvedData ? bucket(resolvedData, locale, "collection") : [];
      const stories = resolvedData ? bucket(resolvedData, locale, "story") : [];
      const { page, blocks } = resolvedData ? getPageBlocks(resolvedData, locale) : { page: undefined, blocks: {} };

      const push = (issue: Omit<RadarIssue, "brand" | "locale">) => {
        if (issues.some((x) => x.id === issue.id)) return;
        issues.push({ ...issue, brand, locale });
      };

      const checkImageAsset = (
        idPrefix: string,
        label: string,
        rawImg: any,
        altText: string | undefined,
        target: HotspotTarget,
        editUrl?: string,
      ) => {
        const url = assetUrl(rawImg);
        if (!url) {
          push({
            id: `${idPrefix}:missing-img`,
            severity: "blocker",
            weight: 0.95,
            category: "media",
            title: `Missing image: ${label}`,
            detail: `${label} has no linked DAM image or Visual Image in ${locale.toUpperCase()}.`,
            target,
            fixHref: editUrl,
          });
          return;
        }
        if (url.startsWith("/presentation/")) {
          fallbackImages++;
          push({
            id: `${idPrefix}:fallback-img`,
            severity: "advisory",
            weight: 0.42,
            category: "media",
            title: `Local fallback asset: ${label}`,
            detail: `${label} falls back to a bundled /presentation/ image instead of a published Contentstack DAM asset.`,
            target: { ...target, imgSrc: url },
            fixHref: editUrl,
          });
        } else {
          damImages++;
        }
        if (!normText(altText)) {
          push({
            id: `${idPrefix}:missing-alt`,
            severity: "warning",
            weight: 0.52,
            category: "media",
            title: `Missing alt text: ${label}`,
            detail: `${label} image has empty alt text in ${locale.toUpperCase()} (accessibility & SEO gap).`,
            target: { ...target, imgSrc: url },
            fixHref: editUrl,
          });
        }
      };

      // 1. Hero audit (copy parity, string expansion, DAM image, alt text)
      if (blocks.hero) {
        const h = blocks.hero;
        const enH = enPageInfo.blocks.hero;
        const pageEdit = makeEditUrl(appHost, brandMeta.stackKey, "page", locale, page?.uid);
        const hHead = normText(h.headline);
        const enHead = normText(enH?.headline);
        const hCta = normText(h.cta_primary?.label);
        const enCta = normText(enH?.cta_primary?.label);

        checkImageAsset(
          `hero:${brand}:${locale}`,
          "Homepage Hero",
          h.image?.image ?? h.visual_image,
          h.image?.alt ?? h.image?.image?.description,
          { section: "hero", contentType: "page", entryUid: page?.uid, matchText: hHead },
          pageEdit,
        );

        if (locale !== "en" && enHead && hHead) {
          if (hHead.toLowerCase() === enHead.toLowerCase() && hHead.length > 8) {
            untranslated++;
            push({
              id: `hero-untranslated:${brand}:${locale}`,
              severity: "warning",
              weight: 0.72,
              category: "localization",
              title: `Untranslated hero headline (${locale.toUpperCase()})`,
              detail: `Hero headline "${hHead}" matches English verbatim — verify ${locale.toUpperCase()} localization.`,
              target: { section: "hero", contentType: "page", entryUid: page?.uid, matchText: hHead },
              fixHref: pageEdit,
            });
          } else if (enHead.length >= 10 && hHead.length > Math.round(enHead.length * 1.28)) {
            expansionRisks++;
            const pct = Math.round(((hHead.length - enHead.length) / enHead.length) * 100);
            push({
              id: `hero-expand:${brand}:${locale}`,
              severity: "advisory",
              weight: 0.45,
              category: "localization",
              title: `Hero text expansion (+${pct}% vs EN)`,
              detail: `${locale.toUpperCase()} headline (${hHead.length} chars) is ${pct}% longer than EN (${enHead.length} chars) — check line breaks on mobile/tablet.`,
              target: { section: "hero", contentType: "page", entryUid: page?.uid, matchText: hHead },
              fixHref: pageEdit,
            });
          }
        }

        if (locale !== "en" && enCta && hCta && enCta.length >= 6 && hCta.length > Math.round(enCta.length * 1.32)) {
          expansionRisks++;
          const pct = Math.round(((hCta.length - enCta.length) / enCta.length) * 100);
          push({
            id: `cta-expand:${brand}:${locale}`,
            severity: "warning",
            weight: 0.58,
            category: "localization",
            title: `CTA button expansion (+${pct}% vs EN)`,
            detail: `Primary CTA "${hCta}" is ${pct}% longer than EN "${enCta}" — risk of 2-line button wrap.`,
            target: { section: "hero", contentType: "page", entryUid: page?.uid, matchText: hCta },
            fixHref: pageEdit,
          });
        }
      }

      // 2. Affinity banner parity
      if (blocks.affinity_banner && locale !== "en") {
        const ab = blocks.affinity_banner;
        const enAb = enPageInfo.blocks.affinity_banner;
        const t = normText(ab.title);
        const enT = normText(enAb?.title);
        if (t && enT && t.toLowerCase() === enT.toLowerCase() && t.length > 8) {
          untranslated++;
          push({
            id: `affinity-untranslated:${brand}:${locale}`,
            severity: "warning",
            weight: 0.62,
            category: "localization",
            title: `Untranslated affinity banner (${locale.toUpperCase()})`,
            detail: `Banner "${t}" is still in English.`,
            target: { section: "affinity", contentType: "page", entryUid: page?.uid, matchText: t },
            fixHref: makeEditUrl(appHost, brandMeta.stackKey, "page", locale, page?.uid),
          });
        }
      }

      // 3. Collections parity & media
      for (const c of collections) {
        const cEdit = makeEditUrl(appHost, brandMeta.stackKey, "collection", locale, c.uid);
        checkImageAsset(
          `col:${brand}:${locale}:${c.slug}`,
          `Collection "${c.title || c.slug}"`,
          c.image?.image ?? c.visual_image,
          c.image?.alt ?? c.title,
          { section: "collections", slug: c.slug, contentType: "collection", entryUid: c.uid, matchText: normText(c.title) },
          cEdit,
        );
        if (locale !== "en") {
          const enC = enCollections.find((x) => x.slug === c.slug);
          const ct = normText(c.title);
          const enCt = normText(enC?.title);
          if (ct && enCt && ct.toLowerCase() === enCt.toLowerCase() && ct.length > 10) {
            untranslated++;
            push({
              id: `col-untranslated:${brand}:${locale}:${c.slug}`,
              severity: "advisory",
              weight: 0.4,
              category: "localization",
              title: `Collection title matches EN: ${ct}`,
              detail: `"${ct}" is identical to English in ${locale.toUpperCase()}.`,
              target: { section: "collections", slug: c.slug, contentType: "collection", entryUid: c.uid, matchText: ct },
              fixHref: cEdit,
            });
          }
        }
      }

      // 4. Featured products (first 4 shown on homepage)
      const featuredProducts = products.slice(0, brand === "maison" ? 3 : 4);
      for (const p of featuredProducts) {
        const pEdit = makeEditUrl(appHost, brandMeta.stackKey, "product", locale, p.uid);
        checkImageAsset(
          `prod:${brand}:${locale}:${p.slug}`,
          `Product "${p.title || p.slug}"`,
          p.image?.image ?? p.visual_image,
          p.image?.alt ?? p.title,
          { section: "products", slug: p.slug, contentType: "product", entryUid: p.uid, matchText: normText(p.title) },
          pEdit,
        );
        if (p.price_amount == null || Number.isNaN(Number(p.price_amount))) {
          push({
            id: `prod-price:${brand}:${locale}:${p.slug}`,
            severity: "blocker",
            weight: 0.9,
            category: "localization",
            title: `Missing price: ${p.title || p.slug}`,
            detail: `Product "${p.title || p.slug}" has no price_amount in ${locale.toUpperCase()}.`,
            target: { section: "products", slug: p.slug, contentType: "product", entryUid: p.uid, matchText: normText(p.title) },
            fixHref: pEdit,
          });
        }
        if (locale !== "en") {
          const enP = enProducts.find((x) => x.slug === p.slug);
          const pt = normText(p.title);
          const enPt = normText(enP?.title);
          if (enPt && pt && enPt.length >= 10 && pt.length > Math.round(enPt.length * 1.35)) {
            expansionRisks++;
            const pct = Math.round(((pt.length - enPt.length) / enPt.length) * 100);
            push({
              id: `prod-expand:${brand}:${locale}:${p.slug}`,
              severity: "advisory",
              weight: 0.38,
              category: "localization",
              title: `Long product title (+${pct}% vs EN)`,
              detail: `"${pt}" is ${pct}% longer than EN "${enPt}" — check card grid alignment.`,
              target: { section: "products", slug: p.slug, contentType: "product", entryUid: p.uid, matchText: pt },
              fixHref: pEdit,
            });
          }
        }
      }

      // 5. Stories (cover image, Brand Check voice, FR/DE stripped accents, Sources citations)
      for (const s of stories) {
        const sEdit = makeEditUrl(appHost, brandMeta.stackKey, "story", locale, s.uid);
        const sTarget: HotspotTarget = {
          section: "story",
          slug: s.slug,
          contentType: "story",
          entryUid: s.uid,
          matchText: normText(s.title),
        };
        checkImageAsset(
          `story:${brand}:${locale}:${s.slug}`,
          `Story "${s.title || s.slug}"`,
          s.cover?.image ?? s.visual_image,
          s.cover?.alt ?? s.title,
          sTarget,
          sEdit,
        );

        const body = String(s.body ?? "");
        const combined = [s.title, s.kicker, s.summary, body].filter(Boolean).join("\n");
        const bannedHits = BANNED_WORDS.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(combined));
        if (bannedHits.length > 0) {
          push({
            id: `story-banned:${brand}:${locale}:${s.slug}`,
            severity: "blocker",
            weight: 0.9,
            category: "brand-check",
            title: `Banned brand terms: ${s.title || s.slug}`,
            detail: `Contains banned terms (${bannedHits.join(", ")}) in ${locale.toUpperCase()}.`,
            target: sTarget,
            fixHref: sEdit,
          });
        }

        const bangs = (combined.match(/!/g) ?? []).length;
        if (bangs > 0) {
          push({
            id: `story-bang:${brand}:${locale}:${s.slug}`,
            severity: "warning",
            weight: 0.5,
            category: "brand-check",
            title: `Exclamation marks in story (${bangs})`,
            detail: `"${s.title || s.slug}" has ${bangs} exclamation mark${bangs > 1 ? "s" : ""} (brand voice rule: none).`,
            target: sTarget,
            fixHref: sEdit,
          });
        }

        if (locale === "fr" || locale === "de") {
          const { words, per100 } = accentDensity(combined);
          if (words >= 40 && per100 < 1.5) {
            push({
              id: `story-accents:${brand}:${locale}:${s.slug}`,
              severity: "blocker",
              weight: 1.0,
              category: "localization",
              title: `Stripped ${locale.toUpperCase()} accents (${per100.toFixed(1)}/100w)`,
              detail: `"${s.title || s.slug}" has almost no ${locale.toUpperCase()} diacritics across ${words} words — re-run localization with UTF-8 accents preserved.`,
              target: sTarget,
              fixHref: sEdit,
            });
          }
        }

        if (body.length > 200 && !/(^|\n)#{1,3}\s*(sources|quellen)\b/i.test(body)) {
          push({
            id: `story-sources:${brand}:${locale}:${s.slug}`,
            severity: "warning",
            weight: 0.62,
            category: "brand-check",
            title: `Missing Sources section: ${s.title || s.slug}`,
            detail: `Editorial story has no Sources / Quellen citations block in ${locale.toUpperCase()}.`,
            target: sTarget,
            fixHref: sEdit,
          });
        }

        if (locale !== "en") {
          const enS = enStories.find((x) => x.slug === s.slug);
          const st = normText(s.title);
          const enSt = normText(enS?.title);
          if (st && enSt && st.toLowerCase() === enSt.toLowerCase() && st.length > 10) {
            untranslated++;
            push({
              id: `story-untranslated:${brand}:${locale}:${s.slug}`,
              severity: "warning",
              weight: 0.72,
              category: "localization",
              title: `Untranslated story title (${locale.toUpperCase()})`,
              detail: `Story "${st}" title matches English verbatim.`,
              target: sTarget,
              fixHref: sEdit,
            });
          }
        }
      }

      // 6. Merge active Release Guardrails (workflow stages + cross-release homepage overlaps) for this brand & locale
      const csLoc = CS_LOCALE[locale];
      for (const rel of brandReleases) {
        if (!activeReleaseUids.has(rel.uid)) continue;
        const audit = releaseAudits[rel.uid];
        if (!audit) continue;
        for (const f of audit.findings) {
          if (f.locale && f.locale !== csLoc) continue;
          if (f.category === "workflow") {
            const matchedStory =
              f.contentType === "story"
                ? stories.find((s) => s.uid === f.entryUid) ?? stories[stories.length - 1]
                : undefined;
            push({
              id: `wf:${rel.uid}:${f.id}`,
              severity: f.severity === "fail" ? "blocker" : "warning",
              weight: f.severity === "fail" ? 1.0 : 0.65,
              category: "workflow",
              title: `${f.title} (${rel.name})`,
              detail: f.detail,
              target:
                f.contentType === "story"
                  ? { section: "story", slug: matchedStory?.slug, contentType: "story", entryUid: f.entryUid }
                  : { section: "hero", contentType: f.contentType, entryUid: f.entryUid },
              fixHref: makeEditUrl(appHost, brandMeta.stackKey, f.contentType, locale, f.entryUid),
            });
          } else if (f.category === "conflict") {
            push({
              id: `conflict:${brand}:${locale}:${f.entryUid ?? rel.uid}`,
              severity: "warning",
              weight: 0.62,
              category: "workflow",
              title: `Release overlap on ${brandMeta.label} Home`,
              detail: f.detail,
              target: { section: "hero", contentType: f.contentType ?? "page", entryUid: f.entryUid ?? page?.uid },
              fixHref: makeEditUrl(appHost, brandMeta.stackKey, f.contentType ?? "page", locale, f.entryUid ?? page?.uid),
            });
          }
        }
      }

      // Sort hottest issues first
      const sevOrder: Record<IssueSeverity, number> = { blocker: 0, warning: 1, advisory: 2 };
      issues.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity] || b.weight - a.weight);

      const blockers = issues.filter((i) => i.severity === "blocker").length;
      const warnings = issues.filter((i) => i.severity === "warning").length;
      const advisories = issues.filter((i) => i.severity === "advisory").length;

      // Thermal Health Score (100 = cool/clean, drops sharply with blockers)
      const penalty = blockers * 18 + warnings * 7 + Math.min(advisories * 3, 18);
      const score = Math.max(8, Math.min(100, 100 - penalty));

      const cell: MarketCellAudit = {
        brand,
        brandLabel: brandMeta.label,
        brandAccent: brandMeta.accent,
        stackKey: brandMeta.stackKey,
        locale,
        score,
        band: scoreToBand(score),
        blockers,
        warnings,
        advisories,
        issues,
        stats: {
          products: featuredProducts.length,
          stories: stories.length,
          damImages,
          fallbackImages,
          untranslated,
          expansionRisks,
        },
      };
      cells.push(cell);
      byKey[`${brand}:${locale}`] = cell;
    }
  }

  return {
    cells,
    byKey,
    totalBlockers: cells.reduce((s, c) => s + c.blockers, 0),
    totalWarnings: cells.reduce((s, c) => s + c.warnings, 0),
    totalAdvisories: cells.reduce((s, c) => s + c.advisories, 0),
  };
}
