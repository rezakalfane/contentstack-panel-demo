// Locale codes are validated against Contentstack's own list (GET /v3/locales?include_all=true,
// saved 2026-11-21 in contentstack-locales.json: 270 codes). Plan limit: 20 locales per stack.
import all from "./contentstack-locales.json" with { type: "json" };

const LOCALES = all as Record<string, string>;
export const MAX_LOCALES_PER_STACK = 20;

export function normalizeLocale(code: unknown): string {
  return String(code ?? "").trim().toLowerCase().replace("_", "-");
}

export function isLocaleCode(code: unknown): boolean {
  return normalizeLocale(code) in LOCALES;
}

export function localeName(code: string): string {
  return LOCALES[normalizeLocale(code)] ?? code;
}

export function allLocales(): { code: string; name: string }[] {
  return Object.entries(LOCALES).map(([code, name]) => ({ code, name }));
}

export const SUGGESTED_LOCALES = ["en-us", "en-gb", "fr-fr", "de-de", "it-it", "es-es", "nl-nl", "pt-pt", "sv-se", "pl-pl", "ar-ae", "ja-jp"];
