// Brand personalization (P3). Server-safe: no secrets. The audience is a DEMO attribute (`demo_audience`) chosen with the
// Inspector's selector; Contentstack Personalize decides the variant. This is not behavioral targeting.
import { bucket, type Entry, type Locale, type StorefrontData } from "./index";

export const PE_STATE_HEADER = "x-pe-state";
export const AUDIENCE_PARAM = "audience";
export const AUDIENCE_ATTRIBUTE = "demo_audience";
export const audienceCookie = (brand: string) => `pe-audience-${brand}`;

export const BRAND_AUDIENCES: Record<string, { key: string; name: string }[]> = {
  summit: [{ key: "trail_runners", name: "Trail Runners" }, { key: "mountain_explorers", name: "Mountain Explorers" }, { key: "winter_adventurers", name: "Winter Adventurers" }],
  maison: [{ key: "minimalist", name: "Minimalist" }, { key: "urban_creative", name: "Urban Creative" }, { key: "modern_classic", name: "Modern Classic" }],
  volt: [{ key: "competitive_gamers", name: "Competitive Gamers" }, { key: "creators", name: "Creators" }, { key: "pc_builders", name: "PC Builders" }],
};

// off = no Personalize project configured; idle = configured, no audience selected (default content, no evaluation);
// active = evaluated by the Personalize Edge API; editor = Live Preview / Visual Editor (personalization skipped); error = evaluation failed.
export type PzStatus = "off" | "idle" | "active" | "editor" | "error";
export type PzState = {
  status: PzStatus;
  audience: string | null; // key chosen with the selector; null = default
  aliases: string[]; // variant aliases returned by Personalize
  experiences: { shortUid: string; activeVariantShortUid: string | null }[];
  ms: number | null;
  error?: string;
};
export const EMPTY_PZ: PzState = { status: "off", audience: null, aliases: [], experiences: [], ms: null };

export function parsePzState(raw: string | null | undefined): PzState {
  try { return raw ? { ...EMPTY_PZ, ...JSON.parse(raw) } : EMPTY_PZ; } catch { return EMPTY_PZ; }
}

export type PersonalizationInfo = {
  project: string | null;
  experience: string | null;
  status: PzStatus;
  error?: string;
  audiences: { key: string; name: string }[];
  activeAudience: string | null;
  variant: { name: string; alias: string } | null;
  entry: { uid: string; title: string; contentType: string } | null;
  mode: "default" | "personalized";
  source: "manual" | "none";
  evaluatedMs: number | null;
};

function homeEntry(data: StorefrontData, locale: Locale): Entry | undefined {
  return bucket(data, locale, "home_personalization")[0];
}

/** True when Personalize (Edge SDK, Timeline/Visual Experience query param, or Preview API variant) resolved a non-default variant entry. */
function applied(entry: Entry | undefined, state: PzState): entry is Entry {
  if (!entry) return false;
  const entryAud = typeof entry.audience === "string" ? entry.audience.trim() : "";
  if (state.status === "active" && state.aliases.length > 0) {
    if (state.audience) return entryAud === state.audience;
    return Boolean(entryAud && entryAud !== "default");
  }
  if (state.status === "editor" && entryAud && entryAud !== "default" && Boolean(entry.headline)) {
    return true;
  }
  return false;
}

export function personalizeHome(o: { data: StorefrontData; locale: Locale; hero: Entry | undefined; products: Entry[]; defaultFeatured: Entry[]; state: PzState }) {
  const entry = homeEntry(o.data, o.locale);
  if (!applied(entry, o.state) || !o.hero) return { hero: o.hero, featured: o.defaultFeatured, personalized: false as const };
  const heroImage = entry.hero_image?.url ? entry.hero_image : o.hero.image?.image;
  const picked = ((entry.featured_products ?? []) as { slug?: string | null }[]).map((r) => o.products.find((p) => p.slug === r.slug)).filter((p): p is Entry => !!p);
  const hero: Entry = {
    ...o.hero, eyebrow: entry.eyebrow, headline: entry.headline, headline_accent: undefined, subtitle: entry.description,
    image: { ...(o.hero.image ?? {}), image: heroImage, alt: entry.alt || o.hero.image?.alt },
    cta_primary: { ...(o.hero.cta_primary ?? {}), label: entry.cta_label, href_override: entry.cta_url },
    $: { ...(o.hero.$ ?? {}), eyebrow: entry.$?.eyebrow, headline: entry.$?.headline, subtitle: entry.$?.description },
  };
  return { hero, featured: picked.length ? picked : o.defaultFeatured, personalized: true as const };
}

export function describePersonalization(o: { data: StorefrontData; locale: Locale; brand: string; state: PzState; project?: string | null; experience?: string | null }): PersonalizationInfo {
  const entry = homeEntry(o.data, o.locale);
  const audiences = BRAND_AUDIENCES[o.brand] ?? [];
  const isApplied = applied(entry, o.state);
  const resolvedAudience = o.state.audience ?? (isApplied && typeof entry?.audience === "string" ? entry.audience : null);
  const aud = audiences.find((a) => a.key === resolvedAudience);
  return {
    project: o.project ?? null, experience: o.experience ?? null, status: o.state.status, error: o.state.error, audiences,
    activeAudience: resolvedAudience, source: resolvedAudience ? "manual" : "none",
    variant: isApplied && aud ? { name: aud.name, alias: o.state.aliases[0] ?? "preview" } : null,
    entry: entry ? { uid: String(entry.uid ?? ""), title: String(entry.title ?? ""), contentType: "home_personalization" } : null,
    mode: isApplied ? "personalized" : "default", evaluatedMs: o.state.ms,
  };
}
