// MAISON content, read from the Contentstack Delivery API (EU, preview) on the server. No CMA export and no fallback.
// Credentials come from this app's .env.local (server-only). Only server components call getBrand().
import { cache } from "react";
import { loadStorefront } from "@storefront/core/src/delivery";
import { withPresentation } from "@storefront/core/src/presentation";
import { getPreviewParams, getPzState, LIVE_PREVIEW } from "@storefront/core/src/preview";
import type { StorefrontData } from "@storefront/core";

// TEMPORARY presentation images (see packages/storefront/src/presentation.ts). Used only where the CMS image is empty.
// The hero is the chosen option 01 from brand-image-pack (AI-generated; the DAM asset is uploaded but not yet linked).
const PRESENTATION = {
  hero: "/presentation/maison/hero.jpg",
  collections: { "signature-pieces": "/presentation/maison/signature-pieces.jpg", outerwear: "/presentation/maison/outerwear.jpg", knitwear: "/presentation/maison/knitwear.jpg", accessories: "/presentation/maison/accessories.jpg" },
  stories: { "style-culture-and-craft": "/presentation/maison/editorial.jpg" },
  // Exact-SKU photos supplied for these three products; all five named products have a photo.
  products: { "tailored-wool-coat": "/presentation/maison/products/tailored-wool-coat.webp", "silk-signature-scarf": "/presentation/maison/products/silk-signature-scarf.webp", "signature-knitwear": "/presentation/maison/products/signature-knitwear.jpg", "cashmere-ribbed-knit": "/presentation/maison/products/cashmere-ribbed-knit.webp" },
  productPlaceholder: "/presentation/maison/product-placeholder.svg",
};

export const getBrand = cache(async (): Promise<StorefrontData> =>
  withPresentation(
    await loadStorefront({
      brand: "maison",
      region: process.env.CONTENTSTACK_REGION,
      apiKey: process.env.CONTENTSTACK_API_KEY,
      token: process.env.CONTENTSTACK_DELIVERY_TOKEN,
      environment: process.env.CONTENTSTACK_ENVIRONMENT,
      previewToken: process.env.CONTENTSTACK_PREVIEW_TOKEN,
      livePreview: LIVE_PREVIEW,
      preview: await getPreviewParams(),
      variantAliases: (await getPzState()).aliases,
    }),
    PRESENTATION,
  ),
);
