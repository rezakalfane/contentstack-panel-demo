// Shared Inspector: typed context + server-side builder + theme configs. Server-safe (no React, no secrets).
// buildInspector() runs in a brand layout and turns the data that layout ALREADY loaded into a small public summary.
// It never receives or returns the Delivery token or the stack API key. No extra network request is made.
import { CS_LOCALE, LOCALES, bucket, type Entry, type Locale, type StorefrontData } from "../index";
import type { PersonalizationInfo } from "../personalization";

export type InspectorAsset = { path: string; url: string; uid?: string; filename?: string; width?: number; height?: number; cms: boolean; dam: boolean };
export type InspectorKind = "page" | "hero" | "collection" | "product" | "story";
export type InspectorItem = {
  kind: InspectorKind;
  contentType: string;
  uid?: string;
  slug?: string;
  title: string;
  fields: { k: string; v: string }[];
  assets: InspectorAsset[];
  locales: string[]; // Contentstack locales in which an entry with the same uid exists
  editUrl?: string; // Contentstack entry editor (authenticated). Format taken from @contentstack/live-preview-utils (editButton).
};
export type CapabilityStatus = "live" | "demo" | "planned";
export type Capability = { id: string; label: string; status: CapabilityStatus; note: string };
export type ThemeName = "launchpad" | "summit" | "maison" | "volt";
export type InspectorTheme = { bg: string; fg: string; muted: string; line: string; accent: string; accentFg: string; font: string; radius: number };

