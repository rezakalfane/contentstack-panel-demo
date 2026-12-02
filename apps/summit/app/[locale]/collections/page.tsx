import Link from "next/link";
import { notFound } from "next/navigation";
import { assetUrl, bucket, href, isLocale, LOCALES, type Locale, cslp } from "@storefront/core";
import { getBrand } from "@/lib/data";

export const dynamicParams = false;
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function Collections({ params }: { params: Promise<{ locale: string }> }) {
  const summit = await getBrand();
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const list = bucket(summit, locale, "collection");
  return (
    <main className="grid-page">
      <div className="eyebrow">Activities</div>
      <h1 className="h2">{locale === "fr" ? "Explorer par activité" : locale === "de" ? "Nach Aktivität entdecken" : "Explore by activity"}</h1>
      <div className="tiles" style={{ marginTop: 24 }}>
        {list.map((c) => (
          <Link key={c.slug} className="tile" href={href(locale, `/collections/${c.slug}`)}>
            {assetUrl(c.image?.image) && <img src={assetUrl(c.image?.image)!} alt={c.image?.alt ?? c.title} />}
            <span {...cslp(c, "title")}>{c.title}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
