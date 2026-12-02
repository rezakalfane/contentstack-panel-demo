// TEMPORARY frontend presentation images. They are used only where the CMS image is empty:
// a page hero, a collection card, a story (editorial) cover, or a product card placeholder.
// Nothing here is written to Contentstack. Each one is marked `presentation: true` in the data.
// Remove an entry as soon as the CMS image is linked and published to preview.
import { assetUrl, type StorefrontData } from "./index";

export type Presentation = {
  hero?: string;
  collections?: Record<string, string>;
  stories?: Record<string, string>;
  // Product cards: a photo only for the exact SKU it shows (by slug); otherwise a neutral, labelled placeholder.
  products?: Record<string, string>;
  productPlaceholder?: string;
};

function presented(url: string): { url: string; filename: string; presentation: true } {
  return { url, filename: url.split("/").pop() ?? url, presentation: true };
}

export function withPresentation(data: StorefrontData, p: Presentation): StorefrontData {
  for (const loc of Object.keys(data.locales)) {
    const block = data.locales[loc];
    if (p.hero) {
      for (const page of block.page ?? []) {
        const comp = (page.components ?? []).find((c: any) => c && typeof c === "object" && "hero" in c);
        if (comp && !assetUrl(comp.hero?.image?.image)) {
          comp.hero.image = { ...(comp.hero.image ?? {}), image: presented(p.hero) };
        }
      }
    }
    if (p.collections) {
      for (const c of block.collection ?? []) {
        const url = c.slug ? p.collections[c.slug] : undefined;
        if (url && !assetUrl(c.image?.image)) c.image = { ...(c.image ?? {}), image: presented(url) };
      }
    }
    if (p.stories) {
      for (const s of block.story ?? []) {
        const url = s.slug ? p.stories[s.slug] : undefined;
        if (url && !assetUrl(s.cover?.image)) s.cover = { ...(s.cover ?? {}), image: presented(url) };
      }
    }
    if (p.productPlaceholder || p.products) {
      for (const pr of block.product ?? []) {
        const url = (pr.slug && p.products?.[pr.slug]) || p.productPlaceholder;
        if (url && !assetUrl(pr.image?.image)) pr.image = { ...(pr.image ?? {}), image: presented(url) };
      }
    }
  }
  return data;
}
