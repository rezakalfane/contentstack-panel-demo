import "server-only";
import { assetUrl, bucket, type Asset, type StorefrontData } from "@storefront/core";
import { getBrand } from "@/lib/data";
import { csLinks } from "@/lib/hub/domain/cs-links";
import { graphStats } from "@/lib/hub/domain/graph";
import { RULES } from "@/lib/hub/domain/rules";
import { analyzeSchemas } from "@/lib/hub/domain/schema-governance";
import { buildSeoView } from "@/lib/hub/scan/seo-view";
import { buildView } from "@/lib/hub/scan/view";
import { contentstackLinkBase, getEnv } from "@/lib/hub/security/env";
import { getDemoSnapshot } from "@/lib/hub/server/data";
import { readDoc, store, writeDoc } from "@/lib/hub/store/store";
import { getHubStack } from "@/lib/hub/stacks";
import { auditParityMatrix } from "@/lib/parity-radar";
import { loadLiveTimeline, readCachedTimeline } from "@/lib/timeline-server";
import { auditReleases, type BrandId, type TimelineRelease } from "@/lib/timeline-types";
import type {
  HubWidgetPayload,
  TimelineWidgetPayload,
  WidgetGuardrailItem,
  WidgetParityRow,
  WidgetReleaseCard,
} from "./types";

const TIMELINE_CACHE_KEY = "widget-timeline-v1";
const TIMELINE_CACHE_TTL_MS = 15 * 60_000;

const BRAND_DEFAULT_THUMB: Record<BrandId, string> = {
  summit: "/presentation/summit/hero.jpg",
  maison: "/api/brand-asset/maison/hero.jpg",
  volt: "/api/brand-asset/volt/hero.jpg",
};

const PALETTE = ["#6C5CE7", "#0284C7", "#0D945D", "#D97706", "#DB2777", "#4F46E5", "#0891B2"];

function imgOf(v: unknown): string | undefined {
  return assetUrl(v as Asset) ?? undefined;
}

function pickReleaseThumb(rel: TimelineRelease, brand: BrandId): string {
  // 1. Live DAM asset attached to the release
  const damAsset = rel.assets?.find((a) => a.url && /\.(jpg|jpeg|png|webp|avif)(\?|$)/i.test(a.url));
  if (damAsset?.url) return damAsset.url;

  // 2. Live image inside release entries
  for (const item of rel.items) {
    const e = item.entry as Record<string, unknown> | undefined;
    if (!e) continue;
    const direct = imgOf(e.cover) || imgOf(e.image) || imgOf(e.visual_image) || imgOf(e.hero_image);
    if (direct) return direct;
    const comps = Array.isArray(e.components) ? e.components : [];
    for (const c of comps) {
      const hero = (c as Record<string, Record<string, unknown>>)?.hero;
      const u = hero ? imgOf(hero.image) : undefined;
      if (u) return u;
    }
  }

  // 3. Semantic Launchpad presentation visual fallback
  const n = rel.name.toLowerCase();
  if (n.includes("winter") || n.includes("january")) return "/presentation/summit/ski-snow.jpg";
  if (n.includes("vanoise") || n.includes("trek")) return "/presentation/summit/mont-blanc-trek.webp";
  if (n.includes("resort")) return "/api/brand-asset/maison/hero.jpg";
  if (n.includes("minimalist")) return "/api/brand-asset/maison/editorial.jpg";
  if (n.includes("creator")) return "/api/brand-asset/volt/story-desk-setup.jpg";
  if (n.includes("esport")) return "/api/brand-asset/volt/hero.jpg";
  return BRAND_DEFAULT_THUMB[brand];
}

function buildEntryThumbIndex(data: StorefrontData | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!data) return map;
  for (const ct of ["page", "product", "collection", "story"] as const) {
    for (const entry of bucket(data, "en", ct)) {
      const e = entry as Record<string, unknown>;
      const uid = typeof e.uid === "string" ? e.uid : "";
      const title = typeof e.title === "string" ? e.title.toLowerCase() : "";
      let img = imgOf(e.image) || imgOf(e.visual_image) || imgOf(e.cover) || imgOf(e.hero_image);
      if (!img && Array.isArray(e.components)) {
        for (const c of e.components) {
          const hero = (c as Record<string, Record<string, unknown>>)?.hero;
          const u = hero ? imgOf(hero.image) : undefined;
          if (u) {
            img = u;
            break;
          }
        }
      }
      if (img) {
        if (uid) map.set(uid, img);
        if (title) map.set(title, img);
      }
    }
  }
  return map;
}

