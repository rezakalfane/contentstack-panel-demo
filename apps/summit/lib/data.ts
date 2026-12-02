// SUMMIT content, read from the Contentstack Delivery API (EU, preview) on the server. No CMA export and no fallback.
// Credentials come from this app's .env.local (server-only). Only server components call getBrand().
import { cache } from "react";
import { loadStorefront } from "@storefront/core/src/delivery";
import { withPresentation } from "@storefront/core/src/presentation";
import { getPreviewParams, getPzState, LIVE_PREVIEW } from "@storefront/core/src/preview";
import type { StorefrontData } from "@storefront/core";

// TEMPORARY presentation images (see packages/storefront/src/presentation.ts). Used only where the CMS image is empty.
const PRESENTATION = {
  hero: "/presentation/summit/hero.jpg",
  // Supplied photos. Four show another company's product (Garmin, Wild Country, Thule, Fjern/Vibram); owner chose to use them as they are for a personal demo.
  products: {
    "alpine-pro-shell-jacket": "/presentation/summit/products/alpine-pro-shell-jacket.webp",
    "basecamp-3-tent": "/presentation/summit/products/basecamp-3-tent.jpg",
    "summit-trail-gps-watch": "/presentation/summit/products/summit-trail-gps-watch.webp",
    "summit-trail-35l-backpack": "/presentation/summit/products/summit-trail-35l-backpack.webp",
    "summit-hike-pro-boots": "/presentation/summit/products/summit-hike-pro-boots.webp",
  },
  productPlaceholder: "/presentation/summit/product-placeholder.svg",
  // Supplied panorama (1940 x 480). Low resolution for a 2x display; used as the editorial cover only.
  stories: { "the-mont-blanc-trek": "/presentation/summit/mont-blanc-trek.webp" },
    collections: { "ski-snow": "/presentation/summit/ski-snow.jpg", hiking: "/presentation/summit/hiking.jpg", camping: "/presentation/summit/camping.jpg", biking: "/presentation/summit/biking.jpg" },
};

export const getBrand = cache(async (): Promise<StorefrontData> =>
  withPresentation(
    await loadStorefront({
      brand: "summit",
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
