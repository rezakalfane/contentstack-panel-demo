import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "./lib/locales";
import { resolvePersonalization } from "./lib/personalize-edge";
import { DEFAULT_PERSONA, PERSONA_COOKIE, PERSONA_HEADER, PERSONAS } from "./lib/personas";

const LIVE = process.env.DATA_MODE === "live";

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const [, first, ...rest] = pathname.split("/");

  if (!isLocale(first)) {
    const lang = request.headers.get("accept-language")?.slice(0, 2);
    const url = request.nextUrl.clone();
    url.pathname = `/${isLocale(lang) ? lang : DEFAULT_LOCALE}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  // Demo persona: ?persona= wins (and is remembered in a cookie), then the cookie. In live mode it is sent to
  // Contentstack Personalize as the attribute `demo_persona`; the variants come back from the Personalize service.
  const fromQuery = searchParams.get("persona");
  const valid = (id: string | null | undefined) => !!id && PERSONAS.some((p) => p.id === id);
  const persona = valid(fromQuery) ? fromQuery! : valid(request.cookies.get(PERSONA_COOKIE)?.value)
    ? request.cookies.get(PERSONA_COOKIE)!.value : DEFAULT_PERSONA;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(PERSONA_HEADER, persona);
  requestHeaders.set("x-launchpad-subpath", rest.length ? `/${rest.join("/")}` : "");

  // Contentstack Personalize (live mode only; fixtures mode simulates with fixture variants).
  // In Live Preview / Visual Editor the editor chooses the variant; the visitor's own Personalize state (cookies) must
  // never override it, so visitor personalization is skipped for preview requests.
  const isPreview = !!searchParams.get("live_preview");
  const pzStart = performance.now();
  const pz = LIVE && !isPreview ? await resolvePersonalization(request, valid(fromQuery) ? fromQuery! : null) : null;
  // Experience Inspector: measured duration of the existing evaluation (SDK init incl. manifest + set() on a switch).
  requestHeaders.set("x-launchpad-request-pz", JSON.stringify({ ms: pz ? Math.round(performance.now() - pzStart) : null, personaSet: !!(pz && valid(fromQuery)), lyticsInput: pz?.lyticsInput, returning: LIVE && !isPreview ? !!request.cookies.get("cs-personalize-user-uid") : undefined }));
  requestHeaders.set("x-launchpad-request-variants", pz?.aliases.join(",") ?? "");
  // Experience Inspector (demo mode): sanitized manifest summary (short uids only), from the evaluation above.
  requestHeaders.set("x-launchpad-request-experiences", JSON.stringify(
    (pz?.sdk?.getExperiences() ?? []).map((e) => ({ shortUid: e.shortUid, activeVariantShortUid: e.activeVariantShortUid ?? null }))));
  requestHeaders.set("x-launchpad-locale", first);
  requestHeaders.set("x-launchpad-personalize-status", isPreview && LIVE ? "editor" : pz ? pz.status : "simulated");

  // Live Preview: pass the preview params to the layout so persona/locale links keep them (audit G6).
  const PREVIEW_KEYS = ["live_preview", "content_type_uid", "entry_uid", "preview_timestamp", "release_id"];
  const preview = new URLSearchParams();
  for (const k of PREVIEW_KEYS) {
    const v = searchParams.get(k);
    if (v && searchParams.get("live_preview")) preview.set(k, v);
  }
  requestHeaders.set("x-launchpad-preview-query", preview.toString());

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  // Observable data source: fixtures or Contentstack (live). Never silently mixed.
  res.headers.set("x-launchpad-data-mode", process.env.DATA_MODE === "live" ? "live" : "fixtures");
  res.headers.set("x-launchpad-personalize", isPreview && LIVE ? "editor" : pz ? pz.status : "simulated");
  if (pz?.status === "active") res.headers.set("x-launchpad-variants", pz.aliases.join(",") || "none");
  // Personalized and preview HTML must never be cached by a CDN (audit G3; Personalize docs: no-store).
  if (searchParams.get("live_preview") || pz?.status === "active") res.headers.set("Cache-Control", "no-store");

  if (valid(fromQuery)) res.cookies.set(PERSONA_COOKIE, fromQuery!, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  // Last: persist the Personalize user id + evaluated manifest as cookies, so the next request needs no Edge call.
  // Must come after res.cookies.set(), which rewrites Set-Cookie and would drop the SDK's cookies.
  pz?.sdk?.addStateToResponse(res);
  return res;
}

export const config = {
  matcher: ["/((?!_next|api|llms.txt|favicon.ico|.*\\..*).*)"],
};
