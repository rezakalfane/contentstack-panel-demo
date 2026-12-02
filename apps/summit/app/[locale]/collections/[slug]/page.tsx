import Link from "next/link";
import { notFound } from "next/navigation";
import { bucket, bySlug, href, isLocale, LOCALES, uiStrings, type Locale, cslp } from "@storefront/core";
import { ProductCards } from "@/components/Blocks";
import { getBrand } from "@/lib/data";

export const dynamicParams = false;
export async function generateStaticParams() {
  const summit = await getBrand();
  return LOCALES.flatMap((locale) => bucket(summit, locale, "collection").map((c) => ({ locale, slug: c.slug as string })));
}

export default async function CollectionPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const summit = await getBrand();
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const collection = bySlug(bucket(summit, locale, "collection"), slug);
  if (!collection) notFound();
  const products = bucket(summit, locale, "product");
  const members = ((collection.products ?? []) as { slug: string }[]).map((r) => bySlug(products, r.slug)).filter(Boolean) as any[];
  return (
    <main>
      <div className="crumb"><Link href={href(locale, "/collections")}>Activities</Link> / {collection.title}</div>
      <section style={{ padding: "24px 5% 0" }}>
        <div className="eyebrow" {...cslp(collection, "kind")}>{collection.kind}</div>
        <h1 className="h-hero" style={{ fontSize: "clamp(40px,5vw,72px)" }} {...cslp(collection, "title")}>{collection.title}</h1>
        <p style={{ maxWidth: 640, color: "var(--muted)" }} {...cslp(collection, "summary")}>{collection.summary}</p>
      </section>
      <section style={{ padding: "40px 5% 0" }}>
        {members.length ? <ProductCards products={members} locale={locale} strings={uiStrings(summit, locale)} /> : <p className="notice">{uiStrings(summit, locale).no_results ?? "—"}</p>}
      </section>
    </main>
  );
}