export const INSPECTOR_THEMES: Record<ThemeName, InspectorTheme> = {
  launchpad: { bg: "#ffffff", fg: "#151515", muted: "#6b6b76", line: "#e4e2ee", accent: "#6c5ce7", accentFg: "#ffffff", font: "Inter, system-ui, sans-serif", radius: 16 },
  summit: { bg: "#0e1a3d", fg: "#eef1fb", muted: "#a3acd0", line: "#27386b", accent: "#8b5cf6", accentFg: "#ffffff", font: "system-ui, -apple-system, 'Segoe UI', sans-serif", radius: 12 },
  maison: { bg: "#f7f2e8", fg: "#111111", muted: "#6d665a", line: "#d9d1c0", accent: "#111111", accentFg: "#f7f2e8", font: "Georgia, 'Times New Roman', serif", radius: 0 },
  volt: { bg: "#0a1127", fg: "#e8edf8", muted: "#8d99b8", line: "#1f2d52", accent: "#c6ff00", accentFg: "#0a1127", font: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace", radius: 4 },
};

export type InspectorData = {
  brand: string;
  theme: ThemeName;
  stack: { label: string; region: string };
  environment: string;
  locale: Locale;
  locales: { code: Locale; cs: string }[];
  items: InspectorItem[]; // entries of the current locale (public fields only)
  capabilities: Capability[];
  // Public edit coordinates. stackKey is a stack identifier (already visible in every asset URL), never a token.
  personalization: PersonalizationInfo | null;
  edit: { stackKey: string; appHost: string; environment: string; visualEditor: boolean } | null;
};

const SKIP = new Set(["uid", "slug", "title", "tags", "taxonomies", "_content_type_uid", "components"]);
const trunc = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function isAsset(v: any): boolean {
  return v && typeof v === "object" && typeof v.url === "string" && typeof v.filename === "string";
}

function collectAssets(v: any, path: string, out: InspectorAsset[], depth = 0) {
  if (!v || typeof v !== "object" || depth > 7) return;
  if (isAsset(v)) {
    const cms = !v.presentation;
    out.push({ path, url: v.url, uid: v.uid, filename: v.filename, width: v.dimensions?.width, height: v.dimensions?.height, cms, dam: cms && typeof v.uid === "string" && v.uid.startsWith("am") });
    return;
  }
  if (Array.isArray(v)) v.forEach((x, i) => collectAssets(x, `${path}[${i}]`, out, depth + 1));
  else for (const [k, x] of Object.entries(v)) collectAssets(x, path ? `${path}.${k}` : k, out, depth + 1);
}

function summarise(e: Record<string, any>, prefix = "", out: { k: string; v: string }[] = [], depth = 0) {
  for (const [k, v] of Object.entries(e)) {
    if (out.length >= 16) break;
    if (k === "$" || (depth === 0 && SKIP.has(k)) || v === null || v === undefined || v === "" || isAsset(v)) continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out.push({ k: key, v: trunc(v) });
    else if (typeof v === "number" || typeof v === "boolean") out.push({ k: key, v: String(v) });
    else if (Array.isArray(v)) {
      if (!v.length) continue;
      if (v.every((x) => typeof x === "string" || typeof x === "number")) out.push({ k: key, v: trunc(v.join(", ")) });
      else if (v.every((x) => x && typeof x === "object" && "slug" in x)) out.push({ k: key, v: v.map((x: any) => x.slug).join(", ") });
      else out.push({ k: key, v: `${v.length} items` });
    } else if (typeof v === "object" && depth < 1) summarise(v, key, out, depth + 1);
  }
  return out;
}

function item(kind: InspectorKind, contentType: string, e: Entry, byUid: Map<string, string[]>, extraTitle?: string): InspectorItem {
  const assets: InspectorAsset[] = [];
  collectAssets(e, "", assets);
  return {
    kind, contentType, uid: e.uid, slug: e.slug,
    title: extraTitle ?? String(e.title ?? e.slug ?? contentType),
    fields: summarise(e), assets,
    locales: e.uid ? byUid.get(`${contentType}:${e.uid}`) ?? [] : [],
  };
}

export function buildInspector(o: { data: StorefrontData; brand: string; theme: ThemeName; locale: Locale; environment?: string; region?: string; capabilities?: Capability[]; apiKey?: string; appHost?: string; visualEditor?: boolean; previewToken?: boolean; personalization?: PersonalizationInfo }): InspectorData {
  const { data, locale } = o;
  const byUid = new Map<string, string[]>();
  for (const l of LOCALES) for (const ct of ["page", "collection", "product", "story"] as const) {
    for (const e of bucket(data, l, ct)) if (e.uid) { const k = `${ct}:${e.uid}`; byUid.set(k, [...(byUid.get(k) ?? []), CS_LOCALE[l]]); }
  }
  const items: InspectorItem[] = [];
  const page = bucket(data, locale, "page")[0];
  if (page) {
    const pi = item("page", "page", page, byUid);
    const names = (page.components ?? []).map((c: any) => Object.keys(c ?? {})[0]).filter(Boolean);
    if (names.length) pi.fields.unshift({ k: "blocks", v: names.join(", ") });
    items.push(pi);
    const hero = (page.components ?? []).map((c: any) => c?.hero).find(Boolean);
    if (hero) items.push({ ...item("hero", "page", { uid: page.uid, ...hero }, byUid, String(hero.headline ?? "Hero").split("\n")[0]), uid: page.uid, locales: pi.locales });
  }
  for (const e of bucket(data, locale, "collection")) items.push(item("collection", "collection", e, byUid));
  for (const e of bucket(data, locale, "product")) items.push(item("product", "product", e, byUid));
  for (const e of bucket(data, locale, "story")) items.push(item("story", "story", e, byUid));

  const appHost = o.appHost ?? "eu-app.contentstack.com";
  const cs = CS_LOCALE[locale];
  if (o.apiKey) for (const it of items) if (it.uid) it.editUrl = `https://${appHost}/#!/stack/${o.apiKey}/content-type/${it.contentType}/${cs}/entry/${it.uid}/edit`;
  const env = o.environment ?? "unknown";
  const region = (o.region ?? "eu").toUpperCase();
  return {
    brand: o.brand, theme: o.theme,
    stack: { label: `${o.brand.toUpperCase()} brand stack`, region },
    environment: env, locale,
    locales: LOCALES.map((code) => ({ code, cs: CS_LOCALE[code] })),
    items,
    capabilities: o.capabilities ?? defaultCapabilities(env, region, { sdk: !!o.visualEditor, token: !!o.previewToken }, o.personalization),
    personalization: o.personalization ?? null,
    edit: o.apiKey ? { stackKey: o.apiKey, appHost, environment: env, visualEditor: !!o.visualEditor } : null,
  };
}

export function defaultCapabilities(env: string, region: string, lp: { sdk: boolean; token: boolean } = { sdk: false, token: false }, pz?: PersonalizationInfo): Capability[] {
  return [
    { id: "delivery", label: "Content Delivery API", status: "live", note: `Every page is rendered on the server from the ${region} Delivery API, environment "${env}". Tokens stay server-side.` },
    { id: "locales", label: "Localized entries (EN / FR / DE)", status: "live", note: "Each locale is a separate Contentstack locale fetched from the Delivery API; no machine translation at render time." },
    { id: "assets", label: "Contentstack Assets (DAM) images", status: "live", note: "Images linked to Assets-space files are CMS-delivered (see the Assets tab). Entries not yet linked use a temporary presentation fallback, which is a demonstration, not a CMS image." },
    pz && pz.status !== "off"
      ? { id: "personalize", label: "Contentstack Personalize", status: pz.status === "active" ? "live" : "planned",
          note: pz.status === "active" ? `Audience "${pz.activeAudience}" was evaluated by the Personalize Edge API for this request (demo audience attribute, chosen manually).`
            : pz.status === "error" ? "The Personalize evaluation failed; default content is shown."
            : "Connected (project and variants configured). No audience is selected, so default content is shown and no decision was requested." }
      : { id: "personalize", label: "Contentstack Personalize", status: "planned", note: "Not connected in this storefront: no experience or variant is resolved here." },
    lp.sdk && lp.token
      ? { id: "preview", label: "Live Preview / Visual Editor", status: "live", note: "Live Preview SDK, field-level edit tags and draft fetching (server-side preview token) are active. The stack must have Live Preview enabled for the editor to open this site." }
      : lp.sdk
        ? { id: "preview", label: "Live Preview / Visual Editor", status: "planned", note: "SDK and field-level edit tags are installed. Not yet active: the stack's Live Preview setting and a preview token are still to be configured." }
        : { id: "preview", label: "Live Preview / Visual Editor", status: "planned", note: "Not enabled on this storefront." },
  ];
}
