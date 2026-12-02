import "server-only";
import { getSettings } from "@/lib/content";
import type { Locale } from "@/lib/locales";
import { productFromPath } from "./context";
import { resolveAssistantConfig, type RawAssistantConfig } from "./config";
import { signHint } from "./context-token";
import type { RegisteredConfig } from "./config-store";
import { secretFrom } from "./session";

// Server-side resolution. The page (or the layout) has already fetched its CMS entry; this only merges and signs, so it adds no
// Contentstack request. `getSettings` is memoised per request, so the global defaults are not fetched twice either.

const secret = () => secretFrom({ ASSISTANT_COOKIE_SECRET: process.env.ASSISTANT_COOKIE_SECRET, KNOWLEDGE_API_KEY: process.env.KNOWLEDGE_API_KEY });

/** Global defaults only: used by the layout, before (or without) a page registration. Scope is the locale, not a page. */
export async function defaultAssistant(locale: Locale): Promise<Omit<RegisteredConfig, "page">> {
  const settings = await getSettings(locale);
  const { ui, hint } = resolveAssistantConfig({ locale, product: null, defaults: settings?.assistant });
  return { ui, token: signHint(secret(), { k: "d", l: locale }, hint) };
}

/** Defaults overridden by the page's own configuration. `pathname` includes the locale, e.g. "/fr/products/personalize". */
export async function pageAssistant(locale: Locale, pathname: string, page?: { assistant?: RawAssistantConfig } | null): Promise<RegisteredConfig> {
  const settings = await getSettings(locale);
  const { ui, hint } = resolveAssistantConfig({ locale, product: productFromPath(pathname), page: page?.assistant, defaults: settings?.assistant });
  return { page: pathname, ui, token: signHint(secret(), { k: "p", p: pathname, l: locale }, hint) };
}
