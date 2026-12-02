"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import Personalize from "@contentstack/personalize-edge-sdk";
import { emitActivity, inspectorActive, lastResource } from "@/lib/inspector/instrumentation";

// Contentstack Personalize analytics (browser). Impressions for the variants the proxy resolved, and the
// `join_build_day` conversion on CTAs marked with data-pz-conversion. Only rendered by the layout in live mode,
// outside Live Preview / Visual Editor, and when Personalize is active. Public values only (project uid, edge URL).

const USER_COOKIE = "cs-personalize-user-uid";
const DEDUPE_PREFIX = "lp-pz-imp:";
const DEDUPE_TTL_MS = 30 * 60 * 1000; // one logical page view; a later visit counts again

type Sdk = Awaited<ReturnType<typeof Personalize.init>>;
let sdkPromise: Promise<Sdk | null> | null = null;

/** Experience Inspector: wraps an existing SDK call; reports what was observed, never more. No extra requests. */
async function tracked(operation: string, summary: Record<string, string | string[]>, call: () => Promise<void>) {
  if (!inspectorActive()) return call();
  const since = performance.now();
  try {
    await call();
    const r = lastResource(/personalize-edge\.contentstack\.com\/events/, since);
    emitActivity({
      kind: "browser-event", service: "personalize.events", origin: "browser", operation, method: "POST",
      endpoint: "eu-personalize-edge.contentstack.com/events",
      status: r?.status ?? "unconfirmed", durationMs: r ? r.durationMs : Math.round(performance.now() - since),
      timing: r ? "browser-observed" : "sdk-call", request: summary,
      correlation: Array.isArray(summary.aliases) ? { aliases: summary.aliases } : undefined,
      note: r?.status ? "HTTP status observed by the browser (accepted ≠ processed by analytics)" : "SDK resolved; HTTP status not exposed to the page",
    });
  } catch (err) {
    emitActivity({ kind: "browser-event", service: "personalize.events", origin: "browser", operation, status: "failed", request: summary, note: String(err).slice(0, 120) });
    throw err;
  }
}

function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** One SDK per page load, bound to the proxy's visitor id. Never creates a new identity. */
function getSdk(projectUid: string, edgeUrl: string): Promise<Sdk | null> {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const userId = readCookie(USER_COOKIE);
      if (!userId) return null; // no visitor id from the proxy: don't mint a second one
      Personalize.setEdgeApiUrl(edgeUrl);
      return Personalize.init(projectUid, { userId });
    })().catch((err) => {
      console.warn("[personalize] tracker init failed", err);
      return null;
    });
  }
  return sdkPromise;
}

/** True if this visitor+variants+page (locale-independent) was already counted within the TTL. Marks it otherwise. */
function alreadyCounted(key: string): boolean {
  try {
    const now = Date.now();
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(DEDUPE_PREFIX) && now - Number(sessionStorage.getItem(k)) > DEDUPE_TTL_MS) sessionStorage.removeItem(k);
    }
    if (sessionStorage.getItem(DEDUPE_PREFIX + key)) return true;
    sessionStorage.setItem(DEDUPE_PREFIX + key, String(now));
    return false;
  } catch {
    return false; // storage unavailable: send (the service also counts impressions once per visitor)
  }
}

export function PersonalizeTracker({ projectUid, edgeUrl, aliases }: { projectUid: string; edgeUrl: string; aliases: string[] }) {
  const aliasKey = aliases.join(",");
  // Logical page = path without the locale prefix, so /en -> /fr is the same page view (no new impression).
  const path = (usePathname() ?? "/").replace(/^\/(en|fr|de)(?=\/|$)/, "") || "/";

  // Impressions: once per visitor + variant set + logical page (path without locale), when the page is visible.
  useEffect(() => {
    if (!aliasKey) return; // anonymous / default experience: no impression
    let cancelled = false;
    const send = async () => {
      const sdk = await getSdk(projectUid, edgeUrl);
      if (!sdk || cancelled) return;
      if (alreadyCounted(`${sdk.getUserId()}|${aliasKey}|${path}`)) return;
      try {
        await tracked("triggerImpressions", { aliases: aliasKey.split(",") }, () => sdk.triggerImpressions({ aliases: aliasKey.split(",") }));
      } catch (err) {
        console.warn("[personalize] impression failed", err);
      }
    };
    const whenVisible = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", whenVisible);
        void send();
      }
    };
    if (document.visibilityState === "visible") void send();
    else document.addEventListener("visibilitychange", whenVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [projectUid, edgeUrl, aliasKey, path]);

  // Conversions: delegated, one event per explicit activation, never blocks navigation.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!e.isTrusted) return; // ignore programmatic clicks
      const el = (e.target as Element | null)?.closest<HTMLElement>("[data-pz-conversion]");
      const key = el?.dataset.pzConversion;
      if (!key) return;
      void getSdk(projectUid, edgeUrl)
        .then((sdk) => sdk && tracked("triggerEvent", { event: key }, () => sdk.triggerEvent(key)))
        .catch((err) => console.warn("[personalize] conversion failed", err));
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [projectUid, edgeUrl]);

  return null;
}
