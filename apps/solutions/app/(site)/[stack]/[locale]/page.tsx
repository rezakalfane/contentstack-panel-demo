import { AffinityBand, CollectionTiles, Hero, ProductGrid, Showcase, StoryFeature } from "@/components/Blocks";
import { bucket } from "@/lib/content";
import { siteContext } from "@/lib/context";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Home({ params }: { params: Promise<{ stack: string; locale: string }> }) {
  const { stack, locale } = await params;
  const { data, cs, base } = await siteContext(stack, locale);
  const page = bucket(data, cs, "page")[0];
  if (!page) notFound();
  const blocks: Record<string, any> = Object.assign({}, ...(page.components ?? []));
  const collections = bucket(data, cs, "collection");
  const products = bucket(data, cs, "product");
  const stories = bucket(data, cs, "story");
  const ctx = { base, cs };
  return (
    <main>
      {blocks.hero && <Hero block={blocks.hero} ctx={ctx} />}
      {blocks.affinity_banner && <AffinityBand block={blocks.affinity_banner} />}
      {blocks.collection_tiles && <CollectionTiles block={blocks.collection_tiles} collections={collections} ctx={ctx} />}
      {blocks.product_grid && <ProductGrid block={blocks.product_grid} products={products.slice(0, 4)} ctx={ctx} />}
      {blocks.story_feature && <StoryFeature story={stories.find((s) => s.slug === blocks.story_feature.story?.slug) ?? stories[0]} ctx={ctx} />}
      {blocks.platform_showcase && <Showcase block={blocks.platform_showcase} />}
    </main>
  );
}
