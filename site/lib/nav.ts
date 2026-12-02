import { localHref, type Locale } from "./locales.ts";

/** A product page as the navigation sees it. */
export interface ProductLink { title: string; url: string }
export interface NavLinkItem { label: string; href: string }

/** Published `page` entries under /products/<slug>, sorted by title for the locale. Nothing here names an entry. */
export function toProductLinks(pages: ReadonlyArray<{ title?: unknown; url?: unknown }>, locale: Locale): ProductLink[] {
  return pages
    .filter((p): p is { title: string; url: string } => typeof p.title === "string" && !!p.title.trim() && typeof p.url === "string" && /^\/products\/[a-z0-9-]+$/.test(p.url))
    .map((p) => ({ title: p.title.trim(), url: p.url }))
    .sort((a, b) => a.title.localeCompare(b.title, locale));
}

export const toNavItems = (locale: Locale, items: ReadonlyArray<{ title?: string; label?: string; url?: string; href?: string }>): NavLinkItem[] =>
  items.map((i) => ({ label: (i.label ?? i.title ?? "").toString(), href: localHref(locale, i.href ?? i.url) }));

/** Active state: the same path (ignoring a trailing slash and the query); a link to a section of a page ("#paths") is never active. */
export function isActivePath(current: string, href: string): boolean {
  if (href.includes("#")) return false;
  const strip = (p: string) => p.split("?")[0]!.replace(/\/+$/, "") || "/";
  return strip(current) === strip(href);
}

/** The path after the locale segment: "/fr/products/automate" -> "/products/automate", "/fr" -> "". Used by the language and persona switchers. */
export const subpathOf = (pathname: string): string => pathname.split("?")[0]!.replace(/^\/(en|de|fr)(?=\/|$)/, "").replace(/\/+$/, "");
