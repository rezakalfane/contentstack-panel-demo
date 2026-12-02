import { CollectionTiles } from "@/components/Blocks";
import { bucket } from "@/lib/content";
import { siteContext } from "@/lib/context";

export const dynamic = "force-dynamic";

export default async function Collections({ params }: { params: Promise<{ stack: string; locale: string }> }) {
  const { stack, locale } = await params;
  const { data, cs, base } = await siteContext(stack, locale);
  const block = Object.assign({}, ...(bucket(data, cs, "page")[0]?.components ?? [])).collection_tiles ?? {};
  return <main><CollectionTiles block={block} collections={bucket(data, cs, "collection")} ctx={{ base, cs }} /></main>;
}