function pickEntryThumb(opts: {
  uid?: string;
  title?: string;
  contentType?: string;
  index: Map<string, string>;
}): string {
  if (opts.uid && opts.index.has(opts.uid)) return opts.index.get(opts.uid)!;
  const t = (opts.title ?? "").toLowerCase();
  if (t && opts.index.has(t)) return opts.index.get(t)!;
  if (t.includes("jacket") || t.includes("shell")) return "/presentation/summit/products/alpine-pro-shell-jacket.webp";
  if (t.includes("boot")) return "/presentation/summit/products/summit-hike-pro-boots.webp";
  if (t.includes("backpack") || t.includes("35l")) return "/presentation/summit/products/summit-trail-35l-backpack.webp";
  if (t.includes("watch") || t.includes("gps")) return "/presentation/summit/products/summit-trail-gps-watch.webp";
  if (t.includes("tent") || t.includes("camp")) return "/presentation/summit/products/basecamp-3-tent.jpg";
  if (t.includes("vanoise") || t.includes("mont blanc") || t.includes("biodiversity")) return "/presentation/summit/mont-blanc-trek.webp";
  if (t.includes("ski") || t.includes("winter")) return "/presentation/summit/ski-snow.jpg";
  if (t.includes("hik")) return "/presentation/summit/hiking.jpg";
  if (t.includes("bik") || t.includes("vélo") || t.includes("velo")) return "/presentation/summit/biking.jpg";
  if (opts.contentType === "story" || opts.contentType === "editorial_brief") return "/presentation/summit/mont-blanc-trek.webp";
  if (opts.contentType === "product") return "/presentation/summit/products/alpine-pro-shell-jacket.webp";
  if (opts.contentType === "collection") return "/presentation/summit/hiking.jpg";
  return "/presentation/summit/hero.jpg";
}

