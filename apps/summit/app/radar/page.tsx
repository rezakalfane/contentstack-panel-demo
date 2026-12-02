import { Suspense } from "react";
import { getBrand } from "@/lib/data";
import { loadLiveTimeline } from "@/lib/timeline-server";
import { ReleaseCompareSkeleton } from "@/components/ReleaseCompareSkeleton";
import { RadarPageClient } from "./RadarPageClient";

export const dynamic = "force-dynamic";

async function RadarData() {
  const [baseData, initialTimeline] = await Promise.all([
    getBrand(),
    loadLiveTimeline({ scope: "all" }),
  ]);
  return <RadarPageClient baseData={baseData} initialTimeline={initialTimeline} />;
}

export default function RadarPage() {
  return (
    <Suspense fallback={<ReleaseCompareSkeleton />}>
      <RadarData />
    </Suspense>
  );
}
