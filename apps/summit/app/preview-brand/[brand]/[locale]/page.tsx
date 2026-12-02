import { notFound } from "next/navigation";
import { isLocale } from "@storefront/core";
import { BrandPreviewClient } from "@/components/BrandPreviewClient";
import { isSiblingBrand, loadSiblingBrandPreview } from "@/lib/sibling-brand-data";

export const dynamic = "force-dynamic";

export default async function BrandPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ brand: string; locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { brand, locale } = await params;
  if (!isSiblingBrand(brand) || !isLocale(locale)) notFound();

  const sp = await searchParams;
  const rawAud = Array.isArray(sp.audience) ? sp.audience[0] : sp.audience;
  const rawDiff = Array.isArray(sp.diff) ? sp.diff[0] : sp.diff;
  const { data, pzState } = await loadSiblingBrandPreview(brand, rawAud);

  return (
    <BrandPreviewClient
      brand={brand}
      baseData={data}
      locale={locale}
      pzState={pzState}
      initialShowDiff={rawDiff === "1"}
    />
  );
}
