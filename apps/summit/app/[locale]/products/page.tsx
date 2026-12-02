import { notFound } from "next/navigation";
import { bucket, isLocale, LOCALES, uiStrings, type Locale } from "@storefront/core";
import { ProductCards } from "@/components/Blocks";
import { getBrand } from "@/lib/data";

export const dynamicParams = false;
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function Products({ params }: { params: Promise<{ locale: string }> }) {
  const summit = await getBrand();
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  return (
    <main className="grid-page">
      <div className="eyebrow">{uiStrings(summit, locale).view_all ?? ""}</div>
      <h1 className="h2">{locale === "fr" ? "Équipement" : locale === "de" ? "Ausrüstung" : "Gear"}</h1>
      <div style={{ marginTop: 24 }}>
        <ProductCards products={bucket(summit, locale, "product")} locale={locale} strings={uiStrings(summit, locale)} />
      </div>
    </main>
  );
}
