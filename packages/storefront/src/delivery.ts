// Server-side Contentstack Delivery API loader (EU, one environment, EN/FR/DE).
// Import this only from a brand's lib/data.ts, which is called only by server components. It reads the delivery token,
// so it must never be imported by a client component.
// There is no fallback: a missing configuration or a non-200 response throws. Nothing reads the CMA export.
import { addEditableTags } from "@contentstack/utils";
import { preferVisualImage, type StorefrontData } from "./index";

const TYPES = ["site_settings", "page", "product", "collection", "story", "home_personalization"] as const;
const CS_LOCALES = ["en-us", "fr-fr", "de-de"] as const;
const PAGE_SIZE = 100;
const REFERENCE_FIELDS = ["products", "stories", "collections", "related_products", "related_collections", "featured_products"] as const;
const SYSTEM_KEYS = new Set(["ACL", "_in_progress", "_version", "created_at", "created_by", "updated_at", "updated_by", "locale", "publish_details", "_metadata"]);

// Live Preview / Visual Editor / Timeline: the editor passes ?live_preview=<hash>&content_type_uid=&entry_uid=&preview_timestamp=&release_id=.
// The preview token is server-only (never sent to the browser). Without a token, or without a hash, the published Delivery path below is used.
export type PreviewParams = {
  live_preview?: string;
  content_type_uid?: string;
  entry_uid?: string;
  preview_timestamp?: string;
  release_id?: string;
};
const PREVIEW_HOST = "https://eu-rest-preview.contentstack.com/v3";

export type DeliveryConfig = {
  brand: string;
  region?: string;
  apiKey?: string;
  token?: string;
  environment?: string;
  previewToken?: string;
  livePreview?: boolean; // CONTENTSTACK_LIVE_PREVIEW=true: add field-level edit tags (data-cslp) to the entries
  preview?: PreviewParams;
  variantAliases?: string[]; // Personalize variant aliases for this request (applied to `home_personalization` only)
  // Solution Builder stacks: the languages and content types that stack really has. Defaults keep the three brand apps unchanged.
  locales?: readonly string[];
  types?: readonly string[];
};

type Resolved = { brand: string; host: string; apiKey: string; token: string; environment: string; previewToken?: string; preview?: PreviewParams; variantAliases?: string[] };

// Never includes the token in an error message.
function resolve(c: DeliveryConfig): Resolved {
  if (c.region !== "eu") throw new Error(`${c.brand}: CONTENTSTACK_REGION must be "eu" (got a different value or none)`);
  if (!c.apiKey || !c.token || !c.environment) {
    throw new Error(`${c.brand}: missing Delivery configuration (CONTENTSTACK_API_KEY, CONTENTSTACK_DELIVERY_TOKEN, CONTENTSTACK_ENVIRONMENT). No fallback is used.`);
  }
  return { brand: c.brand, host: "https://eu-cdn.contentstack.com/v3", apiKey: c.apiKey, token: c.token, environment: c.environment, previewToken: c.previewToken, preview: c.preview, variantAliases: c.variantAliases };
}

