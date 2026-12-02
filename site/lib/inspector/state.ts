import "server-only";
import { headers } from "next/headers";
import catalog from "./catalog.json";
import { DATA_MODE } from "../content";
import { getPersona } from "../personas";
import { newActivityId, type InspectorActivity } from "./instrumentation";
import { requestActivity } from "./server-log";

/** Experience Inspector is a demo tool: only with LAUNCHPAD_DEMO_MODE=true. */
export const INSPECTOR_ENABLED = process.env.LAUNCHPAD_DEMO_MODE === "true";

type Catalog = { experiences: Record<string, { name: string; kind: string; slots: string[]; variants: Record<string, { name: string; audience: string; audienceSource: string; lyticsSlug?: string }> }> };

export interface InspectorExperience {
  shortUid: string;
  name: string;
  kind: string;
  slots: string[];
  activeVariant: { shortUid: string; name: string; alias: string; audience: string; audienceSource: string; lyticsSlug?: string } | null;
}

export interface InspectorServerState {
  path: string;
  locale: string;
  dataMode: "live" | "fixtures";
  persona: { id: string; name: string };
  personalize: string; // active | off | error | simulated | editor
  aliases: string[];
  experiences: InspectorExperience[];
  resolvedAt: string;
  activity: InspectorActivity[]; // this request only (server-measured HTTP + SDK decision)
  visitor?: "existing" | "fresh" | "unknown"; // did the request carry a Personalize visitor cookie (no id exposed)
  /** Lytics audiences the Personalize SDK actually received for THIS evaluation, limited to the catalog's slugs.
   *  null = no Lytics cookie on the request; undefined = no evaluation evidence. */
  lyticsInput?: string[] | null;
}

/** Sanitized summary of what the proxy resolved for THIS request (no ids beyond short uids, no cookies). */
export async function inspectorState(): Promise<InspectorServerState> {
  const h = await headers();
  const manifest: { shortUid: string; activeVariantShortUid: string | null }[] = JSON.parse(h.get("x-launchpad-request-experiences") || "[]");
  const cat = catalog as Catalog;
  const aliases = (h.get("x-launchpad-request-variants") ?? "").split(",").filter((a) => a && !a.endsWith("_null"));
  const persona = getPersona(h.get("x-launchpad-persona"));
  return {
    path: `/${h.get("x-launchpad-locale") ?? ""}${h.get("x-launchpad-subpath") ?? ""}`,
    locale: h.get("x-launchpad-locale") ?? "",
    dataMode: DATA_MODE,
    persona: { id: persona.id, name: persona.name },
    personalize: h.get("x-launchpad-personalize-status") ?? "simulated",
    aliases,
    experiences: manifest.map((m) => {
      const c = cat.experiences[m.shortUid];
      const v = m.activeVariantShortUid != null ? c?.variants[m.activeVariantShortUid] : undefined;
      return {
        shortUid: m.shortUid, name: c?.name ?? `Experience ${m.shortUid} (not in catalog)`, kind: c?.kind ?? "unknown", slots: c?.slots ?? [],
        activeVariant: m.activeVariantShortUid != null
          ? { shortUid: m.activeVariantShortUid, name: v?.name ?? `Variant ${m.activeVariantShortUid}`, alias: `cs_personalize_${m.shortUid}_${m.activeVariantShortUid}`,
              audience: v?.audience ?? "unknown", audienceSource: v?.audienceSource ?? "unknown", lyticsSlug: v?.lyticsSlug }
          : null,
      };
    }),
    resolvedAt: new Date().toISOString(),
    activity: [],
  };
}

/** State + request-scoped activity. The SDK decision records come from the proxy's existing evaluation. */
export async function inspectorStateWithActivity(): Promise<InspectorServerState> {
  const s = await inspectorState();
  const h = await headers();
  let timing: { ms: number | null; personaSet: boolean; returning?: boolean; lyticsInput?: string[] | null } = { ms: null, personaSet: false };
  try { timing = JSON.parse(h.get("x-launchpad-request-pz") || "{}"); } catch { /* ignore */ }
  const at = new Date().toISOString();
  const known = new Set(Object.values((catalog as Catalog).experiences).flatMap((x) => Object.values(x.variants).map((v) => v.lyticsSlug).filter(Boolean)));
  const lyticsInput = timing.lyticsInput === undefined ? undefined : timing.lyticsInput === null ? null : timing.lyticsInput.filter((x) => known.has(x));
  const decisions: InspectorActivity[] = s.experiences.map((e) => ({
    id: newActivityId(), at, kind: "sdk-decision", service: "personalize.edge", origin: "server",
    operation: `evaluate exp ${e.shortUid}`, status: "observed",
    durationMs: timing.ms ?? undefined, timing: timing.ms != null ? "sdk-call" : undefined,
    note: timing.personaSet ? "Manifest fetched with the new demo attribute (SDK set())" : "Manifest fetched by the Personalize SDK (server)",
    request: { experience: e.name, slots: e.slots, ...(e.kind === "behavioral" ? { lytics_input: lyticsInput === undefined ? "unknown" : lyticsInput?.length ? lyticsInput.join(",") : "none" } : {}) },
    response: (e.activeVariant
      ? { matched: true, variant: e.activeVariant.name, alias: e.activeVariant.alias, audience: `${e.activeVariant.audience} (${e.activeVariant.audienceSource})` }
      : { matched: false, variant: "default" }) as Record<string, string | boolean>,
    sensitive: e.kind === "behavioral" && !!e.activeVariant,
    correlation: { experienceShortUid: e.shortUid, aliases: e.activeVariant ? [e.activeVariant.alias] : [], lyticsSlug: e.activeVariant?.lyticsSlug },
  }));
  return { ...s, visitor: timing.returning === undefined ? "unknown" : timing.returning ? "existing" : "fresh", lyticsInput, activity: [...decisions, ...requestActivity()] };
}