export async function loadTimelineWidgetData(refresh = false): Promise<TimelineWidgetPayload> {
  if (!refresh) {
    const cached = await readDoc<TimelineWidgetPayload>(TIMELINE_CACHE_KEY);
    const liveTimelineCache = readCachedTimeline("all");
    const timelineIsFresher =
      Boolean(liveTimelineCache?.fetchedAt) &&
      (!cached?.fetchedAt || Date.parse(liveTimelineCache!.fetchedAt) > Date.parse(cached.fetchedAt));
    if (
      cached &&
      cached.enabled &&
      !timelineIsFresher &&
      Date.now() - Date.parse(cached.fetchedAt) < TIMELINE_CACHE_TTL_MS
    ) {
      return { ...cached, cached: true };
    }
  }

  const [summitData, timeline] = await Promise.all([
    getBrand().catch(() => null),
    loadLiveTimeline({ scope: "all", refresh }).catch(() => null),
  ]);

  if (!timeline || !timeline.enabled) {
    // Serve stale disk cache if available so the Dashboard still renders instantly offline / expired CLI
    const stale = await readDoc<TimelineWidgetPayload>(TIMELINE_CACHE_KEY);
    if (stale && stale.enabled) return { ...stale, cached: true };
    return {
      fetchedAt: new Date().toISOString(),
      cached: false,
      enabled: false,
      reason: timeline?.reason ?? "No active Contentstack CLI session (`csdx auth:login`).",
      appHost: "eu-app.contentstack.com",
      releases: [],
      guardrails: [],
      guardrailSummary: { totalBlockers: 0, totalWarnings: 0, readyReleases: 0, totalReleases: 0 },
      parity: [],
    };
  }

  const appHost = timeline.appHost || "eu-app.contentstack.com";
  const brands = timeline.brands ?? [];
  const brandById = new Map(brands.map((b) => [b.id, b]));
  const audits = auditReleases(timeline.releases);
  const thumbIndex = buildEntryThumbIndex(summitData);

  const releases: WidgetReleaseCard[] = [...timeline.releases]
    .sort((a, b) => a.scheduledMs - b.scheduledMs)
    .map((rel) => {
      const brand: BrandId = rel.brand ?? "summit";
      const meta = brandById.get(brand);
      const audit = audits[rel.uid];
      return {
        uid: rel.uid,
        name: rel.name,
        description: rel.description || rel.summary,
        scheduledAt: rel.scheduledAt,
        scheduledMs: rel.scheduledMs,
        brand,
        brandLabel: meta?.label ?? brand.toUpperCase(),
        brandAccent: meta?.accent ?? "#6C5CE7",
        stackKey: rel.stackKey ?? meta?.stackKey ?? process.env.CONTENTSTACK_API_KEY ?? "",
        itemCount: rel.itemCount,
        thumb: pickReleaseThumb(rel, brand),
        status: audit?.status ?? "ready",
        blockers: audit?.blockers ?? 0,
        warnings: audit?.warnings ?? 0,
        note: rel.description || rel.summary || `${rel.itemCount} scheduled items`,
      };
    });

  const guardrails: WidgetGuardrailItem[] = [];
  let totalBlockers = 0;
  let totalWarnings = 0;
  let readyReleases = 0;

  for (const rel of timeline.releases) {
    const audit = audits[rel.uid];
    if (!audit) continue;
    totalBlockers += audit.blockers;
    totalWarnings += audit.warnings;
    if (audit.status === "ready") readyReleases++;

    const brand: BrandId = rel.brand ?? "summit";
    const meta = brandById.get(brand);
    const stackKey = rel.stackKey ?? meta?.stackKey ?? process.env.CONTENTSTACK_API_KEY ?? "";

    for (const f of audit.findings) {
      if (f.severity !== "fail" && f.severity !== "warn") continue;
      const missingMedia = f.category === "media" && /missing/i.test(f.title);
      const fixHref =
        f.entryUid && f.contentType && f.locale && f.category !== "conflict"
          ? `https://${appHost}/#!/stack/${stackKey}/content-type/${f.contentType}/${f.locale}/entry/${f.entryUid}/edit?branch=main`
          : undefined;

      guardrails.push({
        id: `${rel.uid}:${f.id}`,
        severity: f.severity,
        category:
          f.category === "workflow"
            ? "Workflow"
            : f.category === "brand-check"
              ? "Brand Check"
              : f.category === "media"
                ? "Media"
                : "Overlap",
        brand,
        brandLabel: meta?.label ?? brand.toUpperCase(),
        locale: f.locale ? f.locale.slice(0, 2).toUpperCase() : "ALL",
        title: f.title,
        detail: f.detail,
        releaseName: rel.name,
        thumb: missingMedia
          ? null
          : pickEntryThumb({ uid: f.entryUid, title: f.detail, contentType: f.contentType, index: thumbIndex }),
        missingMedia,
        fixHref,
      });
    }
  }
  guardrails.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "fail" ? -1 : 1));

  // Cross-Brand × Locale Parity Pulse
  let parity: WidgetParityRow[] = [];
  if (summitData && brands.length > 0) {
    const matrix = auditParityMatrix({
      baseData: summitData,
      baseDataByBrand: timeline.baseDataByBrand,
      brands,
      releases: timeline.releases,
      includeScheduled: true,
      appHost,
    });
    parity = brands.map((b) => {
      const en = matrix.byKey[`${b.id}:en`];
      const fr = matrix.byKey[`${b.id}:fr`];
      const de = matrix.byKey[`${b.id}:de`];
      const totalHotspots = (en?.blockers ?? 0) + (fr?.blockers ?? 0) + (de?.blockers ?? 0) + (fr?.warnings ?? 0) + (de?.warnings ?? 0);
      const pins: { x: number; y: number; hot: boolean }[] = [];
      if ((fr?.blockers ?? 0) + (de?.blockers ?? 0) > 0) pins.push({ x: 28, y: 42, hot: true });
      if ((fr?.warnings ?? 0) + (de?.warnings ?? 0) > 0) pins.push({ x: 70, y: 62, hot: false });
      if (pins.length === 0 && totalHotspots > 0) pins.push({ x: 52, y: 48, hot: false });

      return {
        brand: b.id,
        label: b.label,
        accent: b.accent,
        thumb: BRAND_DEFAULT_THUMB[b.id],
        en: { score: en?.score ?? 100, blockers: en?.blockers ?? 0, warnings: en?.warnings ?? 0 },
        fr: { score: fr?.score ?? 100, blockers: fr?.blockers ?? 0, warnings: fr?.warnings ?? 0 },
        de: { score: de?.score ?? 100, blockers: de?.blockers ?? 0, warnings: de?.warnings ?? 0 },
        totalHotspots,
        pins,
      };
    });
  }

  const payload: TimelineWidgetPayload = {
    fetchedAt: new Date().toISOString(),
    cached: false,
    enabled: true,
    appHost,
    releases,
    guardrails: guardrails.slice(0, 8),
    guardrailSummary: {
      totalBlockers,
      totalWarnings,
      readyReleases,
      totalReleases: timeline.releases.length,
    },
    parity,
  };

  await writeDoc(TIMELINE_CACHE_KEY, payload);
  return payload;
}