async function fetchType(cfg: Resolved, ct: string, csLocale: string): Promise<any[]> {
  const draft = !!(
    cfg.previewToken &&
    (cfg.preview?.live_preview || cfg.preview?.preview_timestamp || cfg.preview?.release_id)
  );
  const out: any[] = [];
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const qs = new URLSearchParams({ environment: cfg.environment, locale: csLocale, limit: String(PAGE_SIZE), skip: String(skip), include_dimension: "true" });
    let res: Response;
    if (draft) {
      const lpHash = cfg.preview!.live_preview || "init";
      qs.set("live_preview", lpHash);
      if (cfg.preview!.content_type_uid) qs.set("content_type_uid", cfg.preview!.content_type_uid);
      if (cfg.preview!.entry_uid) qs.set("entry_uid", cfg.preview!.entry_uid);
      const previewHeaders: Record<string, string> = {
        api_key: cfg.apiKey,
        preview_token: cfg.previewToken!,
        live_preview: lpHash,
      };
      if (cfg.preview!.preview_timestamp) previewHeaders.preview_timestamp = cfg.preview!.preview_timestamp;
      if (cfg.preview!.release_id) previewHeaders.release_id = cfg.preview!.release_id;
      if (ct === "home_personalization" && cfg.variantAliases?.length) {
        previewHeaders["x-cs-variant-uid"] = cfg.variantAliases.join(",");
      }
      res = await fetch(`${PREVIEW_HOST}/content_types/${ct}/entries?${qs}`, { headers: previewHeaders, cache: "no-store" });
      // A stale draft hash is refused (error 382): fall back to the published content instead of failing the page.
      if (!res.ok) return fetchType({ ...cfg, preview: undefined }, ct, csLocale);
    } else {
      const hasVariants = ct === "home_personalization" && Boolean(cfg.variantAliases?.length);
      const variants: Record<string, string> = hasVariants ? { "x-cs-variant-uid": cfg.variantAliases!.join(",") } : {};
      res = await fetch(`${cfg.host}/content_types/${ct}/entries?${qs}`, {
        headers: { api_key: cfg.apiKey, access_token: cfg.token, ...variants },
        ...(hasVariants
          ? { cache: "no-store" as const }
          : { next: { revalidate: 300, tags: [`contentstack-${cfg.brand}`] } }),
      });
    }
    if (!res.ok) throw new Error(`${cfg.brand}: Delivery ${ct} ${csLocale} returned HTTP ${res.status}`);
    const body = (await res.json()) as { entries?: any[] };
    const page = body.entries ?? [];
    out.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return out;
}

// Same shape the storefronts already consume: locales[cs-locale][type] = entries, references turned into { slug }, assets trimmed.
function clean(v: any): any {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") {
    if ("filename" in v && "url" in v && "content_type" in v) {
      return { uid: v.uid, url: v.url, filename: v.filename, content_type: v.content_type, title: v.title, description: v.description, dimensions: v.dimension ?? v.dimensions ?? null, file_size: v.file_size };
    }
    return Object.fromEntries(Object.entries(v).filter(([k]) => !SYSTEM_KEYS.has(k)).map(([k, x]) => [k, clean(x)]));
  }
  return v;
}

export async function loadStorefront(config: DeliveryConfig): Promise<StorefrontData> {
  const cfg = resolve(config);
  const LOCS: readonly string[] = config.locales ?? CS_LOCALES;
  const CTS: readonly string[] = config.types ?? TYPES;
  const jobs = LOCS.flatMap((loc) => CTS.map((ct) => ({ loc, ct })));
  const results = await Promise.all(jobs.map(({ loc, ct }) => fetchType(cfg, ct, loc)));
  const raw: Record<string, Record<string, any[]>> = {};
  jobs.forEach(({ loc, ct }, i) => ((raw[loc] ??= {})[ct] = results[i]));

  // uid -> slug across all locales, so references resolve the same way in every locale.
  const slugOf = new Map<string, string>();
  for (const loc of LOCS) for (const ct of CTS) for (const e of raw[loc][ct]) if (e.uid && e.slug) slugOf.set(`${ct}:${e.uid}`, e.slug);

  const locales: StorefrontData["locales"] = {};
  for (const loc of LOCS) {
    const byType: Record<string, any[]> = {};
    locales[loc] = byType as any;
    for (const ct of CTS) {
      byType[ct] = raw[loc][ct].map((e) => {
        if (config.livePreview) addEditableTags(e, ct, true, loc);
        const c = preferVisualImage(clean(e));
        for (const k of REFERENCE_FIELDS) {
          if (Array.isArray(e[k])) c[k] = e[k].map((x: any) => ({ slug: slugOf.get(`${x._content_type_uid}:${x.uid}`) ?? null }));
        }
        return c;
      });
    }
  }

  return {
    brand: cfg.brand,
    source: "contentstack-delivery-api",
    note: `Contentstack Delivery API, EU, environment "${cfg.environment}". Read on the server; no CMA export is used.`,
    exported_at: new Date().toISOString(),
    locales,
  };
}
