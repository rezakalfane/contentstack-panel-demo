// Contentstack Personalize evaluation for a brand proxy (server runtime), official Edge SDK, EU edge. No credentials: the Edge API
// is public and keyed by the project UID. The Edge SDK's cookies are NOT used: every localhost port shares one cookie jar, so the
// Launchpad / other brands' Personalize cookies must not leak into this evaluation, and none are written back.
import Personalize from "@contentstack/personalize-edge-sdk";
import type { NextRequest } from "next/server";
import { AUDIENCE_ATTRIBUTE, type PzState } from "./personalization";

const EDGE_URL = process.env.CONTENTSTACK_PERSONALIZE_EDGE_API_URL ?? "https://eu-personalize-edge.contentstack.com";
let edgeUrlSet = false;

function withoutPersonalizeCookies(request: NextRequest): Request {
  const headers = new Headers(request.headers);
  const kept = (request.headers.get("cookie") ?? "").split(";").filter((c) => c.trim() && !c.trim().startsWith("cs-personalize-"));
  headers.set("cookie", kept.map((c) => c.trim()).join("; "));
  return new Request(request.url, { headers, method: "GET" });
}

export async function evaluateAudience(projectUid: string, audience: string, request: NextRequest): Promise<PzState> {
  const t0 = performance.now();
  try {
    if (!edgeUrlSet) { Personalize.setEdgeApiUrl(EDGE_URL); edgeUrlSet = true; } // before init(); the default is the AWS NA edge
    const sdk = await Personalize.init(projectUid, { request: withoutPersonalizeCookies(request), liveAttributes: { [AUDIENCE_ATTRIBUTE]: audience } });
    return {
      status: "active", audience, aliases: sdk.getVariantAliases(), ms: Math.round(performance.now() - t0),
      experiences: sdk.getExperiences().map((e) => ({ shortUid: e.shortUid, activeVariantShortUid: e.activeVariantShortUid ?? null })),
    };
  } catch (err) {
    console.error("[personalize] evaluation failed; serving default content", err);
    return { status: "error", audience, aliases: [], experiences: [], ms: Math.round(performance.now() - t0), error: err instanceof Error ? err.message : String(err) };
  }
}