export async function loadHubWidgetData(): Promise<HubWidgetPayload> {
  const stack = getHubStack("summit");
  const env = getEnv();
  const liveData = await store.read("live", "summit");
  const useLive = Boolean(liveData.snapshot);
  const mode: "live" | "demo" = useLive ? "live" : "demo";
  const snapshot = useLive ? liveData.snapshot! : await getDemoSnapshot();
  const proposals = useLive ? Object.values(liveData.proposals) : Object.values((await store.read("demo")).proposals);
  const history = useLive ? liveData.history ?? [] : [];
  const links = useLive ? contentstackLinkBase(env, "summit") : null;

  const summitStorefront = await getBrand().catch(() => null);
  const thumbIndex = buildEntryThumbIndex(summitStorefront);

  const view = buildView(snapshot, proposals, new Date());
  const seoView = buildSeoView(snapshot, proposals, new Date());

  // 1. Localization widget data
  const localization = {
    overallPct: view.kpis.overall.percent,
    openCount: view.kpis.openIssues,
    perLocale: view.kpis.perLocale.map((r) => ({
      code: r.locale.toUpperCase(),
      name: r.name,
      pct: r.cell.percent,
      complete: r.cell.complete,
      eligible: r.cell.eligible,
    })),
    queue: view.open.slice(0, 5).map((d) => ({
      id: d.id,
      title: d.title,
      fieldLabel: d.fieldLabel,
      contentTypeTitle: d.contentTypeTitle,
      locale: d.pointer.locale.toUpperCase(),
      severity: d.severity,
      thumb: pickEntryThumb({
        uid: d.pointer.entryUid,
        title: d.title,
        contentType: d.pointer.contentTypeUid,
        index: thumbIndex,
      }),
      editHref: links ? csLinks.entry(links, d.pointer.contentTypeUid, d.pointer.locale, d.pointer.entryUid) : undefined,
    })),
  };

  // 2. Content health widget data
  const basePct = view.kpis.overall.percent ?? 90;
  const trend =
    history.length >= 2
      ? history.slice(-6).map((h) => ({
          label: new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
          value: h.coverage ?? basePct,
        }))
      : [
          { label: "S-3", value: Math.max(40, basePct - 6) },
          { label: "S-2", value: Math.max(40, basePct - 3) },
          { label: "S-1", value: Math.max(40, basePct - 1) },
          { label: "Now", value: basePct },
        ];

  const ruleTone = (id: string, count: number): "danger" | "amber" | "info" | "success" => {
    if (count === 0) return "success";
    if (id === "LOC-001" || id === "LOC-004") return "danger";
    if (id === "PUB-001") return "info";
    return "amber";
  };

  const health = {
    score: view.kpis.health,
    blockers: view.kpis.blockers,
    openIssues: view.kpis.openIssues,
    trend,
    rules: Object.entries(RULES)
      .slice(0, 4)
      .map(([id, r]) => {
        const count = view.kpis.byRule[id] ?? 0;
        return { id, title: r.title, count, tone: ruleTone(id, count) };
      }),
  };

  // 3. SEO & AI Discoverability widget data
  const seoOpen = seoView?.open ?? [];
  const topProposable = seoOpen.find((f) => f.proposable) ?? seoOpen[0] ?? null;
  const seo = {
    seoScore: seoView?.scores.seo ?? null,
    aiScore: seoView?.scores.ai ?? null,
    quickWins: seoOpen.filter((f) => f.proposable).length,
    topQuickWin: topProposable
      ? {
          id: topProposable.id,
          ruleId: topProposable.ruleId,
          title: topProposable.title,
          message: topProposable.message,
          thumb: pickEntryThumb({
            uid: topProposable.entryUid,
            title: topProposable.title,
            contentType: topProposable.contentTypeUid,
            index: thumbIndex,
          }),
        }
      : null,
    byType: (seoView?.byType ?? []).slice(0, 5).map((t) => ({
      uid: t.uid,
      title: t.title,
      seo: t.seo,
      ai: t.ai,
      open: t.open,
    })),
  };

  // 4. Blast Radius & Reference Watchlist widget data
  const gStats = snapshot.graph ? graphStats(snapshot.graph) : null;
  const issueCountByEntry = new Map<string, number>();
  for (const d of view.open) {
    const k = `${d.pointer.contentTypeUid}/${d.pointer.entryUid}`;
    issueCountByEntry.set(k, (issueCountByEntry.get(k) ?? 0) + 1);
  }
  const blastRadius = {
    entries: gStats?.entries ?? snapshot.sourceEntryCount,
    assets: gStats?.assets ?? 0,
    edges: gStats?.edges ?? 0,
    brokenCount: gStats?.broken.length ?? 0,
    orphanCount: gStats?.orphans.length ?? 0,
    hubs: (gStats?.hubs ?? []).slice(0, 4).map((h, i) => ({
      id: h.node.id,
      title: h.node.title,
      contentTypeTitle: h.node.contentTypeTitle ?? "Entry",
      transitive: h.transitive,
      direct: h.direct,
      color: PALETTE[i % PALETTE.length]!,
      issues: issueCountByEntry.get(h.node.id) ?? 0,
      thumb: pickEntryThumb({
        uid: h.node.uid,
        title: h.node.title,
        contentType: h.node.contentTypeUid,
        index: thumbIndex,
      }),
      editHref:
        links && h.node.contentTypeUid
          ? csLinks.entry(links, h.node.contentTypeUid, snapshot.masterLocale, h.node.uid)
          : undefined,
    })),
  };

  // 5. Schema Governance widget data
  const schemaAnalysis =
    snapshot.schemas && snapshot.fieldUsage
      ? analyzeSchemas({
          schemas: snapshot.schemas,
          usage: snapshot.fieldUsage,
          graph: snapshot.graph,
          localeCount: snapshot.locales.length,
        })
      : null;

  const topOverlap = schemaAnalysis?.similarity.find((s) => s.shared.length >= 2) ?? null;
  const typeThumbs = (uid: string): string[] => {
    if (uid === "product") {
      return [
        "/presentation/summit/products/alpine-pro-shell-jacket.webp",
        "/presentation/summit/products/summit-hike-pro-boots.webp",
        "/presentation/summit/products/summit-trail-35l-backpack.webp",
      ];
    }
    if (uid === "story" || uid === "editorial_brief") {
      return ["/presentation/summit/mont-blanc-trek.webp", "/presentation/summit/camping.jpg"];
    }
    if (uid === "collection") {
      return ["/presentation/summit/hiking.jpg", "/presentation/summit/ski-snow.jpg", "/presentation/summit/biking.jpg"];
    }
    return ["/presentation/summit/hero.jpg", "/presentation/summit/ski-snow.jpg"];
  };

  const schema = {
    score: schemaAnalysis?.score ?? null,
    typesCount: schemaAnalysis?.totals.types ?? snapshot.contentTypes.length,
    fieldsCount: schemaAnalysis?.totals.fields ?? 0,
    globalFieldCandidates: schemaAnalysis?.similarity.filter((s) => s.shared.length >= 2).length ?? 0,
    topOverlapLabel: topOverlap ? `${topOverlap.shared.length} shared fields (${topOverlap.a} ↔ ${topOverlap.b})` : null,
    topTypes: [...(schemaAnalysis?.types ?? [])]
      .sort((a, b) => b.risk.score - a.risk.score)
      .slice(0, 3)
      .map((t) => {
        const leafRows = t.fieldRows.filter((r) => r.total > 0);
        const filledPct = leafRows.length
          ? Math.round((100 * leafRows.reduce((s, r) => s + r.filled / r.total, 0)) / leafRows.length)
          : 100;
        return {
          uid: t.uid,
          title: t.title,
          entries: t.entries,
          fields: t.fields,
          filledPct,
          riskScore: t.risk.score,
          riskBand: t.risk.band,
          note: `${t.inbound.entries} inbound refs · ${t.findings} finding${t.findings === 1 ? "" : "s"}`,
          thumbs: typeThumbs(t.uid),
        };
      }),
  };

  return {
    fetchedAt: new Date().toISOString(),
    mode,
    stackLabel: mode === "live" ? stack.label : "DEMO",
    stackName: mode === "live" ? stack.stackName : "sample-fixtures",
    completedAt: snapshot.completedAt,
    sourceEntryCount: snapshot.sourceEntryCount,
    masterLocale: snapshot.masterLocale,
    links,
    localization,
    health,
    seo,
    blastRadius,
    schema,
  };
}
