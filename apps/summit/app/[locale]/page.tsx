import { notFound } from "next/navigation";
import { bucket, isLocale, LOCALES, type Locale } from "@storefront/core";
import { getBrand } from "@/lib/data";
import { getPzState } from "@storefront/core/src/preview";
import { HomeView } from "@/components/HomeView";

export const dynamicParams = false;
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const summit = await getBrand();
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  if (!bucket(summit, locale, "page")[0]) notFound();
  return <HomeView baseData={summit} locale={locale} pzState={await getPzState()} />;
}
