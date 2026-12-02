// Brand proxy: forwards the Live Preview query and the Personalize decision to server components as request headers.
//   ?audience=<key>  select a demo audience (remembered per brand in a cookie); ?audience=default resets.
import { NextResponse, type NextRequest } from "next/server";
import { evaluateAudience } from "./personalize-edge";
import { AUDIENCE_PARAM, BRAND_AUDIENCES, PE_STATE_HEADER, audienceCookie, type PzState } from "./personalization";

const PREVIEW_KEYS = [
  "live_preview",
  "content_type_uid",
  "entry_uid",
  "preview_timestamp",
  "release_id",
  "personalize_variants",
  "variant_aliases",
  "variant_alias",
  "variants",
  "variant_uid",
  "cs_personalize_variants",
];

const VARIANT_QUERY_KEYS = [
  "personalize_variants",
  "variant_aliases",
  "variant_alias",
  "variants",
  "variant_uid",
  "cs_personalize_variants",
  "cs_variant_aliases",
];

function normalizeVariantToken(raw: string): string | null {
  const v = raw.trim();
  if (!v || v === "null" || v === "undefined") return null;
  // Already a Contentstack variant alias (`cs_personalize_0_0`) or CMS variant UID (`cs...`)
  if (v.startsWith("cs_personalize_") || /^cs[a-f0-9]{10,}$/i.test(v)) return v;
  // Compact Personalize variant param token (`0_0`, `a_1`) -> `cs_personalize_0_0`
  if (/^[a-z0-9]+_[a-z0-9]+$/i.test(v)) return `cs_personalize_${v}`;
  return v;
}

function extractRequestVariantAliases(request: NextRequest): string[] {
  const sp = request.nextUrl.searchParams;
  const found: string[] = [];
  for (const key of VARIANT_QUERY_KEYS) {
    const raw = sp.get(key);
    if (!raw) continue;
    for (const part of raw.split(",")) {
      const tok = normalizeVariantToken(part);
      if (tok && !found.includes(tok)) found.push(tok);
    }
  }
  const hdr = request.headers.get("x-cs-variant-uid");
  if (hdr) {
    for (const part of hdr.split(",")) {
      const tok = normalizeVariantToken(part);
      if (tok && !found.includes(tok)) found.push(tok);
    }
  }
  return found;
}

export function makeProxy(brand: string, projectUid: string | undefined) {
  const keys = (BRAND_AUDIENCES[brand] ?? []).map((a) => a.key);
  const cookie = audienceCookie(brand);
  return async function proxy(request: NextRequest) {
    const sp = request.nextUrl.searchParams;
    const h = new Headers(request.headers);
    const preview = new URLSearchParams();
    for (const k of PREVIEW_KEYS) { const v = sp.get(k); if (v) preview.set(k, v); }
    h.set("x-cs-preview-query", preview.toString());

    const isCompare = sp.get("embed") === "compare";
    const q = sp.get(AUDIENCE_PARAM);
    const reset = q === "default";
    const fromCookie = isCompare ? undefined : request.cookies.get(cookie)?.value;
    const chosen = q && keys.includes(q) ? q : q === null && fromCookie && keys.includes(fromCookie) ? fromCookie : null;
    const isEditor = !!(sp.get("live_preview") || sp.get("preview_timestamp") || sp.get("release_id"));
    const explicitAliases = extractRequestVariantAliases(request);

    if (process.env.NODE_ENV !== "production" && isEditor) {
      console.info(`[${brand}-proxy] preview request`, request.nextUrl.pathname + request.nextUrl.search);
    }

    let state: PzState;
    if (explicitAliases.length > 0) {
      // Contentstack Timeline / Visual Experience / Personalize Edge rewrite passed explicit variant aliases
      state = { status: "active", audience: chosen, aliases: explicitAliases, experiences: [], ms: 0 };
    } else if (!projectUid) {
      state = { status: "off", audience: null, aliases: [], experiences: [], ms: null };
    } else if (isEditor) {
      state = { status: "editor", audience: null, aliases: [], experiences: [], ms: null };
    } else if (!chosen) {
      state = { status: "idle", audience: null, aliases: [], experiences: [], ms: null };
    } else {
      state = await evaluateAudience(projectUid, chosen, request);
    }
    h.set(PE_STATE_HEADER, JSON.stringify(state));

    const res = NextResponse.next({ request: { headers: h } });
    if (!isCompare && q && keys.includes(q)) res.cookies.set(cookie, q, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
    if (!isCompare && reset) res.cookies.delete(cookie);
    if (isEditor || isCompare || state.status === "active") res.headers.set("Cache-Control", "no-store"); // preview/timeline/compare/personalized HTML must not be cached by a CDN
    return res;
  };
}
