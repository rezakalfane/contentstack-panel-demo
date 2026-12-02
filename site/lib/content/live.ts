import "server-only";
// Live mode: Contentstack Delivery SDK + Live Preview. Written against @contentstack/delivery-sdk 5.x
// and @contentstack/utils; UNTESTED against a stack (no delivery/preview token available yet).
import contentstack, { QueryOperation } from "@contentstack/delivery-sdk";
import { addEditableTags } from "@contentstack/utils";
import type { PreviewParams } from "./types";
import { newActivityId, safeSummary, sanitizeEndpoint } from "../inspector/instrumentation";
import { INSPECTOR_SERVER_ENABLED, recordServerActivity } from "../inspector/server-log";

interface CallLabel { ct: string; op: string; locale: string; variants: number; preview: boolean }

/** Experience Inspector plugin (demo mode only): real HTTP status + server-measured duration of each Delivery/Preview
 * request, via the SDK's own plugin hooks. Records host+path and safe summaries only (never headers or query values). */
function inspectorPlugin(label: CallLabel) {
  return {
    onRequest(config: Record<string, unknown>) {
      config.__lpStart = performance.now();
      return config;
    },
    onResponse(_req: unknown, res: { status: number; config: Record<string, unknown> & { url?: string; baseURL?: string } }, data: unknown) {
      const start = Number(res.config?.__lpStart ?? NaN);
      const d = data as { entries?: unknown[]; entry?: unknown } | undefined;
      // Variants the Delivery API actually applied (publish_details.variants{uid:{alias}}); empty = default content.
      const list = (Array.isArray(d?.entries) ? d!.entries! : d?.entry ? [d.entry] : []) as { publish_details?: { variants?: Record<string, { alias?: string }> } }[];
      const applied = [...new Set(list.flatMap((e) => Object.values(e.publish_details?.variants ?? {}).map((v) => v.alias).filter((x): x is string => !!x)))];
      const url = `${res.config?.baseURL ?? ""}${res.config?.url ?? ""}`;
      recordServerActivity({
        id: newActivityId(), at: new Date().toISOString(), kind: "http", service: "contentstack.delivery", origin: "server",
        operation: `${label.ct}.${label.op}`, method: "GET", endpoint: sanitizeEndpoint(url.startsWith("http") ? url : `https://${url}`),
        status: res.status, durationMs: Number.isFinite(start) ? Math.round(performance.now() - start) : undefined, timing: "server-measured",
        correlation: { contentType: label.ct, aliases: applied },
        request: safeSummary({ content_type: label.ct, locale: label.locale, variant_aliases: label.variants, preview: label.preview }),
        response: safeSummary({ entries: list.length, applied_variants: applied.length ? applied : ["none"] }),
      });
      return res;
    },
  };
}

const REGION = process.env.CONTENTSTACK_REGION ?? "eu";
const PREVIEW_HOST: Record<string, string> = {
  us: "rest-preview.contentstack.com",
  eu: "eu-rest-preview.contentstack.com",
  au: "au-rest-preview.contentstack.com",
  "azure-na": "azure-na-rest-preview.contentstack.com",
  "azure-eu": "azure-eu-rest-preview.contentstack.com",
  "gcp-na": "gcp-na-rest-preview.contentstack.com",
  "gcp-eu": "gcp-eu-rest-preview.contentstack.com",
};

export const livePreviewEnabled = process.env.CONTENTSTACK_LIVE_PREVIEW === "true";

/** A new stack per request: livePreviewQuery() mutates the stack, so it must not be shared. */
function stackFor(preview?: PreviewParams, label?: CallLabel) {
  const stack = contentstack.stack({
    plugins: INSPECTOR_SERVER_ENABLED && label ? [inspectorPlugin(label)] : undefined,
    apiKey: process.env.CONTENTSTACK_API_KEY ?? "",
    deliveryToken: process.env.CONTENTSTACK_DELIVERY_TOKEN ?? "",
    environment: process.env.CONTENTSTACK_ENVIRONMENT ?? "preview",
    region: REGION,
    branch: process.env.CONTENTSTACK_BRANCH || undefined,
    live_preview: {
      enable: livePreviewEnabled,
      preview_token: process.env.CONTENTSTACK_PREVIEW_TOKEN,
      host: PREVIEW_HOST[REGION] ?? PREVIEW_HOST.eu,
    },
  });
  if (livePreviewEnabled && preview?.live_preview) {
    stack.livePreviewQuery({
      live_preview: preview.live_preview,
      // In preview the editor decides the variant; ask the API to apply it instead of passing aliases (audit G2).
      include_applied_variants: true,
      contentTypeUid: preview.content_type_uid,
      entryUid: preview.entry_uid,
      preview_timestamp: preview.preview_timestamp,
      release_id: preview.release_id,
    });
  }
  return stack;
}

function tag<T>(entry: T | undefined, ct: string, locale: string): T | null {
  if (!entry) return null;
  if (livePreviewEnabled) addEditableTags(entry as never, ct, true, locale);
  return entry;
}

interface Opts { locale: string; preview?: PreviewParams; refs?: string[]; variants?: string[]; only?: string[] }

export async function liveFindOne<T>(ct: string, field: string, value: string, o: Opts): Promise<T | null> {
  try {
    const usesVariants = !!o.variants?.length && !o.preview?.live_preview;
    let q = stackFor(o.preview, { ct, op: "findOne", locale: o.locale, variants: usesVariants ? o.variants!.length : 0, preview: !!o.preview?.live_preview }).contentType(ct).entry().locale(o.locale).includeFallback();
    if (o.refs?.length) q = q.includeReference(...o.refs);
    if (usesVariants) q = q.variants(o.variants!);
    const res = await q.query().where(field, QueryOperation.EQUALS, value).find<T>();
    return tag(res.entries?.[0], ct, o.locale);
  } catch (err) {
    // A stale Live Preview hash returns error 382: fall back to published content instead of failing the page.
    if (o.preview?.live_preview) return liveFindOne<T>(ct, field, value, { ...o, preview: undefined });
    console.error(`[contentstack] ${ct} ${field}=${value}`, err);
    recordFailure(ct, "findOne", o.locale, err);
    return null;
  }
}

export async function liveFindAll<T>(ct: string, o: Opts): Promise<T[]> {
  try {
    let q = stackFor(o.preview, { ct, op: "findAll", locale: o.locale, variants: 0, preview: !!o.preview?.live_preview }).contentType(ct).entry().locale(o.locale).includeFallback();
    if (o.refs?.length) q = q.includeReference(...o.refs);
    if (o.only?.length) q = q.only(o.only);
    const res = await q.find<T>();
    return (res.entries ?? []).map((e) => tag(e, ct, o.locale)!).filter(Boolean);
  } catch (err) {
    console.error(`[contentstack] list ${ct}`, err);
    recordFailure(ct, "findAll", o.locale, err);
    return [];
  }
}


function recordFailure(ct: string, op: string, locale: string, err: unknown) {
  const st = (err as { status?: number })?.status;
  recordServerActivity({
    id: newActivityId(), at: new Date().toISOString(), kind: "http", service: "contentstack.delivery", origin: "server",
    operation: `${ct}.${op}`, method: "GET", status: typeof st === "number" ? st : "failed", correlation: { contentType: ct },
    request: safeSummary({ content_type: ct, locale }), note: "Request failed (status from SDK error)",
  });
}
