// Shared storefront logic: locales, slug lookup, asset URLs, money, UI strings. No brand data is imported here, so no brand's
// content can reach another brand's bundle. Each app imports only its own data file and passes it in.

export const LOCALES = ["en", "fr", "de"] as const;
export type Locale = (typeof LOCALES)[number];
export const CS_LOCALE: Record<Locale, string> = { en: "en-us", fr: "fr-fr", de: "de-de" };
export const LOCALE_LABEL: Record<Locale, string> = { en: "English", fr: "Français", de: "Deutsch" };
const INTL: Record<Locale, string> = { en: "en-IE", fr: "fr-FR", de: "de-DE" };

export function isLocale(v: string): v is Locale {
  return (LOCALES as readonly string[]).includes(v);
}

// Minimal shapes of the exported CMA entries (see contentstack/brands/export_storefront.py).
export type Asset = { uid?: string; url?: string; filename?: string; description?: string | null; file_size?: string | number } | null | undefined;
export type Entry = { slug?: string; title?: string; [k: string]: any };
export type StorefrontData = {
  brand: string;
  source: string;
  note: string;
  exported_at: string;
  locales: Record<string, Record<"site_settings" | "page" | "product" | "collection" | "story" | "home_personalization", Entry[]>>;
};

export function bucket(data: StorefrontData, locale: Locale, type: keyof StorefrontData["locales"][string]): Entry[] {
  return data.locales[CS_LOCALE[locale]]?.[type] ?? [];
}

// Matching is always by the stable slug, never by list position (the locale lists are not guaranteed to share an order).
export function bySlug(list: Entry[], slug: string): Entry | undefined {
  return list.find((e) => e.slug === slug);
}

export function assetUrl(asset: Asset): string | null {
  return asset?.url ?? null;
}

/**
 * The Atlas Visual picker's field (`visual_image`) wins over the native one (`image`, or `hero_image` on home_personalization) wherever both exist: the group's `image`
 * becomes that asset, so every page that already shows `media.image` shows it with no change. A group without a Visual Image is untouched.
 * The group's alt text stays as the editor wrote it; when it is empty, the asset's own description (Atlas writes the analysis there) is used.
 */
export function preferVisualImage<T>(node: T): T {
  if (Array.isArray(node)) { node.forEach((n) => preferVisualImage(n)); return node; }
  if (node && typeof node === "object") {
    const o = node as Record<string, any>;
    const v = o.visual_image;
    if (v && typeof v === "object" && typeof v.url === "string" && v.url) {
      // a media group (image) or home_personalization (hero_image, a plain file field beside a top-level visual_image)
      if ("hero_image" in o && !("image" in o)) o.hero_image = v;
      else o.image = v;
      if (!o.alt && typeof v.description === "string" && v.description) o.alt = v.description;
    }
    for (const child of Object.values(o)) preferVisualImage(child);
  }
  return node;
}

export function money(amount: number | null | undefined, currency: string | null | undefined, locale: Locale): string | null {
  if (typeof amount !== "number") return null;
  return new Intl.NumberFormat(INTL[locale], { style: "currency", currency: currency || "EUR" }).format(amount);
}

export function uiStrings(data: StorefrontData, locale: Locale): Record<string, string> {
  const settings = bucket(data, locale, "site_settings")[0];
  return (settings?.ui_strings as Record<string, string>) ?? {};
}

export function t(strings: Record<string, string>, key: string, vars: Record<string, string> = {}): string {
  let s = strings[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}

export function href(locale: Locale, path: string): string {
  return path === "/" ? `/${locale}` : `/${locale}${path.startsWith("/") ? path : `/${path}`}`;
}

// Back to the Launchpad EMEA demo. A public URL, not a secret.
export function launchpadUrl(): string {
  return process.env.NEXT_PUBLIC_LAUNCHPAD_URL ?? "http://localhost:3000";
}

// The product's price, specs and categories, as stored. Only fields that have a value are shown (nothing is invented).
export function specRows(brandAttributes: Record<string, any> | undefined, labels: Record<string, string>): { key: string; label: string; value: string }[] {
  if (!brandAttributes) return [];
  const rows: { key: string; label: string; value: string }[] = [];
  for (const [key, label] of Object.entries(labels)) {
    const v = brandAttributes[key];
    if (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    rows.push({ key, label, value: Array.isArray(v) ? v.join(", ") : String(v) });
  }
  return rows;
}

// Live Preview edit tag for a field ({} when edit tags are off). Spread it on the element that renders the field.
export function cslp(obj: Record<string, any> | undefined | null, field: string): Record<string, string> {
  return (obj?.$?.[field] as Record<string, string> | undefined) ?? {};
}
