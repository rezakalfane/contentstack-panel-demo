import { notFound } from "next/navigation";
import { bucket, isLocale, LOCALES, type Locale } from "@storefront/core";
import { getBrand } from "@/lib/data";
import { StoryView } from "@/components/StoryView";

// Allow slugs that only exist in Live Preview / Timeline releases (not yet published at build time).
export const dynamicParams = true;
export async function generateStaticParams() {
  const summit = await getBrand();
  return LOCALES.flatMap((locale) => bucket(summit, locale, "story").map((s) => ({ locale, slug: s.slug as string })));
}

export default async function StoryPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const summit = await getBrand();
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  return <StoryView baseData={summit} locale={locale} slug={slug} />;
}
