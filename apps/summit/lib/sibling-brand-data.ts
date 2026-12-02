// Server-only loader for sibling brands (MAISON & VOLT) so the Cross-Brand Compare Website
// can render all 3 Launchpad EMEA storefronts on the same origin with their exact Contentstack
// Delivery API content, Personalize Edge audiences, and brand stylesheets.
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import type { StorefrontData } from "@storefront/core";
import { loadStorefront } from "@storefront/core/src/delivery";
import { withPresentation } from "@storefront/core/src/presentation";
import { BRAND_AUDIENCES, EMPTY_PZ, type PzState } from "@storefront/core/src/personalization";
import { evaluateAudience } from "@storefront/core/src/personalize-edge";

export type SiblingBrand = "maison" | "volt";

export function isSiblingBrand(v: string): v is SiblingBrand {
  return v === "maison" || v === "volt";
}

const PRESENTATION_MAPS: Record<SiblingBrand, Parameters<typeof withPresentation>[1]> = {
  maison: {
    hero: "/api/brand-asset/maison/hero.jpg",
    collections: {
      "signature-pieces": "/api/brand-asset/maison/signature-pieces.jpg",
      outerwear: "/api/brand-asset/maison/outerwear.jpg",
      knitwear: "/api/brand-asset/maison/knitwear.jpg",
      accessories: "/api/brand-asset/maison/accessories.jpg",
    },
    stories: { "style-culture-and-craft": "/api/brand-asset/maison/editorial.jpg" },
    products: {
      "tailored-wool-coat": "/api/brand-asset/maison/products/tailored-wool-coat.webp",
      "silk-signature-scarf": "/api/brand-asset/maison/products/silk-signature-scarf.webp",
      "signature-knitwear": "/api/brand-asset/maison/products/signature-knitwear.jpg",
      "cashmere-ribbed-knit": "/api/brand-asset/maison/products/cashmere-ribbed-knit.webp",
    },
    productPlaceholder: "/api/brand-asset/maison/product-placeholder.svg",
  },
  volt: {
    hero: "/api/brand-asset/volt/hero.jpg",
    products: {
      "amd-ryzen-9-9950x": "/api/brand-asset/volt/products/amd-ryzen-9-9950x.jpg",
      "nvidia-geforce-rtx-5080": "/api/brand-asset/volt/products/nvidia-geforce-rtx-5080.jpg",
      "asus-rog-strix-x870e-e": "/api/brand-asset/volt/products/asus-rog-strix-x870e-e.jpg",
      "corsair-dominator-ddr5-64gb": "/api/brand-asset/volt/products/corsair-dominator-ddr5-64gb.jpg",
      "samsung-990-pro-2-tb": "/api/brand-asset/volt/products/samsung-990-pro-2-tb.jpg",
    },
    productPlaceholder: "/api/brand-asset/volt/product-placeholder.svg",
    stories: { "build-for-what-you-do": "/api/brand-asset/volt/story-desk-setup.jpg" },
    collections: {
      processors: "/api/brand-asset/volt/processors.jpg",
      motherboards: "/api/brand-asset/volt/motherboards.jpg",
      "memory-storage": "/api/brand-asset/volt/memory-storage.jpg",
      "graphics-cards": "/api/brand-asset/volt/graphics-cards.jpg",
    },
  },
};

function siblingAppDir(brand: SiblingBrand): string {
  // process.cwd() is apps/summit when running `npm run dev:summit`, or repo root in some environments.
  const direct = path.resolve(process.cwd(), "..", brand);
  if (fs.existsSync(path.join(direct, "package.json"))) return direct;
  return path.resolve(process.cwd(), "apps", brand);
}

const envCache = new Map<SiblingBrand, Record<string, string>>();
const cssCache = new Map<SiblingBrand, string>();

function readSiblingEnv(brand: SiblingBrand): Record<string, string> {
  const cached = envCache.get(brand);
  if (cached) return cached;
  const out: Record<string, string> = {};
  const envPath = path.join(siblingAppDir(brand), ".env.local");
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
  }
  envCache.set(brand, out);
  return out;
}

export function getSiblingBrandCss(brand: SiblingBrand): string {
  const cached = cssCache.get(brand);
  if (cached) return cached;
  const cssPath = path.join(siblingAppDir(brand), "app", "globals.css");
  const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
  cssCache.set(brand, css);
  return css;
}

export function getSiblingAssetDir(brand: SiblingBrand): string {
  return path.join(siblingAppDir(brand), "public", "presentation", brand);
}

export async function loadSiblingBrandPreview(
  brand: SiblingBrand,
  audienceKey?: string | null,
): Promise<{ data: StorefrontData; pzState: PzState }> {
  const env = readSiblingEnv(brand);
  const validKeys = (BRAND_AUDIENCES[brand] ?? []).map((a) => a.key);
  const chosen = audienceKey && validKeys.includes(audienceKey) ? audienceKey : null;
  const projectUid = env.CONTENTSTACK_PERSONALIZE_PROJECT_UID;

  let pzState: PzState = EMPTY_PZ;
  if (!projectUid) {
    pzState = { status: "off", audience: null, aliases: [], experiences: [], ms: null };
  } else if (!chosen) {
    pzState = { status: "idle", audience: null, aliases: [], experiences: [], ms: null };
  } else {
    const req = new NextRequest(`http://localhost:3002/preview-brand/${brand}/en?audience=${encodeURIComponent(chosen)}`);
    pzState = await evaluateAudience(projectUid, chosen, req);
  }

  const rawData = await loadStorefront({
    brand,
    region: env.CONTENTSTACK_REGION || "eu",
    apiKey: env.CONTENTSTACK_API_KEY,
    token: env.CONTENTSTACK_DELIVERY_TOKEN,
    environment: env.CONTENTSTACK_ENVIRONMENT || "preview",
    previewToken: env.CONTENTSTACK_PREVIEW_TOKEN,
    livePreview: false,
    variantAliases: pzState.aliases,
  });

  const data = withPresentation(rawData, PRESENTATION_MAPS[brand]);
  return { data, pzState };
}
