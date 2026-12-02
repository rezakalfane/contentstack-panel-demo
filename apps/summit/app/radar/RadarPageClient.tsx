"use client";

import { useCallback, useState } from "react";
import type { Locale, StorefrontData } from "@storefront/core";
import { ParityRadar } from "@/components/ParityRadar";
import { ReleaseCompare } from "@/components/ReleaseCompare";
import type { BrandId, TimelineApiResponse } from "@/lib/timeline-types";

export function RadarPageClient({
  baseData,
  initialTimeline,
}: {
  baseData: StorefrontData;
  initialTimeline: TimelineApiResponse;
}) {
  const [timeline, setTimeline] = useState<TimelineApiResponse>(initialTimeline);
  const [refreshing, setRefreshing] = useState(false);
  const [compareTarget, setCompareTarget] = useState<{
    brand: BrandId;
    locale: Locale;
    afterMs: number | null;
  } | null>(null);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/timeline?scope=all&refresh=1", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as TimelineApiResponse;
        setTimeline(json);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  if (!timeline.enabled) {
    return (
      <div
        style={{
          height: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 32,
          font: "14px/1.5 system-ui, -apple-system, sans-serif",
          color: "#1a2138",
          background: "#f7f8fc",
        }}
      >
        <div style={{ maxWidth: 480, padding: 24, borderRadius: 12, border: "1px solid #dfe3ee", background: "#fff" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: 18 }}>Parity &amp; Drift Radar unavailable</h1>
          <p style={{ margin: "0 0 14px", color: "#64708c" }}>
            {timeline.reason ?? "No active Contentstack CLI session or CMA token found on this server."}
          </p>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            style={{
              height: 34,
              padding: "0 14px",
              borderRadius: 8,
              border: 0,
              background: "#6c5ce7",
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {refreshing ? "Checking…" : "Retry"}
          </button>
        </div>
      </div>
    );
  }

  if (compareTarget) {
    return (
      <div style={{ height: "100vh", width: "100vw" }}>
        <ReleaseCompare
          releases={timeline.releases}
          brands={timeline.brands}
          initialBrand={compareTarget.brand}
          initialLocale={compareTarget.locale}
          initialBeforeMs={null}
          initialAfterMs={compareTarget.afterMs}
          storefrontOrigin={typeof window !== "undefined" ? window.location.origin : "http://localhost:3002"}
          onBack={() => setCompareTarget(null)}
          backLabel="Parity & Drift Radar"
        />
      </div>
    );
  }

  return (
    <div style={{ height: "100vh", width: "100vw" }}>
      <ParityRadar
        baseData={baseData}
        baseDataByBrand={timeline.baseDataByBrand}
        brands={timeline.brands}
        releases={timeline.releases}
        appHost={timeline.appHost}
        environment={timeline.environment}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        onCompare={(brand, locale, afterMs) => setCompareTarget({ brand, locale, afterMs })}
        storefrontOrigin={typeof window !== "undefined" ? window.location.origin : "http://localhost:3002"}
      />
    </div>
  );
}
