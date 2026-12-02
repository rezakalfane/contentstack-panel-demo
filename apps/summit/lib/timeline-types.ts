import { CS_LOCALE, money, preferVisualImage, type Entry, type Locale, type StorefrontData } from "@storefront/core";

export type BucketType = keyof StorefrontData["locales"][string];

export type WorkflowStageInfo = {
  uid: string;
  name: string;
  color?: string;
  dueDate?: string;
};

export type TimelineDeltaItem = {
  uid: string;
  contentType: BucketType;
  locale: string;
  version: number;
  action: "publish" | "unpublish";
  entry?: Entry;
  workflowStage?: WorkflowStageInfo;
};

export type BrandId = "summit" | "maison" | "volt";

export type BrandMeta = {
  id: BrandId;
  label: string;
  stackName: string;
  stackKey: string;
  accent: string;
  storefrontUrl: string;
};

export type TimelineAssetSummary = {
  uid: string;
  filename: string;
  url: string;
  version: number;
};

export type TimelineRelease = {
  uid: string;
  name: string;
  description: string;
  scheduledAt: string; // ISO-8601 UTC
  scheduledMs: number;
  environment: string;
  itemCount: number;
  summary: string;
  items: TimelineDeltaItem[];
  assets?: TimelineAssetSummary[];
  brand?: BrandId;
  stackKey?: string;
  stackName?: string;
};

export type TimelineApiResponse = {
  enabled: boolean;
  source: "cma-live" | "disabled";
  cached?: boolean;
  reason?: string;
  environment: string;
  stackKey?: string;
  appHost?: string;
  fetchedAt: string;
  releases: TimelineRelease[];
  brands?: BrandMeta[];
  baseDataByBrand?: Partial<Record<BrandId, StorefrontData>>;
};

export type EntryChangeMeta = {
  releaseUid: string;
  releaseName: string;
  scheduledAt: string;
  kind: "added" | "updated";
};

export type TimelineResolved = {
  data: StorefrontData;
  activeReleases: TimelineRelease[];
  /** Keyed by `${locale}:${contentType}:${slug}` and `${locale}:${contentType}:${uid}` */
  changes: Record<string, EntryChangeMeta>;
};

const REFERENCE_FIELDS = [
  "products",
  "stories",
  "collections",
  "related_products",
  "related_collections",
  "featured_products",
] as const;

const BUCKET_TYPES: readonly BucketType[] = [
  "site_settings",
  "page",
  "product",
  "collection",
  "story",
  "home_personalization",
];

function cloneEntry(e: Entry): Entry {
  return JSON.parse(JSON.stringify(e)) as Entry;
}

/**
 * Pure, immutable, <1ms in-memory merge of all scheduled releases with `scheduledMs <= atMs`
 * on top of `baseData`. Safe to call on every slider drag frame without mutating `baseData`.
 */
