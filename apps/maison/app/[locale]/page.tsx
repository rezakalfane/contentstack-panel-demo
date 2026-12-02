import { notFound } from "next/navigation";
import { bucket, bySlug, isLocale, LOCALES, uiStrings, type Locale } from "@storefront/core";
import { AffinityBand, CollectionTiles, Hero, ProductGrid, Showcase, StoryFeature } from "@/components/Blocks";
import { getBrand } from "@/lib/data";
import { getPzState } from "@storefront/core/src/preview";
import { personalizeHome } from "@storefront/core/src/personalization";

export const dynamicParams = false;
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const maison = await getBrand();
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const page = bucket(maison, locale, "page")[0];
  if (!page) notFound();
  const collections = bucket(maison, locale, "collection");
  const products = bucket(maison, locale, "product");
  const stories = bucket(maison, locale, "story");
  const strings = uiStrings(maison, locale);
  const blocks: Record<string, any> = Object.assign({}, ...(page.components ?? []));
  const featured = products.slice(0, 3);
  const ph = personalizeHome({ data: maison, locale, hero: blocks.hero, products, defaultFeatured: featured, state: await getPzState() });
  return (
    <main>
      {blocks.hero && <Hero block={ph.hero ?? blocks.hero} locale={locale} />}
      {blocks.affinity_banner && <div style={{ padding: "0 0" }}><AffinityBand block={blocks.affinity_banner} /></div>}
      {blocks.collection_tiles && <CollectionTiles block={blocks.collection_tiles} collections={collections} locale={locale} />}
      {blocks.product_grid && <ProductGrid block={blocks.product_grid} products={ph.featured} locale={locale} strings={strings} />}
      {blocks.story_feature && <StoryFeature story={stories.find((s) => s.slug === blocks.story_feature.story?.slug) ?? stories[0]} locale={locale} />}
      {blocks.platform_showcase && <Showcase block={blocks.platform_showcase} />}
    </main>
  );
}
