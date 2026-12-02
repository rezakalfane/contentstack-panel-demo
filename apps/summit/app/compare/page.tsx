import { Suspense } from "react";
import type { Locale } from "@storefront/core";
import { loadLiveTimeline } from "@/lib/timeline-server";
import type { BrandId } from "@/lib/timeline-types";
import { consumeWidgetHandoff } from "@/lib/widgets/handoff";
import { ReleaseCompareSkeleton } from "@/components/ReleaseCompareSkeleton";
import { ComparePageClient } from "./ComparePageClient";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function parseBrand(v?: string): BrandId | undefined {
  return v === "summit" || v === "maison" || v === "volt" ? v : undefined;
}
function parseLocale(v?: string): Locale | undefined {
  return v === "en" || v === "fr" || v === "de" ? v : undefined;
}
function parseMs(v?: string): number | null | undefined {
  if (!v) return undefined;
  const num = Number(v);
  if (Number.isFinite(num) && num > 1_000_000_000_000) return num;
  const parsed = Date.parse(v);
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function CompareData({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const handoff = consumeWidgetHandoff("compare");
  const initialTimeline = await loadLiveTimeline({ scope: "all" });

  const initialBrand = parseBrand(one(sp.brand) ?? handoff?.brand);
  const initialLocale = parseLocale(one(sp.locale) ?? handoff?.locale);
  const initialBeforeMs = parseMs(one(sp.before) ?? handoff?.before);
  const initialAfterMs = parseMs(one(sp.after) ?? handoff?.after);

  return (
    <ComparePageClient
      initialTimeline={initialTimeline}
      initialBrand={initialBrand}
      initialLocale={initialLocale}
      initialBeforeMs={initialBeforeMs}
      initialAfterMs={initialAfterMs}
    />
  );
}

export default function ComparePage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<ReleaseCompareSkeleton />}>
      <CompareData searchParams={searchParams} />
    </Suspense>
  );
}
