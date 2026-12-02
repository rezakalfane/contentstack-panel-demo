import Link from "next/link";
import { notFound } from "next/navigation";
import { assetUrl, bucket, bySlug, href, isLocale, LOCALES, type Locale, cslp } from "@storefront/core";
import { getBrand } from "@/lib/data";

export const dynamicParams = false;
export async function generateStaticParams() {
  const maison = await getBrand();
  return LOCALES.flatMap((locale) => bucket(maison, locale, "story").map((s) => ({ locale, slug: s.slug as string })));
}

export default async function StoryPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const maison = await getBrand();
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const story = bySlug(bucket(maison, locale, "story"), slug);
  if (!story) notFound();
  const img = assetUrl(story.cover?.image);
  return (
    <main>
      <section className="story">
        {img && <img src={img} alt={story.cover?.alt ?? story.title} />}
        <div className="copy">
          <div className="eyebrow" style={{ color: "#c7d2ff" }} {...cslp(story, "kicker")}>{story.kicker}</div>
          <h1 className="h-hero" style={{ fontSize: "clamp(40px,6vw,84px)" }} {...cslp(story, "title")}>{story.title}</h1>
          <p style={{ fontSize: 18, maxWidth: 680 }} {...cslp(story, "summary")}>{story.summary}</p>
        </div>
      </section>
      <section style={{ padding: "48px 5%", maxWidth: 820 }}>
        <p style={{ fontSize: 18 }}>{story.body ?? ""}</p>
        <Link className="btn" href={href(locale, "/products")} style={{ marginTop: 22 }}>{story.cta?.label}</Link>
      </section>
    </main>
  );
}
