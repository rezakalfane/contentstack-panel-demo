// Helpers over the data the shared loader returns: data.locales[<contentstack locale>][<content type>] = entries. No brand data lives here.
import type { StorefrontData } from "@storefront/core";
import { specLabel } from "./labels.ts";
import { intlLocale } from "./locales.ts";

export type Entry = { slug?: string; title?: string; [k: string]: any };
type Asset = { url?: string } | null | undefined;

export function bucket(data: StorefrontData, cs: string, type: string): Entry[] {
  return ((data.locales[cs] as Record<string, Entry[]> | undefined)?.[type]) ?? [];
}
export const bySlug = (list: Entry[], slug: string): Entry | undefined => list.find((e) => e.slug === slug);
export const assetUrl = (a: Asset): string | null => a?.url ?? null;

export function money(amount: number | null | undefined, currency: string | null | undefined, cs: string): string | null {
  if (typeof amount !== "number") return null;
  try { return new Intl.NumberFormat(intlLocale(cs), { style: "currency", currency: currency || "EUR", maximumFractionDigits: 0 }).format(amount); }
  catch { return `${amount} ${currency ?? ""}`.trim(); }
}

export function uiStrings(data: StorefrontData, cs: string): Record<string, string> {
  return (bucket(data, cs, "site_settings")[0]?.ui_strings as Record<string, string>) ?? {};
}

export const humanize = (key: string): string => {
  const s = key.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Specification rows from a product's brand attributes: whatever the industry's model stores, only values that exist (nothing is invented). */
export function specRows(attrs: Record<string, any> | undefined, cs?: string): { key: string; label: string; value: string }[] {
  const rows: { key: string; label: string; value: string }[] = [];
  const empty = (v: any) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
  for (const [key, v] of Object.entries(attrs ?? {})) {
    if (empty(v)) continue;
    if (Array.isArray(v) && v.some((x) => x && typeof x === "object")) {
      for (const item of v as Record<string, any>[]) {
        const title = item.title ?? item.label ?? item.name;
        const rest = Object.entries(item).filter(([k, x]) => !["title", "label", "name"].includes(k) && !empty(x)).map(([, x]) => (typeof x === "object" ? JSON.stringify(x) : String(x)));
        if (rest.length) rows.push({ key: `${key}:${title ?? rows.length}`, label: title ? String(title) : (cs && specLabel(key, cs)) || humanize(key), value: rest.join(", ") });
      }
      continue;
    }
    rows.push({ key, label: (cs && specLabel(key, cs)) || humanize(key), value: Array.isArray(v) ? v.join(", ") : String(v) });
  }
  return rows;
}

/** Stable hue from a title, so a placeholder looks the same on every render. */
export function hueOf(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}
export const initials = (text: string): string => text.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
