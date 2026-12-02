import "server-only";
import announcement from "@/content/fixtures/announcement.json";
import behavioralSlot from "@/content/fixtures/behavioral_slot.json";
import event from "@/content/fixtures/event.json";
import expert from "@/content/fixtures/expert.json";
import faq from "@/content/fixtures/faq.json";
import learningPath from "@/content/fixtures/learning_path.json";
import page from "@/content/fixtures/page.json";
import partnerTier from "@/content/fixtures/partner_tier.json";
import playbook from "@/content/fixtures/playbook.json";
import siteSettings from "@/content/fixtures/site_settings.json";
import type { Persona } from "../personas";
import { merge } from "./merge";

interface FixtureEntry {
  key: string;
  fields: Record<string, unknown>;
  locales?: Record<string, Record<string, unknown>>;
  variants?: Record<string, { fields?: Record<string, unknown>; locales?: Record<string, Record<string, unknown>> }>;
}

const DATA: Record<string, FixtureEntry[]> = {
  announcement, behavioral_slot: behavioralSlot, event, expert, faq, learning_path: learningPath, page, partner_tier: partnerTier,
  playbook, site_settings: siteSettings,
} as unknown as Record<string, FixtureEntry[]>;

const MASTER = "en-us";

function localized(e: FixtureEntry, locale: string, persona?: Persona): Record<string, unknown> {
  let out = locale === MASTER ? e.fields : merge<Record<string, unknown>>(e.fields, e.locales?.[locale]);
  for (const audience of persona?.audiences ?? []) {
    const v = e.variants?.[audience];
    if (!v) continue;
    const variant = locale === MASTER ? v.fields : merge(v.fields ?? {}, v.locales?.[locale]);
    out = merge(out, variant);
  }
  return out;
}

function resolve(value: unknown, locale: string, depth: number): unknown {
  if (Array.isArray(value)) {
    return value.flatMap((v) => {
      const r = resolve(v, locale, depth);
      return isRef(v) ? (r === null ? [] : [r]) : [r];
    });
  }
  if (isRef(value)) {
    if (depth <= 0) return null;
    const [ct, key] = value.$ref.split(":");
    const e = DATA[ct]?.find((x) => x.key === key);
    return e ? toEntry(ct, e, locale, undefined, depth - 1) : null;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => {
        const r = resolve(v, locale, depth);
        // single references are delivered as one-item arrays, like the CDA
        return [k, isRef(v) ? (r ? [r] : []) : r];
      }),
    );
  }
  return value;
}

function isRef(v: unknown): v is { $ref: string } {
  return !!v && typeof v === "object" && !Array.isArray(v) && "$ref" in v;
}

function toEntry(ct: string, e: FixtureEntry, locale: string, persona: Persona | undefined, depth = 2) {
  const fields = resolve(localized(e, locale, persona), locale, depth) as Record<string, unknown>;
  return { uid: e.key, _content_type_uid: ct, locale, ...fields };
}

export function fixtureEntry<T>(ct: string, where: (f: Record<string, unknown>) => boolean, locale: string, persona?: Persona): T | null {
  const e = DATA[ct]?.find((x) => where(x.fields));
  return e ? (toEntry(ct, e, locale, persona) as T) : null;
}

export function fixtureList<T>(ct: string, locale: string, persona?: Persona): T[] {
  return (DATA[ct] ?? []).map((e) => toEntry(ct, e, locale, persona) as T);
}
