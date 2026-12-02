"use client";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { emitActivity, inspectorActive, lastResource } from "@/lib/inspector/instrumentation";

// Lytics CDP (Contentstack Data & Insights) behavioral tracking with the official jstag v3.
// Loaded ONLY after explicit consent; never rendered in Live Preview / Visual Editor or fixtures mode (see layout).
// No personal data: page views (path, locale, category) and resource views (type, category, id, locale).
// The account id is public (it is part of the tag URL). Consent lives in the cookie `launchpad_analytics_consent`.

export const CONSENT_COOKIE = "launchpad_analytics_consent";
const CONSENT_EVENT = "launchpad:consent";
const LYTICS_COOKIES = ["seerid", "cs-lytics-audiences", "cs-lytics-flows", "_uid"];

type Jstag = { init: (c: Record<string, unknown>) => Jstag; pageView: (d?: Record<string, unknown>) => void; send: (d: Record<string, unknown>) => void };
declare global {
  interface Window { jstag?: Jstag }
}

export function readConsent(): "granted" | "denied" | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=(granted|denied)`));
  return (m?.[1] as "granted" | "denied") ?? null;
}

export function setConsent(value: "granted" | "denied") {
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  if (value === "denied") {
    // Withdrawal: remove Lytics identifiers and stored segments; the tag is not loaded again.
    for (const c of LYTICS_COOKIES) document.cookie = `${c}=; Path=/; Max-Age=0`;
    try { localStorage.removeItem("lytics_segments"); } catch { /* ignore */ }
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: value }));
}

/** Official jstag v3 loader: a queueing stub, then the account's tag script. */
function loadJstag(accountId: string): Jstag {
  if (window.jstag) return window.jstag;
  const queue: [string, unknown[]][] = [];
  const stub: Record<string, unknown> = {};
  for (const m of ["send", "mock", "identify", "pageView", "unblock", "getid", "setid", "loadEntity", "getEntity", "on", "once", "call"])
    stub[m] = (...args: unknown[]) => { queue.push([m, args]); };
  const init = (config: Record<string, unknown>) => {
    stub.config = config;
    const s = document.createElement("script");
    s.async = true;
    s.src = config.src as string;
    s.onload = () => {
      const real = window.jstag as unknown as Record<string, (...a: unknown[]) => unknown>;
      if (real.init === init) return; // the script failed to replace the stub
      real.init(config);
      // Observable signal for the Experience Inspector: the real tag (not the stub) is loaded.
      (window as unknown as { __lpLyticsLoaded?: boolean }).__lpLyticsLoaded = true;
      window.dispatchEvent(new Event("launchpad:lytics-loaded"));
      for (const [m, args] of queue) real[m]?.(...args);
      queue.length = 0;
    };
    s.onerror = () => console.warn("[lytics] tag failed to load");
    document.head.appendChild(s);
    return stub as unknown as Jstag;
  };
  stub.init = init;
  window.jstag = stub as unknown as Jstag;
  return window.jstag.init({ src: `https://c.lytics.io/api/tag/${accountId}/latest.min.js` });
}

/** Experience Inspector: the Lytics SDK exposes no request result, so the call is reported as "submitted"; a
 * browser-observed resource timing follows if the browser exposes one. Behavioral data → sensitive. */
function reportLytics(operation: string, props: Record<string, string>, match: RegExp) {
  if (!inspectorActive()) return;
  const since = performance.now();
  emitActivity({ kind: "browser-event", service: "lytics.collect", origin: "browser", operation, status: "submitted", sensitive: true,
    request: props, note: "Submitted to Lytics SDK — HTTP outcome unavailable" });
  window.setTimeout(() => {
    const r = lastResource(match, since);
    if (r) emitActivity({ kind: "http", service: "lytics.collect", origin: "browser", operation: `${operation} (collect)`, method: "GET",
      endpoint: "c-eudc.lytics.io/c/{account}", status: r.status ?? "unconfirmed", durationMs: r.durationMs, timing: "browser-observed", sensitive: true,
      note: r.status ? "Resource timing (browser-observed)" : "Resource timing (browser-observed); status not exposed cross-origin" });
  }, 2500);
}

const recent = { key: "", at: 0 };
/** Suppress the duplicate sends of React StrictMode / re-renders (same event within 2 s); bounded, not permanent. */
function once(key: string): boolean {
  const now = Date.now();
  if (recent.key === key && now - recent.at < 2000) return false;
  recent.key = key;
  recent.at = now;
  return true;
}

type ConsentState = "granted" | "denied" | null | "server";
const subscribe = (cb: () => void) => {
  window.addEventListener(CONSENT_EVENT, cb);
  return () => window.removeEventListener(CONSENT_EVENT, cb);
};
/** Consent from the cookie; "server" during SSR/hydration (nothing is rendered or sent then). */
function useConsent(): ConsentState {
  return useSyncExternalStore<ConsentState>(subscribe, readConsent, () => "server");
}

/** Page views. Rendered once in the layout. */
export function LyticsTracker({ accountId, locale }: { accountId: string; locale: string }) {
  const consent = useConsent();
  const pathname = usePathname() ?? "/";
  useEffect(() => {
    if (consent !== "granted" || !accountId) return;
    if (!once(`pv|${pathname}`)) return;
    const category = pathname.includes("/paths/") ? "learning_path" : pathname.includes("/events/") ? "event"
      : pathname.includes("/playbooks") ? "playbook" : "home";
    loadJstag(accountId).pageView({ locale, content_category: category });
    reportLytics("pageView", { path: pathname, locale, content_category: category }, /lytics\.io\/c\/(?!.*[?&]event=)/);
  }, [consent, accountId, pathname, locale]);
  return null;
}

/** One genuine resource view, rendered by resource pages (learning path, event). */
export function LyticsResourceView({ accountId, type, category, id, locale }: { accountId: string; type: string; category: string; id: string; locale: string }) {
  const consent = useConsent();
  useEffect(() => {
    if (consent !== "granted" || !accountId) return;
    if (!once(`rv|${id}|${locale}`)) return;
    loadJstag(accountId).send({ event: "resource_view", resource_type: type, resource_category: category, resource_id: id, locale });
    reportLytics("send resource_view", { resource_type: type, resource_category: category, resource_id: id, locale }, /lytics\.io\/c\/.*[?&]event=resource_view/);
  }, [consent, accountId, type, category, id, locale]);
  return null;
}

/** Minimal consent control: a banner until a choice is made, then a small toggle (withdrawal). */
export function ConsentControl({ labels }: { labels: { text: string; accept: string; decline: string; on: string; off: string } }) {
  const consent = useConsent();
  if (consent === "server") return null;
  if (consent === null)
    return (
      <div role="dialog" aria-label="Analytics consent" className="fixed bottom-4 left-4 z-50 max-w-sm rounded-2xl bg-white p-4 text-sm text-ink shadow-xl ring-1 ring-line">
        <p>{labels.text}</p>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setConsent("granted")} className="rounded-full bg-ameth px-4 py-1.5 font-semibold">{labels.accept}</button>
          <button type="button" onClick={() => setConsent("denied")} className="rounded-full px-4 py-1.5 ring-1 ring-line">{labels.decline}</button>
        </div>
      </div>
    );
  return (
    <button type="button" onClick={() => { setConsent(consent === "granted" ? "denied" : "granted"); if (consent === "granted") location.reload(); }}
      className="fixed bottom-4 left-16 z-40 rounded-full bg-white/90 px-3 py-1.5 text-xs text-ink shadow ring-1 ring-line" data-consent-toggle>
      {consent === "granted" ? labels.on : labels.off}
    </button>
  );
}
