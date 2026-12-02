// Contentstack Personalize evaluation for proxy.ts (server runtime). Uses the official Edge SDK against the EU edge.
// No credentials are involved: the Edge API is public and keyed by the project UID.
//
// Visitor context is the DEMO attribute `demo_persona` chosen in the site's selector. It is not an authenticated identity.
import Personalize from "@contentstack/personalize-edge-sdk";
import type { NextRequest } from "next/server";
import { PERSONALIZE_ATTRIBUTE } from "./personas";

export const PERSONALIZE_PROJECT_UID = process.env.CONTENTSTACK_PERSONALIZE_PROJECT_UID ?? "";
const EDGE_URL = process.env.CONTENTSTACK_PERSONALIZE_EDGE_API_URL ?? "https://eu-personalize-edge.contentstack.com";

export type PersonalizeStatus = "active" | "off" | "error";
export interface PersonalizeResult {
  status: PersonalizeStatus;
  aliases: string[];
  sdk?: Awaited<ReturnType<typeof Personalize.init>>;
  error?: string;
  /** Lytics audience slugs exactly as the SDK read them from the request it was given (null = no cookie). */
  lyticsInput?: string[] | null;
}

let edgeUrlSet = false;

/**
 * Resolve the visitor's variant aliases with the real Personalize service.
 * - `chosenPersona` (the selector was just used): evaluate with it as a live attribute so this response is already
 *   personalized, and persist it to the visitor's Personalize profile with `set()`.
 * - otherwise: the SDK reuses the manifest cookie written by `addStateToResponse` (no network call), or fetches it.
 */
export async function resolvePersonalization(request: NextRequest, chosenPersona: string | null): Promise<PersonalizeResult> {
  if (!PERSONALIZE_PROJECT_UID) return { status: "off", aliases: [] };
  try {
    if (!edgeUrlSet) {
      Personalize.setEdgeApiUrl(EDGE_URL); // must run before init(); the default is the AWS NA edge
      edgeUrlSet = true;
    }
    const liveAttributes = chosenPersona ? { [PERSONALIZE_ATTRIBUTE]: chosenPersona } : undefined;
    // A persona switch must bypass the cached manifest cookie, otherwise the previous variant would be reused.
    const req = chosenPersona ? withoutManifestCookie(request) : (request as unknown as Request);
    const sdk = await Personalize.init(PERSONALIZE_PROJECT_UID, { request: req, liveAttributes });
    if (chosenPersona) await sdk.set({ [PERSONALIZE_ATTRIBUTE]: chosenPersona });
    return { status: "active", aliases: sdk.getVariantAliases(), sdk, lyticsInput: sdkCookieSlugs(req, LYTICS_AUDIENCES_COOKIE) };
  } catch (err) {
    console.error("[personalize] evaluation failed; serving default content", err);
    return { status: "error", aliases: [], error: err instanceof Error ? err.message : String(err) };
  }
}

const LYTICS_AUDIENCES_COOKIE = "cs-lytics-audiences";

/**
 * Copy of the request without the `cs-personalize-manifest` cookie. The other cookies are forwarded byte for byte:
 * the SDK reads cookie values raw (no URL decoding), so re-encoding them would turn the Lytics cookie's `|` delimiters
 * into `%7C` and the audience slugs would no longer reach Personalize (P3D.2A).
 */
function withoutManifestCookie(request: NextRequest): Request {
  const headers = new Headers(request.headers);
  const kept = (request.headers.get("cookie") ?? "").split(";").filter((c) => c.trim() && !c.trim().startsWith("cs-personalize-manifest="));
  headers.set("cookie", kept.map((c) => c.trim()).join("; "));
  return new Request(request.url, { headers, method: "GET" });
}

/** Same parsing as the SDK's `getCookieValueByName` (raw value, `|`-delimited slugs). */
function sdkCookieSlugs(request: Request, name: string): string[] | null {
  const pair = (request.headers.get("cookie") ?? "").split(";").find((c) => c.trim().startsWith(`${name}=`));
  return pair ? pair.trim().split("=")[1].split("|").filter(Boolean) : null;
}
