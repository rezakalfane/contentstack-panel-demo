"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale, StorefrontData } from "@storefront/core";
import { ParityRadar } from "@/components/ParityRadar";
import { ReleaseCalendar } from "@/components/ReleaseCalendar";
import { ReleaseCompare } from "@/components/ReleaseCompare";
import { WIDGET_HANDOFF_CHANNEL } from "@/components/widgets/cs-nav";
import type { BrandId, TimelineApiResponse } from "@/lib/timeline-types";

function parseBrand(v?: string): BrandId | undefined {
  return v === "summit" || v === "maison" || v === "volt" ? v : undefined;
}
function parseLocale(v?: string): Locale | undefined {
  return v === "en" || v === "fr" || v === "de" ? v : undefined;
}

export function CalendarPageClient({
  baseData,
  initialTimeline,
  initialBrandScope = "all",
  initialShowGuardrails = false,
  initialRadar = null,
}: {
  baseData: StorefrontData;
  initialTimeline: TimelineApiResponse;
  initialBrandScope?: "all" | BrandId;
  initialShowGuardrails?: boolean;
  initialRadar?: { brand: BrandId; locale: Locale } | null;
}) {
  const [timeline, setTimeline] = useState<TimelineApiResponse>(initialTimeline);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [calState, setCalState] = useState({
    key: 0,
    brandScope: initialBrandScope,
    showGuardrails: initialShowGuardrails,
  });
  const [compareTarget, setCompareTarget] = useState<{
    afterMs: number | null;
    brand: BrandId;
    locale?: Locale;
    fromRadar?: boolean;
  } | null>(null);
  const [radarTarget, setRadarTarget] = useState<{ brand: BrandId; locale: Locale; key?: number } | null>(initialRadar);
  const lastBroadcastAt = useRef(0);

  const applyHandoff = useCallback((params: Record<string, string>) => {
    const brand = parseBrand(params.brand);
    const locale = parseLocale(params.locale);
    if (params.view === "radar") {
      setCompareTarget(null);
      setRadarTarget({ brand: brand ?? "summit", locale: locale ?? "en", key: Date.now() });
      return;
    }
    if (brand || params.guardrails === "1") {
      setCompareTarget(null);
      setRadarTarget(null);
      setCalState((prev) => ({
        key: prev.key + 1,
        brandScope: brand ?? prev.brandScope,
        showGuardrails: params.guardrails === "1" ? true : prev.showGuardrails,
      }));
    }
  }, []);

  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(WIDGET_HANDOFF_CHANNEL);
      bc.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as { app?: string; params?: Record<string, string> } | null;
        if (msg?.app === "calendar" && msg.params) {
          lastBroadcastAt.current = Date.now();
          applyHandoff(msg.params);
        }
      };
    } catch {
      /* ignore */
    }
    const checkServer = () => {
      if (Date.now() - lastBroadcastAt.current < 1000) return;
      fetch("/api/widgets/handoff?app=calendar", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { params?: Record<string, string> | null } | null) => {
          if (j?.params) applyHandoff(j.params);
        })
        .catch(() => undefined);
    };
    const onVis = () => {
      if (document.visibilityState === "visible") checkServer();
    };
    window.addEventListener("focus", checkServer);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      bc?.close();
      window.removeEventListener("focus", checkServer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [applyHandoff]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setSyncError(null);
    try {
      const res = await fetch("/api/timeline?scope=all&refresh=1", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as TimelineApiResponse;
        if (json.enabled) {
          setTimeline(json);
        } else if (timeline.enabled) {
          // Keep cached calendar visible if live sync fails (e.g. expired csdx CLI session)
          setSyncError(json.reason ?? "Sync failed — showing cached releases.");
        } else {
          setTimeline(json);
        }
      } else {
        setSyncError(`Sync failed (HTTP ${res.status}) — showing cached releases.`);
      }
    } catch {
      setSyncError("Network error while syncing — showing cached releases.");
    } finally {
      setRefreshing(false);
    }
  }, [timeline.enabled]);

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
        <div
          style={{
            maxWidth: 480,
            padding: 24,
            borderRadius: 12,
            border: "1px solid #dfe3ee",
            background: "#fff",
          }}
        >
          <h1 style={{ margin: "0 0 8px", fontSize: 18 }}>Release Calendar unavailable</h1>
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

  if (compareTarget !== null) {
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
          backLabel={compareTarget.fromRadar ? "Parity & Drift Radar" : "Release Calendar"}
        />
      </div>
    );
  }

  if (radarTarget !== null) {
    return (
      <div style={{ height: "100vh", width: "100vw" }}>
        <ParityRadar
          key={radarTarget.key ?? `${radarTarget.brand}:${radarTarget.locale}`}
          baseData={baseData}
          baseDataByBrand={timeline.baseDataByBrand}
          brands={timeline.brands}
          releases={timeline.releases}
          appHost={timeline.appHost}
          environment={timeline.environment}
          initialBrand={radarTarget.brand}
          initialLocale={radarTarget.locale}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          onBack={() => setRadarTarget(null)}
          backLabel="Release Calendar"
          onCompare={(brand, locale, afterMs) =>
            setCompareTarget({ brand, locale, afterMs, fromRadar: true })
          }
          storefrontOrigin={typeof window !== "undefined" ? window.location.origin : "http://localhost:3002"}
        />
      </div>
    );
  }

  return (
    <div style={{ height: "100vh", width: "100vw" }}>
      <ReleaseCalendar
        key={calState.key}
        baseData={baseData}
        baseDataByBrand={timeline.baseDataByBrand}
        brands={timeline.brands}
        defaultBrandScope={calState.brandScope}
        initialShowGuardrails={calState.showGuardrails}
        releases={timeline.releases}
        stackKey={timeline.stackKey}
        appHost={timeline.appHost}
        environment={timeline.environment}
        fetchedAt={timeline.fetchedAt}
        cached={timeline.cached}
        syncError={syncError}
        onDismissSyncError={() => setSyncError(null)}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        onOpenRadar={(brand, locale) => setRadarTarget({ brand, locale })}
        onCompareRelease={(ms, brand) => setCompareTarget({ afterMs: ms, brand: brand ?? "summit" })}
        storefrontOrigin={typeof window !== "undefined" ? window.location.origin : "http://localhost:3002"}
      />
    </div>
  );
}
