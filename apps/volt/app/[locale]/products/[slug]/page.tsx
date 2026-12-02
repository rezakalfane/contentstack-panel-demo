import Link from "next/link";
import { notFound } from "next/navigation";
import { assetUrl, bucket, bySlug, href, isLocale, LOCALES, money, specRows, type Locale, cslp } from "@storefront/core";
import { getBrand } from "@/lib/data";

export const dynamicParams = false;
export async function generateStaticParams() {
  const volt = await getBrand();
  return LOCALES.flatMap((locale) => bucket(volt, locale, "product").map((p) => ({ locale, slug: p.slug as string })));
}

// Spec labels are UI copy, per locale. Values are the stored values; nothing is invented.
const LABELS: Record<Locale, Record<string, string>> = {
  en: { component_category: "Category", manufacturer: "Manufacturer", cpu_socket: "CPU socket", chipset: "Chipset", memory_type: "Memory type", memory_capacity_gb: "Memory (GB)", memory_speed_mts: "Memory speed (MT/s)", form_factor: "Form factor", gpu_length_mm: "GPU length (mm)", gpu_memory_gb: "GPU memory (GB)", storage_interface: "Interface", storage_capacity_gb: "Capacity (GB)", tdp_w: "TDP (W)", power_connectors: "Power connectors", compatibility_notes: "Compatibility notes" },
  fr: { component_category: "Catégorie", manufacturer: "Fabricant", cpu_socket: "Socket CPU", chipset: "Chipset", memory_type: "Type de mémoire", memory_capacity_gb: "Mémoire (Go)", memory_speed_mts: "Vitesse mémoire (MT/s)", form_factor: "Format", gpu_length_mm: "Longueur GPU (mm)", gpu_memory_gb: "Mémoire GPU (Go)", storage_interface: "Interface", storage_capacity_gb: "Capacité (Go)", tdp_w: "TDP (W)", power_connectors: "Connecteurs d’alimentation", compatibility_notes: "Notes de compatibilité" },
  de: { component_category: "Kategorie", manufacturer: "Hersteller", cpu_socket: "CPU-Sockel", chipset: "Chipsatz", memory_type: "Speichertyp", memory_capacity_gb: "Speicher (GB)", memory_speed_mts: "Speichertakt (MT/s)", form_factor: "Formfaktor", gpu_length_mm: "GPU-Länge (mm)", gpu_memory_gb: "GPU-Speicher (GB)", storage_interface: "Schnittstelle", storage_capacity_gb: "Kapazität (GB)", tdp_w: "TDP (W)", power_connectors: "Stromanschlüsse", compatibility_notes: "Kompatibilitätshinweise" },
};

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const volt = await getBrand();
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const product = bySlug(bucket(volt, locale, "product"), slug);
  if (!product) notFound();
  const img = assetUrl(product.image?.image);
  return (
    <main>
      <div className="crumb"><Link href={href(locale, "/products")}>{locale === "fr" ? "Équipement" : locale === "de" ? "Ausrüstung" : "Gear"}</Link> / {product.title}</div>
      <section className="detail">
        <div>{img && <img src={img} alt={product.image?.alt ?? product.title} />}</div>
        <div>
          <div className="eyebrow">VOLT</div>
          <h1 className="h2" style={{ marginTop: 6 }} {...cslp(product, "title")}>{product.title}</h1>
          <div className="price" style={{ fontSize: 26 }}>{money(product.price_amount, product.price_currency, locale)}</div>
          {product.summary && <p style={{ color: "var(--muted)" }} {...cslp(product, "summary")}>{product.summary}</p>}
          <table className="table"><tbody>
            {specRows(product.brand_attributes, LABELS[locale]).map((r) => (
              <tr key={r.key}><td>{r.label}</td><td>{r.value}</td></tr>
            ))}
          </tbody></table>
        </div>
      </section>
    </main>
  );
}
