// Experience Inspector instrumentation contract (P3D.1). Explicit, opt-in records emitted at existing integration
// boundaries (no global fetch interception). P3D.2 wires the emitters; P3D.1 only defines the contract.
//
// Privacy: never put tokens, API keys, cookies, full visitor ids or raw request headers in a record.
// Use sanitizeEndpoint() and shortId() for anything that could carry an identifier.

export type InspectorService =
  | "contentstack.delivery" // Content Delivery / Preview API
  | "personalize.edge" // manifest, user attributes
  | "personalize.events" // impressions, conversion events
  | "lytics.collect" // jstag collection
  | "lytics.profile" // jstag profile / segments lookup
  | (string & {}); // future Contentstack services (Automate, Brand Kit, Agent OS…)

/** What a record is. Only "http" records describe an observed HTTP exchange. */
export type InspectorKind =
  | "http" // observed request/response (server: SDK plugin; browser: resource timing)
  | "sdk-decision" // Personalize evaluation result (not an HTTP record by itself)
  | "browser-event" // a call into a browser SDK (impression, conversion, Lytics pageView/send)
  | "audience" // a change in observed audience membership
  | "render"; // a content slot showing new delivered content

/** Honest status: numbers only when an HTTP status was observed. */
export type InspectorStatus = number | "network-error" | "pending" | "submitted" | "unconfirmed" | "failed" | "observed";

export interface InspectorActivity {
  id: string;
  at: string; // ISO timestamp
  kind: InspectorKind;
  sensitive?: boolean; // behavioral (Lytics) data: hidden when consent is withdrawn
  note?: string; // e.g. "Submitted to Lytics SDK — HTTP outcome unavailable"
  service: InspectorService;
  operation: string; // e.g. "entries.find", "manifest", "triggerImpressions"
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; // only for http records
  endpoint?: string; // sanitized: host + path, query keys only, ids shortened
  status: InspectorStatus;
  durationMs?: number; // only when measured
  timing?: "server-measured" | "browser-observed" | "sdk-call"; // where durationMs comes from
  origin: "server" | "browser";
  /** Explicit correlation keys (P3D.3), set at the emit point. Never derived from timestamps. */
  correlation?: { contentType?: string; experienceShortUid?: string; slot?: string; aliases?: string[]; lyticsSlug?: string };
  request?: Record<string, string | number | boolean | string[]>; // safe summary only
  response?: Record<string, string | number | boolean | string[]>; // safe summary only
}

const SECRET_KEYS = /token|key|authorization|cookie|secret|password|access_token|api_key/i;

/** Host + path; query values removed (keys kept); long ids shortened. */
export function sanitizeEndpoint(url: string): string {
  try {
    const u = new URL(url);
    const keys = [...u.searchParams.keys()].filter((k) => !SECRET_KEYS.test(k));
    const path = u.pathname.replace(/[A-Za-z0-9_-]{16,}/g, (m) => shortId(m));
    return `${u.host}${path}${keys.length ? `?${keys.join("&")}` : ""}`;
  } catch {
    return "invalid-url";
  }
}

/** First 6 + last 2 characters, enough to correlate, not enough to replay. */
export function shortId(id: string): string {
  return id.length <= 10 ? id : `${id.slice(0, 6)}…${id.slice(-2)}`;
}

/** Drops keys that look sensitive and caps string length. */
export function safeSummary(o: Record<string, unknown>): Record<string, string | number | boolean | string[]> {
  const out: Record<string, string | number | boolean | string[]> = {};
  for (const [k, v] of Object.entries(o)) {
    if (SECRET_KEYS.test(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, 120);
    else if (typeof v === "number" || typeof v === "boolean") out[k] = v;
    else if (Array.isArray(v)) out[k] = v.slice(0, 10).map((x) => String(x).slice(0, 60));
  }
  return out;
}

/** Unique per record: origin prefix ("s" server, "b" browser) so server and browser ids can never collide, plus a
 *  random UUID (Node and secure browser contexts; localhost counts as secure). Generated once at emit time, never in render. */
export function newActivityId(): string {
  const origin = typeof window === "undefined" ? "s" : "b";
  const rnd = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `${origin}-${rnd}`;
}

/** Browser-side sink: a bounded per-tab buffer (so records emitted before the inspector mounts aren't lost) plus an
 * event. Only used when the inspector is enabled (<html data-lp-inspector="on">, rendered by the layout in demo mode). */
export const INSPECTOR_ACTIVITY_EVENT = "launchpad:inspector-activity";
export const INSPECTOR_BUFFER_MAX = 50;
type Win = Window & { __lpInspectorBuffer?: InspectorActivity[] };
export function inspectorActive(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.lpInspector === "on";
}
export function emitActivity(a: Omit<InspectorActivity, "id" | "at"> & { at?: string }): void {
  if (!inspectorActive()) return;
  const w = window as Win;
  const rec: InspectorActivity = { id: newActivityId(), at: a.at ?? new Date().toISOString(), ...a };
  const buf = (w.__lpInspectorBuffer ??= []);
  buf.push(rec);
  if (buf.length > INSPECTOR_BUFFER_MAX) buf.splice(0, buf.length - INSPECTOR_BUFFER_MAX);
  window.dispatchEvent(new CustomEvent(INSPECTOR_ACTIVITY_EVENT, { detail: rec }));
}

/** Browser-observed timing/status of the latest resource whose URL matches (PerformanceResourceTiming). Cross-origin
 * entries may report responseStatus 0 and coarse timing; callers must label the result "browser-observed". */
export function lastResource(match: RegExp, since: number): { durationMs: number; status?: number } | null {
  if (typeof performance === "undefined") return null;
  const entries = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
    .filter((e) => match.test(e.name) && e.startTime >= since);
  const e = entries[entries.length - 1];
  if (!e) return null;
  const status = (e as PerformanceResourceTiming & { responseStatus?: number }).responseStatus;
  return { durationMs: Math.round(e.duration), status: status && status > 0 ? status : undefined };
}
