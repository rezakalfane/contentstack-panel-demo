// VOLT content, read from the Contentstack Delivery API (EU, preview) on the server. No CMA export and no fallback.
// Credentials come from this app's .env.local (server-only). Only server components call getBrand().
import { cache } from "react";
import { loadStorefront } from "@storefront/core/src/delivery";
import { withPresentation } from "@storefront/core/src/presentation";
import { getPreviewParams, getPzState, LIVE_PREVIEW } from "@storefront/core/src/preview";
import type { StorefrontData } from "@storefront/core";

// TEMPORARY presentation images (see packages/storefront/src/presentation.ts). Used only where the CMS image is empty.
const PRESENTATION = {
  hero: "/presentation/volt/hero.jpg",
  // Generated product-style images supplied by the project owner, one per named SKU (personal demo use only).
  products: {
    "amd-ryzen-9-9950x": "/presentation/volt/products/amd-ryzen-9-9950x.jpg",
    "nvidia-geforce-rtx-5080": "/presentation/volt/products/nvidia-geforce-rtx-5080.jpg",
    "asus-rog-strix-x870e-e": "/presentation/volt/products/asus-rog-strix-x870e-e.jpg",
    "corsair-dominator-ddr5-64gb": "/presentation/volt/products/corsair-dominator-ddr5-64gb.jpg",
    "samsung-990-pro-2-tb": "/presentation/volt/products/samsung-990-pro-2-tb.jpg",
  },
  productPlaceholder: "/presentation/volt/product-placeholder.svg",
  stories: { "build-for-what-you-do": "/presentation/volt/story-desk-setup.jpg" },
  collections: { processors: "/presentation/volt/processors.jpg", motherboards: "/presentation/volt/motherboards.jpg", "memory-storage": "/presentation/volt/memory-storage.jpg", "graphics-cards": "/presentation/volt/graphics-cards.jpg" },
};

export const getBrand = cache(async (): Promise<StorefrontData> =>
  withPresentation(
    await loadStorefront({
      brand: "volt",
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
