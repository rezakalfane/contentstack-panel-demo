import "server-only";
import { headers } from "next/headers";

/**
 * Variant aliases for the Delivery API, as resolved by Contentstack Personalize in proxy.ts
 * (lib/personalize-edge.ts). Live mode only. Empty = default experience (anonymous visitor, Personalize off or failed).
 * Fixtures mode doesn't use this: personas select fixture variants directly (simulated, labelled in the UI).
 */
export async function getVariantAliases(): Promise<string[]> {
  const raw = (await headers()).get("x-launchpad-request-variants") ?? "";
  // "cs_personalize_<exp>_null" = experience evaluated, no variant for this visitor: not a variant to fetch or track.
  return raw.split(",").map((s) => s.trim()).filter((a) => a && !a.endsWith("_null"));
}

/** Personalize status for the UI: active | off | error (live) or simulated (fixtures). */
export async function personalizeStatus(): Promise<string> {
  return (await headers()).get("x-launchpad-personalize-status") ?? "simulated";
}

/**
 * CMS variant uid -> demo persona id (non-secret ids from contentstack/personalize/state.json), used to show the
 * Visual Editor's selected variant in the header, e.g.
 * CONTENTSTACK_PERSONALIZE_VARIANT_PERSONAS=cse02…:new-partner-developer,cs946…:partner-seller,cs68f…:elite-partner
 */
export function variantPersonaMap(): Record<string, string> {
  return Object.fromEntries((process.env.CONTENTSTACK_PERSONALIZE_VARIANT_PERSONAS ?? "").split(",")
    .map((pair) => pair.split(":").map((x) => x.trim())).filter((p) => p.length === 2 && p[0] && p[1]));
}
