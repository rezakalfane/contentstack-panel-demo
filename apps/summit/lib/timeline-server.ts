// Server-only live CMA loader (imported by app/api/timeline/route.ts, Calendar, Radar, Compare, and Widgets).
import { execSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { preferVisualImage, type StorefrontData } from "@storefront/core";
import type {
  BrandId,
  BrandMeta,
  BucketType,
  TimelineApiResponse,
  TimelineDeltaItem,
  TimelineRelease,
} from "./timeline-types";

const BRAND_STACKS: readonly BrandMeta[] = [
  {
    id: "summit",
    label: "SUMMIT",
    stackName: "summit-experience",
    stackKey: process.env.CONTENTSTACK_API_KEY ?? "",
    accent: "#6C5CE7",
    storefrontUrl: "http://localhost:3002",
  },
  {
    id: "maison",
    label: "MAISON",
    stackName: "maison-experience",
    stackKey: process.env.MAISON_CONTENTSTACK_API_KEY ?? "",
    accent: "#B45309",
    storefrontUrl: "https://maison-experience.vercel.app",
  },
  {
    id: "volt",
    label: "VOLT",
    stackName: "volt-experience",
    stackKey: process.env.VOLT_CONTENTSTACK_API_KEY ?? "",
    accent: "#0284C7",
    storefrontUrl: "https://volt-experience.vercel.app",
  },
];

const CMA_BASE = "https://eu-api.contentstack.com/v3";
const SUPPORTED_TYPES = new Set<BucketType>([
  "site_settings",
  "page",
  "product",
  "collection",
  "story",
  "home_personalization",
]);
const SYSTEM_KEYS = new Set([
  "ACL",
  "_in_progress",
  "_version",
  "created_at",
  "created_by",
  "updated_at",
  "updated_by",
  "locale",
  "publish_details",
  "_metadata",
  "_rules",
  "_workflow",
]);
const ASSET_FIELD_KEYS = new Set(["image", "visual_image", "og_image", "hero_image", "file", "asset"]);
const CACHE_DIR = path.join(process.cwd(), ".hub-data");

type CmaAuth = { headerName: "authorization" | "authtoken"; value: string };

const g = globalThis as unknown as {
  __timelineCache?: Map<string, TimelineApiResponse>;
  __timelineInflight?: Map<string, Promise<TimelineApiResponse>>;
};
const memoryCache = () => (g.__timelineCache ??= new Map());
const inflightLoads = () => (g.__timelineInflight ??= new Map());

let cachedCliToken: { token: string | null; checkedAt: number } | null = null;

function cacheFilePath(scope: "summit" | "all"): string {
  return path.join(CACHE_DIR, `timeline-cache-${scope}.json`);
}

export function readCachedTimeline(scope: "summit" | "all"): TimelineApiResponse | null {
  const mem = memoryCache().get(scope);
  if (mem && mem.enabled) return mem;
  try {
    const raw = fs.readFileSync(cacheFilePath(scope), "utf8");
    const parsed = JSON.parse(raw) as TimelineApiResponse;
    if (parsed && parsed.enabled && Array.isArray(parsed.releases)) {
      memoryCache().set(scope, parsed);
      return parsed;
    }
  } catch {
    // No disk cache yet.
  }
  return null;
}

function writeCachedTimeline(scope: "summit" | "all", value: TimelineApiResponse) {
  memoryCache().set(scope, value);
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const file = cacheFilePath(scope);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch {
    // Fallback to in-memory cache if filesystem is read-only.
  }
}

function readCliAuthtoken(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  if (cachedCliToken && Date.now() - cachedCliToken.checkedAt < 60_000) {
    return cachedCliToken.token;
  }
  try {
    const globalRoot = execSync("npm root -g", {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
    })
      .toString()
      .trim();
    const req = createRequire(path.join(globalRoot, "@contentstack/cli/package.json"));
    const token = req("@contentstack/cli-utilities").configHandler.get("authtoken") || null;
    cachedCliToken = { token, checkedAt: Date.now() };
    return token;
  } catch {
    cachedCliToken = { token: null, checkedAt: Date.now() };
    return null;
  }
}

function resolveCmaAuth(): CmaAuth | null {
  const mgmt = process.env.CONTENTSTACK_MANAGEMENT_TOKEN?.trim();
  if (mgmt) return { headerName: "authorization", value: mgmt };
  const auth = process.env.CONTENTSTACK_AUTHTOKEN?.trim();
  if (auth) return { headerName: "authtoken", value: auth };
  const cli = readCliAuthtoken();
  if (cli) return { headerName: "authtoken", value: cli };
  return null;
}

async function cmaGet<T>(apiKey: string, auth: CmaAuth, apiPath: string): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${CMA_BASE}${apiPath}`, {
      headers: {
        api_key: apiKey,
        [auth.headerName]: auth.value,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      continue;
    }
    if (!res.ok) return null;
    return (await res.json()) as T;
  }
  return null;
}

async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

function isAssetUid(v: unknown): v is string {
  return typeof v === "string" && v.length >= 8 && (v.startsWith("blt") || v.startsWith("am"));
}

function findRawAssetUids(node: unknown, out: Set<string>) {
  if (Array.isArray(node)) {
    node.forEach((n) => findRawAssetUids(n, out));
    return;
  }
  if (!node || typeof node !== "object") return;
  const o = node as Record<string, unknown>;
  for (const [k, v] of Object.entries(o)) {
    if (ASSET_FIELD_KEYS.has(k)) {
      if (isAssetUid(v)) {
        out.add(v);
        continue;
      }
      if (Array.isArray(v)) {
        for (const el of v) {
          if (isAssetUid(el)) out.add(el);
          else findRawAssetUids(el, out);
        }
        continue;
      }
    }
    findRawAssetUids(v, out);
  }
}

function trimAsset(a: Record<string, any>) {
  return {
    uid: a.uid,
    url: a.url,
    filename: a.filename,
    content_type: a.content_type,
    title: a.title,
    description: a.description,
    dimensions: a.dimension ?? a.dimensions ?? null,
    file_size: a.file_size,
  };
}

function cleanEntry(node: any, assetsByUid: Map<string, ReturnType<typeof trimAsset>>): any {
  if (Array.isArray(node)) return node.map((x) => cleanEntry(x, assetsByUid));
  if (!node || typeof node !== "object") return node;

  // Already expanded CMA asset object
  if ("filename" in node && "url" in node && "content_type" in node) {
    return trimAsset(node);
  }

  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(node)) {
    if (SYSTEM_KEYS.has(k)) continue;
    if (ASSET_FIELD_KEYS.has(k) && isAssetUid(v) && assetsByUid.has(v)) {
      out[k] = assetsByUid.get(v);
    } else {
      out[k] = cleanEntry(v, assetsByUid);
    }
  }
  return out;
}

function summariseRelease(items: TimelineDeltaItem[]): string {
  const counts = new Map<string, Set<string>>();
  for (const it of items) {
    const set = counts.get(it.contentType) ?? new Set<string>();
    set.add(it.uid);
    counts.set(it.contentType, set);
  }
  const parts: string[] = [];
  for (const [ct, uids] of counts.entries()) {
    const label = ct === "page" ? "home page" : ct;
    parts.push(`${uids.size} ${label}${uids.size > 1 && ct !== "page" ? "s" : ""}`);
  }
  return parts.join(" · ") || "Scheduled update";
}

export async function loadLiveTimeline(
  opts: { refresh?: boolean; scope?: "summit" | "all" } = {},
): Promise<TimelineApiResponse> {
  const scope = opts.scope ?? "summit";
  if (!opts.refresh) {
    const cached = readCachedTimeline(scope);
    if (cached) {
      return { ...cached, cached: true };
    }
  }
  const existing = inflightLoads().get(scope);
  if (!opts.refresh && existing) {
    return existing;
  }
  const job = fetchLiveTimelineUncached(scope).finally(() => {
    if (inflightLoads().get(scope) === job) inflightLoads().delete(scope);
  });
  inflightLoads().set(scope, job);
  return job;
}

async function fetchStackReleases(
  brand: BrandMeta,
  auth: CmaAuth,
  environment: string,
): Promise<{ ok: boolean; releases: TimelineRelease[]; baseData?: StorefrontData }> {
  const apiKey = brand.stackKey;
  const [envData, relData] = await Promise.all([
    cmaGet<{ environments?: Array<{ name: string; uid: string }> }>(apiKey, auth, "/environments"),
    cmaGet<{ releases?: Array<Record<string, any>> }>(apiKey, auth, "/releases"),
  ]);

  if (!relData?.releases) {
    return { ok: false, releases: [] };
  }

  const envUid = envData?.environments?.find((e) => e.name === environment)?.uid;

  const scheduledRaw: Array<{ raw: Record<string, any>; scheduledAt: string; envName: string }> = [];
  for (const rel of relData.releases) {
    if (rel.archived) continue;
    const statuses: Array<Record<string, any>> = Array.isArray(rel.status) ? rel.status : [];
    const match =
      statuses.find((s) => s.status === "scheduled" && s.scheduled_at && (!envUid || s.environment === envUid)) ??
      statuses.find((s) => s.status === "scheduled" && s.scheduled_at);
    if (!match) continue;
    const matchedEnvName =
      envData?.environments?.find((e) => e.uid === match.environment)?.name ?? environment;
    scheduledRaw.push({ raw: rel, scheduledAt: String(match.scheduled_at), envName: matchedEnvName });
  }

  scheduledRaw.sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));

  const releases = await mapLimit(scheduledRaw, 2, async ({ raw, scheduledAt, envName }) => {
    const itemsRes = await cmaGet<{ items?: Array<Record<string, any>> }>(
      apiKey,
      auth,
      `/releases/${raw.uid}/items`,
    );
    const rawItems = itemsRes?.items ?? [];

    const assetMap = new Map<string, ReturnType<typeof trimAsset>>();
    const assetItems = rawItems.filter((it) => it.content_type_uid === "built_io_upload" && it.uid);
    await mapLimit(assetItems, 4, async (it) => {
      const verQ = it.version ? `?version=${it.version}` : "";
      const a = await cmaGet<{ asset?: Record<string, any> }>(apiKey, auth, `/assets/${it.uid}${verQ}`);
      if (a?.asset) assetMap.set(it.uid, trimAsset(a.asset));
    });

    const entryRawItems = rawItems.filter(
      (it) => SUPPORTED_TYPES.has(it.content_type_uid as BucketType) && it.uid && it.locale,
    );

    const fetchedEntries = await mapLimit(entryRawItems, 4, async (it) => {
      if (it.action === "unpublish") {
        return {
          uid: String(it.uid),
          contentType: it.content_type_uid as BucketType,
          locale: String(it.locale),
          version: Number(it.version ?? 1),
          action: "unpublish" as const,
        };
      }
      const qs = new URLSearchParams({ locale: String(it.locale), include_workflow: "true" });
      if (it.version) qs.set("version", String(it.version));
      const res = await cmaGet<{ entry?: Record<string, any> }>(
        apiKey,
        auth,
        `/content_types/${it.content_type_uid}/entries/${it.uid}?${qs}`,
      );
      return {
        uid: String(it.uid),
        contentType: it.content_type_uid as BucketType,
        locale: String(it.locale),
        version: Number(it.version ?? 1),
        action: "publish" as const,
        rawEntry: res?.entry,
      };
    });

    const extraAssetUids = new Set<string>();
    for (const fe of fetchedEntries) {
      if ("rawEntry" in fe && fe.rawEntry) findRawAssetUids(fe.rawEntry, extraAssetUids);
    }
    const missingAssets = Array.from(extraAssetUids).filter((u) => !assetMap.has(u));
    if (missingAssets.length) {
      await mapLimit(missingAssets, 4, async (uid) => {
        const a = await cmaGet<{ asset?: Record<string, any> }>(apiKey, auth, `/assets/${uid}`);
        if (a?.asset) assetMap.set(uid, trimAsset(a.asset));
      });
    }

    const deltaItems: TimelineDeltaItem[] = [];
    for (const fe of fetchedEntries) {
      if (fe.action === "unpublish") {
        deltaItems.push(fe);
      } else if (fe.rawEntry) {
        const wf = fe.rawEntry._workflow;
        const workflowStage =
          wf && typeof wf === "object" && typeof wf.name === "string"
            ? {
                uid: String(wf.uid ?? ""),
                name: String(wf.name),
                color: typeof wf.color === "string" ? wf.color : undefined,
                dueDate: typeof wf.due_date === "string" ? wf.due_date : undefined,
              }
            : undefined;
        const cleaned = preferVisualImage(cleanEntry(fe.rawEntry, assetMap));
        deltaItems.push({
          uid: fe.uid,
          contentType: fe.contentType,
          locale: fe.locale,
          version: fe.version,
          action: "publish",
          entry: cleaned,
          workflowStage,
        });
      }
    }

    const releaseAssets = assetItems
      .map((it) => {
        const a = assetMap.get(it.uid);
        if (!a) return null;
        return {
          uid: String(it.uid),
          filename: String(a.filename ?? it.uid),
          url: String(a.url ?? ""),
          version: Number(it.version ?? 1),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return {
      uid: String(raw.uid),
      name: String(raw.name ?? "Untitled release"),
      description: String(raw.description ?? ""),
      scheduledAt,
      scheduledMs: Date.parse(scheduledAt),
      environment: envName,
      itemCount: rawItems.length,
      summary: summariseRelease(deltaItems),
      items: deltaItems,
      assets: releaseAssets,
      brand: brand.id,
      stackKey: brand.stackKey,
      stackName: brand.stackName,
    };
  });

  // For non-SUMMIT brands, fetch current home page baseline across EN/FR/DE so Calendar diffs show Before -> After cleanly
  let baseData: StorefrontData | undefined;
  if (brand.id !== "summit" && releases.length > 0) {
    const locales: StorefrontData["locales"] = {};
    const locs = ["en-us", "fr-fr", "de-de"] as const;
    await mapLimit(locs, 3, async (loc) => {
      const pRes = await cmaGet<{ entries?: Array<Record<string, any>> }>(
        apiKey,
        auth,
        `/content_types/page/entries?locale=${loc}&limit=5`,
      );
      const rawPages = pRes?.entries ?? [];
      const aUids = new Set<string>();
      for (const p of rawPages) findRawAssetUids(p, aUids);
      const aMap = new Map<string, ReturnType<typeof trimAsset>>();
      await mapLimit(Array.from(aUids), 4, async (u) => {
        const a = await cmaGet<{ asset?: Record<string, any> }>(apiKey, auth, `/assets/${u}`);
        if (a?.asset) aMap.set(u, trimAsset(a.asset));
      });
      locales[loc] = {
        site_settings: [],
        page: rawPages.map((p) => preferVisualImage(cleanEntry(p, aMap))),
        product: [],
        collection: [],
        story: [],
        home_personalization: [],
      };
    });
    baseData = {
      brand: brand.id,
      source: "contentstack-cma-baseline",
      note: `Current baseline for ${brand.stackName}`,
      exported_at: new Date().toISOString(),
      locales,
    };
  }

  return { ok: true, releases, baseData };
}

async function fetchLiveTimelineUncached(scope: "summit" | "all"): Promise<TimelineApiResponse> {
  const apiKey = process.env.CONTENTSTACK_API_KEY?.trim();
  const environment = process.env.CONTENTSTACK_ENVIRONMENT?.trim() || "preview";

  const auth = resolveCmaAuth();
  if (!apiKey || !auth) {
    return {
      enabled: false,
      source: "disabled",
      reason: "Live Time Travel requires a local Contentstack CLI session (csdx auth:login) or server CMA token.",
      environment,
      fetchedAt: new Date().toISOString(),
      releases: [],
    };
  }

  const targetBrands = scope === "all" ? BRAND_STACKS : BRAND_STACKS.filter((b) => b.id === "summit");
  const results = await mapLimit(targetBrands, 2, (b) => fetchStackReleases(b, auth, environment));

  if (results.every((r) => !r.ok)) {
    cachedCliToken = null;
    return {
      enabled: false,
      source: "disabled",
      reason: "Contentstack session expired or unauthorized. Run `csdx auth:login` (EU) and refresh.",
      environment,
      fetchedAt: new Date().toISOString(),
      releases: [],
    };
  }

  const allReleases = results
    .flatMap((r) => r.releases)
    .sort((a, b) => a.scheduledMs - b.scheduledMs);

  const baseDataByBrand: Partial<Record<BrandId, StorefrontData>> = {};
  results.forEach((r, idx) => {
    if (r.baseData) baseDataByBrand[targetBrands[idx].id] = r.baseData;
  });

  const response: TimelineApiResponse = {
    enabled: true,
    source: "cma-live",
    cached: false,
    environment,
    stackKey: apiKey,
    appHost: process.env.CONTENTSTACK_APP_HOST?.trim() || "eu-app.contentstack.com",
    fetchedAt: new Date().toISOString(),
    releases: allReleases,
    brands: [...BRAND_STACKS],
    baseDataByBrand: Object.keys(baseDataByBrand).length ? baseDataByBrand : undefined,
  };

  writeCachedTimeline(scope, response);
  return response;
}
