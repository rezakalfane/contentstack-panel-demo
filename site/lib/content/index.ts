import "server-only";
import { cache } from "react";
import { CS_LOCALE, type Locale } from "../locales";
import { toProductLinks, type ProductLink } from "../nav";
import { getVariantAliases } from "../personalize";
import type { Persona } from "../personas";
import { fixtureEntry, fixtureList } from "./fixtures";
import { liveFindAll, liveFindOne } from "./live";
import type { Announcement, BehavioralSlot, EventEntry, LearningPath, Page, Playbook, PreviewParams, SiteSettings } from "./types";

export type { ProductLink };
export type DataMode = "fixtures" | "live";
export const DATA_MODE: DataMode = process.env.DATA_MODE === "live" ? "live" : "fixtures";

const PAGE_REFS = [
  "components.path_list.paths",
  "components.event_list.events",
  "components.playbook_list.playbooks",
  "components.tier_compare.tiers",
  "components.faq_list.faqs",
];

export const getSettings = cache(async (locale: Locale): Promise<SiteSettings | null> => {
  const l = CS_LOCALE[locale];
  if (DATA_MODE === "fixtures") return fixtureEntry<SiteSettings>("site_settings", () => true, l);
  return liveFindOne<SiteSettings>("site_settings", "slug", "site-settings", { locale: l });
});

export const getAnnouncement = cache(async (locale: Locale, persona: Persona): Promise<Announcement | null> => {
  const l = CS_LOCALE[locale];
  if (DATA_MODE === "fixtures") return fixtureEntry<Announcement>("announcement", (f) => f.slug === "announcement-main", l, persona);
  return liveFindOne<Announcement>("announcement", "slug", "announcement-main", { locale: l, variants: await getVariantAliases() });
});

export async function getPage(url: string, locale: Locale, persona: Persona, preview?: PreviewParams): Promise<Page | null> {
  const l = CS_LOCALE[locale];
  if (DATA_MODE === "fixtures") return fixtureEntry<Page>("page", (f) => f.url === url, l, persona);
  return liveFindOne<Page>("page", "url", url, { locale: l, preview, refs: PAGE_REFS, variants: await getVariantAliases() });
}

/** Products navigation, from the CMS (no entry ids in the UI). One small request (title and url only), memoised per render.
 * Sorted by title so the order is predictable and needs no extra field. */
export const listProductPages = cache(async (locale: Locale): Promise<ProductLink[]> => {
  const l = CS_LOCALE[locale];
  const pages = DATA_MODE === "fixtures" ? fixtureList<Page>("page", l) : await liveFindAll<Page>("page", { locale: l, only: ["title", "url"] });
  return toProductLinks(pages, locale);
});

export async function getPath(slug: string, locale: Locale, preview?: PreviewParams): Promise<LearningPath | null> {
  const l = CS_LOCALE[locale];
  if (DATA_MODE === "fixtures") return fixtureEntry<LearningPath>("learning_path", (f) => f.slug === slug, l);
  return liveFindOne<LearningPath>("learning_path", "slug", slug, { locale: l, preview, refs: ["expert"] });
}

export async function getEvent(slug: string, locale: Locale, preview?: PreviewParams): Promise<EventEntry | null> {
  const l = CS_LOCALE[locale];
  if (DATA_MODE === "fixtures") return fixtureEntry<EventEntry>("event", (f) => f.slug === slug, l);
  return liveFindOne<EventEntry>("event", "slug", slug, { locale: l, preview, refs: ["host"] });
}

export async function listPaths(locale: Locale): Promise<LearningPath[]> {
  const l = CS_LOCALE[locale];
  return DATA_MODE === "fixtures" ? fixtureList<LearningPath>("learning_path", l) : liveFindAll<LearningPath>("learning_path", { locale: l });
}

export async function listEvents(locale: Locale): Promise<EventEntry[]> {
  const l = CS_LOCALE[locale];
  const all = DATA_MODE === "fixtures" ? fixtureList<EventEntry>("event", l) : await liveFindAll<EventEntry>("event", { locale: l });
  return [...all].sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
}

export async function listPlaybooks(locale: Locale): Promise<Playbook[]> {
  const l = CS_LOCALE[locale];
  return DATA_MODE === "fixtures" ? fixtureList<Playbook>("playbook", l) : liveFindAll<Playbook>("playbook", { locale: l });
}

/** Home behavioral slot. Live: Delivery API with the visitor's resolved aliases (only the Lytics experience has a
 * variant for this type). Fixtures: the default content (Lytics variants are not simulated). */
export const getBehavioralSlot = cache(async (locale: Locale, preview?: PreviewParams): Promise<BehavioralSlot | null> => {
  const l = CS_LOCALE[locale];
  if (DATA_MODE === "fixtures") return fixtureEntry<BehavioralSlot>("behavioral_slot", (f) => f.slug === "home-behavioral", l);
  return liveFindOne<BehavioralSlot>("behavioral_slot", "slug", "home-behavioral", { locale: l, preview, variants: await getVariantAliases() });
});