export function applyTimelineReleases(
  baseData: StorefrontData,
  releases: readonly TimelineRelease[],
  atMs: number | null,
): TimelineResolved {
  if (atMs === null || releases.length === 0) {
    return { data: baseData, activeReleases: [], changes: {} };
  }

  const activeReleases = releases
    .filter((r) => r.scheduledMs <= atMs)
    .sort((a, b) => a.scheduledMs - b.scheduledMs);

  if (activeReleases.length === 0) {
    return { data: baseData, activeReleases: [], changes: {} };
  }

  // Shallow-clone locale buckets; deep-clone only mutated entries
  const locales: StorefrontData["locales"] = {};
  for (const [loc, buckets] of Object.entries(baseData.locales)) {
    locales[loc] = {
      site_settings: [...(buckets.site_settings ?? [])],
      page: [...(buckets.page ?? [])],
      product: [...(buckets.product ?? [])],
      collection: [...(buckets.collection ?? [])],
      story: [...(buckets.story ?? [])],
      home_personalization: [...(buckets.home_personalization ?? [])],
    };
  }

  const changes: Record<string, EntryChangeMeta> = {};

  for (const rel of activeReleases) {
    for (const item of rel.items) {
      const locBuckets = locales[item.locale];
      if (!locBuckets) continue;
      const list = locBuckets[item.contentType];
      if (!list) continue;

      const idx = list.findIndex(
        (e) =>
          (item.uid && e.uid === item.uid) ||
          (item.entry?.slug && e.slug === item.entry.slug),
      );

      if (item.action === "unpublish") {
        if (idx >= 0) list.splice(idx, 1);
        continue;
      }

      if (!item.entry) continue;
      const nextEntry = preferVisualImage(cloneEntry(item.entry));
      const kind: "added" | "updated" = idx >= 0 ? "updated" : "added";

      if (idx >= 0) list[idx] = nextEntry;
      else list.push(nextEntry);

      const meta: EntryChangeMeta = {
        releaseUid: rel.uid,
        releaseName: rel.name,
        scheduledAt: rel.scheduledAt,
        kind,
      };
      if (nextEntry.slug) changes[`${item.locale}:${item.contentType}:${nextEntry.slug}`] = meta;
      if (nextEntry.uid) changes[`${item.locale}:${item.contentType}:${nextEntry.uid}`] = meta;
    }
  }

  // Rebuild uid -> slug map across merged entries so newly added story/product references resolve cleanly
  const slugOf = new Map<string, string>();
  for (const buckets of Object.values(locales)) {
    for (const ct of BUCKET_TYPES) {
      for (const e of buckets[ct] ?? []) {
        if (e.uid && e.slug) slugOf.set(`${ct}:${e.uid}`, e.slug);
      }
    }
  }

  for (const buckets of Object.values(locales)) {
    for (const ct of BUCKET_TYPES) {
      const list = buckets[ct];
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        let touched = false;
        let copy: Entry | null = null;
        for (const field of REFERENCE_FIELDS) {
          const val = e[field];
          if (!Array.isArray(val) || val.length === 0) continue;
          // Resolve raw CMA reference objects ({ uid, _content_type_uid }) to { slug }
          if (val.some((x: any) => x && typeof x === "object" && "uid" in x && !("slug" in x))) {
            if (!copy) copy = { ...e };
            copy[field] = val.map((x: any) =>
              x && typeof x === "object" && "uid" in x && !("slug" in x)
                ? { slug: slugOf.get(`${x._content_type_uid}:${x.uid}`) ?? null }
                : x,
            );
            touched = true;
          }
        }
        if (touched && copy) list[i] = copy;
      }
    }
  }

  return {
    data: {
      ...baseData,
      source: "contentstack-timeline-preview",
      locales,
    },
    activeReleases,
    changes,
  };
}

/** Collect every asset URL referenced in future releases so the browser can preload them for 0ms image swaps. */
export function collectReleaseImageUrls(releases: readonly TimelineRelease[]): string[] {
  const urls = new Set<string>();
  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node && typeof node === "object") {
      const o = node as Record<string, unknown>;
      if (typeof o.url === "string" && /^https?:\/\//.test(o.url)) {
        urls.add(o.url);
      }
      for (const v of Object.values(o)) walk(v);
    }
  };
  for (const rel of releases) {
    for (const item of rel.items) walk(item.entry);
  }
  return Array.from(urls);
}

export type FieldChange = {
  kind: "added" | "updated" | "removed";
  area: string;
  label: string;
  before?: string;
  after?: string;
  imageUrl?: string;
  contentType: string;
  uid?: string;
  slug?: string;
};

export type GroupedReleaseEntry = {
  uid: string;
  contentType: string;
  title: string;
  slug?: string;
  action: "publish" | "unpublish";
  locales: Array<{ locale: string; version: number }>;
};

export type ReleaseDiffSummary = {
  release: TimelineRelease;
  changes: FieldChange[];
  entries: GroupedReleaseEntry[];
  previewImageUrl?: string;
};

function heroOf(page?: Entry) {
  return (page?.components ?? []).find((b: any) => b && b.hero)?.hero;
}
function bannerOf(page?: Entry) {
  return (page?.components ?? []).find((b: any) => b && b.affinity_banner)?.affinity_banner;
}
function gridOf(page?: Entry) {
  return (page?.components ?? []).find((b: any) => b && b.product_grid)?.product_grid;
}
function singleLine(s: unknown): string {
  return String(s ?? "").replace(/\s*\n+\s*/g, " ").trim();
}

/**
 * Compute human-readable, chronological before->after diffs for every scheduled release
 * in the selected locale (`en` / `fr` / `de`).
 */
