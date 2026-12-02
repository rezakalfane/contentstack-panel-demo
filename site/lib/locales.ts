export const LOCALES = ["en", "de", "fr"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** URL prefix -> Contentstack locale code */
export const CS_LOCALE: Record<Locale, string> = { en: "en-us", de: "de-de", fr: "fr-fr" };
export const LOCALE_LABEL: Record<Locale, string> = { en: "English", de: "Deutsch", fr: "Français" };

export function isLocale(v: string | undefined): v is Locale {
  return !!v && (LOCALES as readonly string[]).includes(v);
}

/** Turn a content path ("/#paths", "/events/x") into a localized href. External URLs pass through. */
export function localHref(locale: Locale, href: string | undefined): string {
  if (!href) return `/${locale}`;
  if (/^https?:\/\//.test(href)) return href;
  if (href === "/") return `/${locale}`;
  if (href.startsWith("/#")) return `/${locale}${href.slice(1)}`;
  return `/${locale}${href.startsWith("/") ? href : `/${href}`}`;
}
