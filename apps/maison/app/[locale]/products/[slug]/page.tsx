import Link from "next/link";
import { notFound } from "next/navigation";
import { assetUrl, bucket, bySlug, href, isLocale, LOCALES, money, specRows, type Locale, cslp } from "@storefront/core";
import { getBrand } from "@/lib/data";

export const dynamicParams = false;
export async function generateStaticParams() {
  const maison = await getBrand();
  return LOCALES.flatMap((locale) => bucket(maison, locale, "product").map((p) => ({ locale, slug: p.slug as string })));
}

// Spec labels are UI copy, per locale. Values are the stored values; nothing is invented.
const LABELS: Record<Locale, Record<string, string>> = {
  en: { garment_type: "Garment type", materials: "Materials", composition: "Composition", fit: "Fit", care: "Care", made_in: "Made in", season: "Season", colorways: "Colourways", style_tags: "Style" },
  fr: { garment_type: "Type de pièce", materials: "Matières", composition: "Composition", fit: "Coupe", care: "Entretien", made_in: "Fabriqué en", season: "Saison", colorways: "Coloris", style_tags: "Style" },
  de: { garment_type: "Kleidungsstück", materials: "Materialien", composition: "Zusammensetzung", fit: "Schnitt", care: "Pflege", made_in: "Hergestellt in", season: "Saison", colorways: "Farben", style_tags: "Stil" },
};

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const maison = await getBrand();
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const product = bySlug(bucket(maison, locale, "product"), slug);
  if (!product) notFound();
  const img = assetUrl(product.image?.image);
  return (
    <main>
      <div className="crumb"><Link href={href(locale, "/products")}>{locale === "fr" ? "Équipement" : locale === "de" ? "Ausrüstung" : "Gear"}</Link> / {product.title}</div>
      <section className="detail">
        <div>{img && <img src={img} alt={product.image?.alt ?? product.title} />}</div>
        <div>
          <div className="eyebrow">MAISON</div>
          <h1 className="h2" style={{ marginTop: 6 }} {...cslp(product, "title")}>{product.title}</h1>
          <div className="price" style={{ fontSize: 26 }}>{money(product.price_amount, product.price_currency, locale)}</div>
          {product.summary && <p style={{ color: "var(--muted)" }} {...cslp(product, "summary")}>{product.summary}</p>}
          <table className="spec"><tbody>
            {specRows(product.brand_attributes, LABELS[locale]).map((r) => (
              <tr key={r.key}><td>{r.label}</td><td>{r.value}</td></tr>
            ))}
          </tbody></table>
        </div>
      </section>
    </main>
  );
}
