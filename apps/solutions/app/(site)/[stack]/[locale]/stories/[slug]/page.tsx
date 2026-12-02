import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCards } from "@/components/Blocks";
import { Media } from "@/components/Media";
import { bucket, bySlug } from "@/lib/content";
import { siteContext } from "@/lib/context";

export const dynamic = "force-dynamic";

export default async function StoryPage({ params }: { params: Promise<{ stack: string; locale: string; slug: string }> }) {
  const { stack, locale, slug } = await params;
  const { data, cs, base } = await siteContext(stack, locale);
  const story = bySlug(bucket(data, cs, "story"), slug);
  if (!story) notFound();
  const all = bucket(data, cs, "product");
  const related = ((story.related_products as { slug?: string }[]) ?? []).map((r) => bySlug(all, r.slug ?? "")).filter((p): p is NonNullable<typeof p> => !!p);
  return (
    <main>
      <div className="crumb"><Link href={base}>←</Link> / {story.title}</div>
      <article style={{ maxWidth: 720, margin: "0 auto", padding: "24px 0 48px" }}>
        <div className="eyebrow">{story.kicker}</div>
        <h1 style={{ fontSize: "clamp(34px,5vw,56px)", margin: "10px 0 20px" }}>{story.title}</h1>
        <Media media={story.cover} title={story.title ?? ""} wide />
        <p style={{ fontSize: 19, marginTop: 24 }}>{story.summary}</p>
        {story.body && <div className="muted" style={{ whiteSpace: "pre-line" }}>{story.body}</div>}
      </article>
      {related.length > 0 && <section className="section"><ProductCards products={related} ctx={{ base, cs }} /></section>}
    </main>
  );
}
