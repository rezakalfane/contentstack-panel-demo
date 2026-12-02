import { Suspense } from "react";
import type { Locale } from "@storefront/core";
import { getBrand } from "@/lib/data";
import { loadLiveTimeline } from "@/lib/timeline-server";
import type { BrandId } from "@/lib/timeline-types";
import { consumeWidgetHandoff } from "@/lib/widgets/handoff";
import { ReleaseCalendarSkeleton } from "@/components/ReleaseCalendarSkeleton";
import { CalendarPageClient } from "./CalendarPageClient";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function parseBrand(v?: string): BrandId | undefined {
  return v === "summit" || v === "maison" || v === "volt" ? v : undefined;
}
function parseLocale(v?: string): Locale | undefined {
  return v === "en" || v === "fr" || v === "de" ? v : undefined;
}

async function CalendarData({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const handoff = consumeWidgetHandoff("calendar");
  const [baseData, initialTimeline] = await Promise.all([
    getBrand(),
    loadLiveTimeline({ scope: "all" }),
  ]);

  const view = one(sp.view) ?? handoff?.view;
  const brand = parseBrand(one(sp.brand) ?? handoff?.brand);
  const locale = parseLocale(one(sp.locale) ?? handoff?.locale);
  const showGuardrails = (one(sp.guardrails) ?? handoff?.guardrails) === "1";

  return (
    <CalendarPageClient
      baseData={baseData}
      initialTimeline={initialTimeline}
      initialBrandScope={brand ?? "all"}
      initialShowGuardrails={showGuardrails}
      initialRadar={view === "radar" ? { brand: brand ?? "summit", locale: locale ?? "en" } : null}
    />
  );
}

export default function CalendarPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<ReleaseCalendarSkeleton />}>
      <CalendarData searchParams={searchParams} />
    </Suspense>
  );
}
