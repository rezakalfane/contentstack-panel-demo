// Content for one stack, read from the Contentstack Delivery API on the server through the shared loader. No fallback data.
import { cache } from "react";
import { loadStorefront } from "@storefront/core/src/delivery";
import { getPreviewParams } from "@storefront/core/src/preview";
import type { StorefrontData } from "@storefront/core";
import type { Site } from "./registry.ts";

// The six types every Solution Builder model has. home_personalization is a Personalize type some stacks do not have.
const TYPES = ["site_settings", "page", "product", "collection", "story"] as const;

export const getStore = cache(async (site: Site): Promise<StorefrontData> => {
  if (!site.token) throw new Error(`${site.stack}: no delivery token (contentstack/.credentials/${site.stack}.env or STOREFRONT_SITES)`);
  const preview = await getPreviewParams();
  return loadStorefront({
    brand: site.stack,
    region: "eu",
    apiKey: site.apiKey,
    token: site.token,
    environment: site.environment,
    previewToken: site.previewToken,
    livePreview: Boolean(site.previewToken),
    preview,
    locales: site.locales,
    types: TYPES,
  });
});
