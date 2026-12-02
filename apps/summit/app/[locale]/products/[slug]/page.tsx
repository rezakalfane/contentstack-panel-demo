import Link from "next/link";
import { notFound } from "next/navigation";
import { assetUrl, bucket, bySlug, href, isLocale, LOCALES, money, specRows, type Locale, cslp } from "@storefront/core";
import { getBrand } from "@/lib/data";

export const dynamicParams = false;
export async function generateStaticParams() {
  const summit = await getBrand();
  return LOCALES.flatMap((locale) => bucket(summit, locale, "product").map((p) => ({ locale, slug: p.slug as string })));
}

// Spec labels are UI copy, per locale. Values are the stored values; nothing is invented.
const LABELS: Record<Locale, Record<string, string>> = {
  en: { activities: "Activities", gear_type: "Gear type", conditions: "Outdoor conditions", season_rating: "Season rating", weight_grams: "Weight (g)", capacity_liters: "Capacity (L)", sleeps: "Sleeps", waterproof_rating_mm: "Waterproof rating (mm)", temperature_rating_c: "Temperature rating (°C)", materials: "Materials", care: "Care" },
  fr: { activities: "Activités", gear_type: "Type d’équipement", conditions: "Conditions extérieures", season_rating: "Saison", weight_grams: "Poids (g)", capacity_liters: "Volume (L)", sleeps: "Couchages", waterproof_rating_mm: "Imperméabilité (mm)", temperature_rating_c: "Température (°C)", materials: "Matières", care: "Entretien" },
  de: { activities: "Aktivitäten", gear_type: "Ausrüstungstyp", conditions: "Outdoor-Bedingungen", season_rating: "Saison", weight_grams: "Gewicht (g)", capacity_liters: "Volumen (L)", sleeps: "Schlafplätze", waterproof_rating_mm: "Wasserdichtigkeit (mm)", temperature_rating_c: "Temperatur (°C)", materials: "Materialien", care: "Pflege" },
};

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const summit = await getBrand();
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const product = bySlug(bucket(summit, locale, "product"), slug);
  if (!product) notFound();
  const img = assetUrl(product.image?.image);
  return (
    <main>
      <div className="crumb"><Link href={href(locale, "/products")}>{locale === "fr" ? "Équipement" : locale === "de" ? "Ausrüstung" : "Gear"}</Link> / {product.title}</div>
      <section className="pdp">
        <div>{img && <img src={img} alt={product.image?.alt ?? product.title} />}</div>
        <div>
          <div className="eyebrow">SUMMIT</div>
          <h1 className="h2" style={{ marginTop: 6 }} {...cslp(product, "title")}>{product.title}</h1>
          <div className="price" style={{ fontSize: 26 }}>{money(product.price_amount, product.price_currency, locale)}</div>
          {product.summary && <p style={{ color: "var(--muted)" }} {...cslp(product, "summary")}>{product.summary}</p>}
          <table className="specs"><tbody>
            {specRows(product.brand_attributes, LABELS[locale]).map((r) => (
              <tr key={r.key}><td>{r.label}</td><td>{r.value}</td></tr>
            ))}
          </tbody></table>
        </div>
      </section>
    </main>
  );
}
