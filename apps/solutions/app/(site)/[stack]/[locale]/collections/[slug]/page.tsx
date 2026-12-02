import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCards } from "@/components/Blocks";
import { bucket, bySlug } from "@/lib/content";
import { siteContext } from "@/lib/context";

export const dynamic = "force-dynamic";

export default async function CollectionPage({ params }: { params: Promise<{ stack: string; locale: string; slug: string }> }) {
  const { stack, locale, slug } = await params;
  const { data, cs, base } = await siteContext(stack, locale);
  const collection = bySlug(bucket(data, cs, "collection"), slug);
  if (!collection) notFound();
  const all = bucket(data, cs, "product");
  const products = ((collection.products as { slug?: string }[]) ?? []).map((r) => bySlug(all, r.slug ?? "")).filter((p): p is NonNullable<typeof p> => !!p);
  return (
    <main>
      <div className="crumb"><Link href={`${base}/collections`}>←</Link> / {collection.title}</div>
      <section className="section" style={{ borderTop: 0 }}>
        {collection.kind && <div className="eyebrow">{collection.kind}</div>}
        <h1 style={{ fontSize: 44, margin: "8px 0 8px" }}>{collection.title}</h1>
        {collection.summary && <p className="muted">{collection.summary}</p>}
        <div style={{ marginTop: 28 }}><ProductCards products={products} ctx={{ base, cs }} /></div>
      </section>
    </main>
  );
}