export function computeReleaseDiffs(
  baseData: StorefrontData,
  releases: readonly TimelineRelease[],
  locale: Locale,
): ReleaseDiffSummary[] {
  const csLoc = CS_LOCALE[locale];
  const sorted = [...releases].sort((a, b) => a.scheduledMs - b.scheduledMs);
  const out: ReleaseDiffSummary[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const rel = sorted[i];
    const beforeState = i === 0 ? baseData : applyTimelineReleases(baseData, sorted.slice(0, i), sorted[i - 1].scheduledMs).data;
    const afterState = applyTimelineReleases(baseData, sorted.slice(0, i + 1), rel.scheduledMs).data;

    const changes: FieldChange[] = [];
    const seen = new Set<string>();

    const locItems = rel.items.filter((it) => it.locale === csLoc);
    for (const it of locItems) {
      const beforeList = beforeState.locales[csLoc]?.[it.contentType] ?? [];
      const afterList = afterState.locales[csLoc]?.[it.contentType] ?? [];
      const prev = beforeList.find((e) => e.uid === it.uid || (it.entry?.slug && e.slug === it.entry.slug));
      const next = afterList.find((e) => e.uid === it.uid || (it.entry?.slug && e.slug === it.entry.slug));

      if (it.action === "unpublish") {
        changes.push({
          kind: "removed",
          area: it.contentType,
          label: prev?.title ?? it.uid,
          before: "Published",
          after: "Unpublished",
          contentType: it.contentType,
          uid: it.uid,
          slug: prev?.slug,
        });
        continue;
      }

      if (it.contentType === "page" && next) {
        const bh = heroOf(prev);
        const ah = heroOf(next);
        if (singleLine(bh?.headline) !== singleLine(ah?.headline) || bh?.image?.image?.url !== ah?.image?.image?.url) {
          changes.push({
            kind: "updated",
            area: "Hero",
            label: "Homepage hero",
            before: singleLine(bh?.headline) || undefined,
            after: singleLine(ah?.headline) || undefined,
            imageUrl: ah?.image?.image?.url,
            contentType: "page",
            uid: it.uid,
            slug: next.slug,
          });
        }
        const bb = bannerOf(prev);
        const ab = bannerOf(next);
        if (singleLine(bb?.title) !== singleLine(ab?.title) || singleLine(bb?.subtitle) !== singleLine(ab?.subtitle)) {
          changes.push({
            kind: "updated",
            area: "Banner",
            label: "Announcement banner",
            before: singleLine(bb?.title) || undefined,
            after: singleLine(ab?.title) || undefined,
            contentType: "page",
            uid: it.uid,
            slug: next.slug,
          });
        }
        const bg = gridOf(prev);
        const ag = gridOf(next);
        if (singleLine(bg?.title) !== singleLine(ag?.title) || singleLine(bg?.kicker) !== singleLine(ag?.kicker)) {
          changes.push({
            kind: "updated",
            area: "Product Grid",
            label: "Featured gear section",
            before: singleLine(bg?.title) || undefined,
            after: singleLine(ag?.title) || undefined,
            contentType: "page",
            uid: it.uid,
            slug: next.slug,
          });
        }
        continue;
      }

      if (it.contentType === "story" && next) {
        const key = `story:${it.uid}`;
        if (!seen.has(key)) {
          seen.add(key);
          changes.push({
            kind: prev ? "updated" : "added",
            area: "Story",
            label: next.title ?? it.uid,
            before: prev ? singleLine(prev.title) : "Draft (unpublished)",
            after: prev ? singleLine(next.title) : "Published to storefront",
            imageUrl: next.cover?.image?.url,
            contentType: "story",
            uid: it.uid,
            slug: next.slug,
          });
        }
        continue;
      }

      if (it.contentType === "product" && next) {
        const priceChanged = prev && prev.price_amount !== next.price_amount;
        const titleChanged = prev && prev.title !== next.title;
        if (priceChanged) {
          changes.push({
            kind: "updated",
            area: "Price",
            label: next.title ?? it.uid,
            before: money(prev.price_amount, prev.price_currency, locale) ?? String(prev.price_amount),
            after: money(next.price_amount, next.price_currency, locale) ?? String(next.price_amount),
            imageUrl: next.image?.image?.url,
            contentType: "product",
            uid: it.uid,
            slug: next.slug,
          });
        } else if (!prev || titleChanged) {
          changes.push({
            kind: prev ? "updated" : "added",
            area: "Product",
            label: next.title ?? it.uid,
            before: prev ? prev.title : "New product",
            after: next.title,
            imageUrl: next.image?.image?.url,
            contentType: "product",
            uid: it.uid,
            slug: next.slug,
          });
        }
      }
    }

    const groupedMap = new Map<string, GroupedReleaseEntry>();
    for (const it of rel.items) {
      const k = `${it.contentType}:${it.uid}`;
      const cur = groupedMap.get(k);
      if (cur) {
        if (!cur.locales.some((l) => l.locale === it.locale)) {
          cur.locales.push({ locale: it.locale, version: it.version });
        }
        if (it.locale === csLoc && it.entry?.title) cur.title = String(it.entry.title);
      } else {
        groupedMap.set(k, {
          uid: it.uid,
          contentType: it.contentType,
          title: String(it.entry?.title ?? it.uid),
          slug: it.entry?.slug,
          action: it.action,
          locales: [{ locale: it.locale, version: it.version }],
        });
      }
    }

    const previewImageUrl =
      changes.find((c) => c.imageUrl)?.imageUrl ??
      rel.assets?.find((a) => a.url)?.url;

    out.push({
      release: rel,
      changes,
      entries: Array.from(groupedMap.values()),
      previewImageUrl,
    });
  }

  return out;
}

const EMPTY_BRAND_DATA: StorefrontData = {
  brand: "unknown",
  source: "empty",
  note: "",
  exported_at: "",
  locales: {
    "en-us": { site_settings: [], page: [], product: [], collection: [], story: [], home_personalization: [] },
    "fr-fr": { site_settings: [], page: [], product: [], collection: [], story: [], home_personalization: [] },
    "de-de": { site_settings: [], page: [], product: [], collection: [], story: [], home_personalization: [] },
  },
};

/**
 * Compute chronological diffs per brand stack so SUMMIT, MAISON, and VOLT releases
 * are each diffed against their own published homepage baseline without cross-contamination.
 */
export function computeMultiBrandDiffs(
  summitBaseData: StorefrontData,
  releases: readonly TimelineRelease[],
  locale: Locale,
  baseDataByBrand?: Partial<Record<BrandId, StorefrontData>>,
): ReleaseDiffSummary[] {
  const byBrand = new Map<BrandId, TimelineRelease[]>();
  for (const rel of releases) {
    const b: BrandId = rel.brand ?? "summit";
    const list = byBrand.get(b) ?? [];
    list.push(rel);
    byBrand.set(b, list);
  }

  const combined: ReleaseDiffSummary[] = [];
  for (const [brand, brandReleases] of byBrand.entries()) {
    const base =
      brand === "summit"
        ? summitBaseData
        : (baseDataByBrand?.[brand] ?? EMPTY_BRAND_DATA);
    combined.push(...computeReleaseDiffs(base, brandReleases, locale));
  }

  return combined.sort((a, b) => a.release.scheduledMs - b.release.scheduledMs);
}

// ---------------------------------------------------------------------------
// Release Readiness & Conflict Guardrails (0 AI credits — deterministic rules
// matching contentstack/apps/brand-check-sidebar/src/checks.ts + CMA workflow
// + media completeness + cross-release version-stacking detection).
// ---------------------------------------------------------------------------

export type ReadinessCategory = "workflow" | "brand-check" | "media" | "conflict";
export type ReadinessSeverity = "fail" | "warn" | "pass";

export type ReadinessFinding = {
  id: string;
  category: ReadinessCategory;
  severity: ReadinessSeverity;
  title: string;
  detail: string;
  locale?: string;
  entryUid?: string;
  contentType?: BucketType;
};

export type ReleaseReadinessAudit = {
  releaseUid: string;
  status: "ready" | "warnings" | "blocked";
  blockers: number;
  warnings: number;
  passed: number;
  findings: ReadinessFinding[];
};

const BANNED_WORDS = ["ultimate", "unleash", "epic", "game-changing", "world-class", "revolutionary"];
const STORY_WORDS_MIN = 600;
const STORY_WORDS_MAX = 900;

function countWords(s: string): number {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

function fmtShortUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

/**
 * Deterministic readiness & conflict audit across all scheduled releases.
 * Checks workflow stage gates, Brand Check editorial rules, media completeness,
 * and cross-release entry overlaps (version-stacking).
 */
export function auditReleases(
  releases: readonly TimelineRelease[],
): Record<string, ReleaseReadinessAudit> {
  const sorted = [...releases].sort((a, b) => a.scheduledMs - b.scheduledMs);

  // Pre-index all (brand, contentType, uid) touches across scheduled releases to detect version-stacking overlaps
  const touches = new Map<string, Array<{ rel: TimelineRelease; title: string }>>();
  for (const rel of sorted) {
    const brand: BrandId = rel.brand ?? "summit";
    const seenInRel = new Set<string>();
    for (const item of rel.items) {
      const k = `${brand}:${item.contentType}:${item.uid}`;
      if (seenInRel.has(k)) continue;
      seenInRel.add(k);
      const list = touches.get(k) ?? [];
      list.push({ rel, title: String(item.entry?.title ?? item.uid) });
      touches.set(k, list);
    }
  }

  const out: Record<string, ReleaseReadinessAudit> = {};

  for (const rel of sorted) {
    const brand: BrandId = rel.brand ?? "summit";
    const findings: ReadinessFinding[] = [];
    let passed = 0;

    // 1. Workflow stage gate
    let workflowChecked = 0;
    let workflowIssues = 0;
    for (const item of rel.items) {
      if (item.action === "unpublish" || !item.workflowStage) continue;
      workflowChecked++;
      const stageName = item.workflowStage.name.trim();
      const ok = /^(approved|published|ready)$/i.test(stageName);
      if (!ok) {
        workflowIssues++;
        const locTag = item.locale.slice(0, 2).toUpperCase();
        const entryTitle = String(item.entry?.title ?? item.uid);
        const due = item.workflowStage.dueDate ? ` · due ${item.workflowStage.dueDate}` : "";
        findings.push({
          id: `wf:${item.uid}:${item.locale}`,
          category: "workflow",
          severity: item.contentType === "story" ? "fail" : "warn",
          title: `Workflow stage: ${stageName}`,
          detail: `${entryTitle} (${locTag}) is in "${stageName}" — must reach Approved before publish${due}.`,
          locale: item.locale,
          entryUid: item.uid,
          contentType: item.contentType,
        });
      }
    }
    if (workflowChecked > 0 && workflowIssues === 0) passed++;

    // 2. Brand Check editorial rules (mirrors contentstack/apps/brand-check-sidebar/src/checks.ts)
    for (const item of rel.items) {
      if (item.action === "unpublish" || item.contentType !== "story" || !item.entry) continue;
      const e = item.entry;
      const locTag = item.locale.slice(0, 2).toUpperCase();
      const body = String(e.body ?? "");
      const text = [e.title, e.kicker, e.summary, body].filter(Boolean).join("\n");
      const n = countWords(body);

      const bannedHits = BANNED_WORDS.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(text));
      if (bannedHits.length > 0) {
        findings.push({
          id: `bc-banned:${item.uid}:${item.locale}`,
          category: "brand-check",
          severity: "fail",
          title: `Banned words (${locTag})`,
          detail: `${e.title ?? item.uid} contains banned brand terms: ${bannedHits.join(", ")}.`,
          locale: item.locale,
          entryUid: item.uid,
          contentType: "story",
        });
      } else {
        passed++;
      }

      const bangs = (text.match(/!/g) ?? []).length;
      if (bangs > 0) {
        findings.push({
          id: `bc-bang:${item.uid}:${item.locale}`,
          category: "brand-check",
          severity: "warn",
          title: `Exclamation marks (${locTag})`,
          detail: `${e.title ?? item.uid} has ${bangs} exclamation mark${bangs > 1 ? "s" : ""} (brand voice rule: none).`,
          locale: item.locale,
          entryUid: item.uid,
          contentType: "story",
        });
      } else {
        passed++;
      }

      if (n === 0 || n < STORY_WORDS_MIN || n > STORY_WORDS_MAX) {
        findings.push({
          id: `bc-len:${item.uid}:${item.locale}`,
          category: "brand-check",
          severity: "warn",
          title: `Story length (${locTag})`,
          detail:
            n === 0
              ? `${e.title ?? item.uid} body is empty.`
              : `${e.title ?? item.uid} is ${n} words (target ${STORY_WORDS_MIN}–${STORY_WORDS_MAX} words).`,
          locale: item.locale,
          entryUid: item.uid,
          contentType: "story",
        });
      } else {
        passed++;
      }

      const hasSources = /^\s*(#{1,6}\s*)?sources\b/im.test(body) && /https?:\/\//i.test(body);
      if (n > 0 && !hasSources) {
        findings.push({
          id: `bc-sources:${item.uid}:${item.locale}`,
          category: "brand-check",
          severity: "fail",
          title: `Missing Sources URLs (${locTag})`,
          detail: `${e.title ?? item.uid} needs a Sources heading with at least one citation URL.`,
          locale: item.locale,
          entryUid: item.uid,
          contentType: "story",
        });
      } else if (n > 0) {
        passed++;
      }

      const locLower = item.locale.toLowerCase();
      const lang = locLower.startsWith("fr") ? "fr" : locLower.startsWith("de") ? "de" : null;
      if (lang) {
        const min = lang === "fr" ? 4 : 1;
        const accents = (body.match(/[àâçéèêëîïôöûùüœäß]/gi) ?? []).length;
        const rate = n ? (accents / n) * 100 : 0;
        if (n > 80 && rate < min) {
          findings.push({
            id: `bc-accents:${item.uid}:${item.locale}`,
            category: "brand-check",
            severity: "fail",
            title: `Stripped ${lang.toUpperCase()} accents`,
            detail: `Only ${accents} accented chars in ${n} words (${rate.toFixed(1)}/100; threshold ≥${min}/100) — re-localize before launch.`,
            locale: item.locale,
            entryUid: item.uid,
            contentType: "story",
          });
        } else {
          passed++;
        }
      }
    }

    // 3. Media & completeness check (deduped per entry uid so non-localizable assets don't triple-report)
    const checkedMediaUids = new Set<string>();
    for (const item of rel.items) {
      if (item.action === "unpublish" || !item.entry) continue;
      const key = `${item.contentType}:${item.uid}`;
      if (checkedMediaUids.has(key)) continue;
      checkedMediaUids.add(key);

      if (item.contentType === "story") {
        const coverUrl = item.entry.cover?.image?.url;
        if (!coverUrl) {
          findings.push({
            id: `media-cover:${item.uid}`,
            category: "media",
            severity: "fail",
            title: "Missing story cover image",
            detail: `${item.entry.title ?? item.uid} has no linked cover visual in DAM.`,
            locale: item.locale,
            entryUid: item.uid,
            contentType: "story",
          });
        } else {
          passed++;
        }
      } else if (item.contentType === "page") {
        const hero = heroOf(item.entry);
        if (hero && !hero.image?.image?.url) {
          findings.push({
            id: `media-hero:${item.uid}`,
            category: "media",
            severity: "fail",
            title: "Missing homepage hero image",
            detail: `${item.entry.title ?? item.uid} hero block has no linked image.`,
            locale: item.locale,
            entryUid: item.uid,
            contentType: "page",
          });
        } else if (hero) {
          passed++;
        }
      } else if (item.contentType === "product") {
        if (item.entry.price_amount == null) {
          findings.push({
            id: `media-price:${item.uid}`,
            category: "media",
            severity: "warn",
            title: "Missing product price",
            detail: `${item.entry.title ?? item.uid} has no price_amount configured.`,
            locale: item.locale,
            entryUid: item.uid,
            contentType: "product",
          });
        } else {
          passed++;
        }
      }
    }

    // 4. Cross-release entry overlap / version-stacking detector
    const reportedOverlaps = new Set<string>();
    for (const item of rel.items) {
      const k = `${brand}:${item.contentType}:${item.uid}`;
      if (reportedOverlaps.has(k)) continue;
      reportedOverlaps.add(k);
      const list = touches.get(k) ?? [];
      if (list.length > 1) {
        const others = list
          .filter((t) => t.rel.uid !== rel.uid)
          .map((t) => `${t.rel.name} (${fmtShortUtc(t.rel.scheduledAt)})`);
        const entryTitle = String(item.entry?.title ?? item.uid);
        findings.push({
          id: `conflict:${item.contentType}:${item.uid}`,
          category: "conflict",
          severity: "warn",
          title: `Shared entry across ${list.length} releases`,
          detail: `${entryTitle} (${item.contentType}) is also pinned in ${others.join(", ")}. Pinned versions won't auto-merge earlier edits; use Branches or modular entries in production.`,
          locale: item.locale,
          entryUid: item.uid,
          contentType: item.contentType,
        });
      }
    }

    // Sort blockers first, then warnings
    findings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "fail" ? -1 : 1));
    const blockers = findings.filter((f) => f.severity === "fail").length;
    const warnings = findings.filter((f) => f.severity === "warn").length;
    const status: ReleaseReadinessAudit["status"] =
      blockers > 0 ? "blocked" : warnings > 0 ? "warnings" : "ready";

    out[rel.uid] = {
      releaseUid: rel.uid,
      status,
      blockers,
      warnings,
      passed,
      findings,
    };
  }

  return out;
}
