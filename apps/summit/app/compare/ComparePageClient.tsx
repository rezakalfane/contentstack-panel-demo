"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@storefront/core";
import { ReleaseCompare } from "@/components/ReleaseCompare";
import { WIDGET_HANDOFF_CHANNEL } from "@/components/widgets/cs-nav";
import type { BrandId, TimelineApiResponse } from "@/lib/timeline-types";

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

export function ComparePageClient({
  initialTimeline,
  initialBrand,
  initialLocale,
  initialBeforeMs,
  initialAfterMs,
}: {
  initialTimeline: TimelineApiResponse;
  initialBrand?: BrandId;
  initialLocale?: Locale;
  initialBeforeMs?: number | null;
  initialAfterMs?: number | null;
}) {
  const [selection, setSelection] = useState({
    key: 0,
    brand: initialBrand,
    locale: initialLocale,
    beforeMs: initialBeforeMs,
    afterMs: initialAfterMs,
  });
  const lastBroadcastAt = useRef(0);

  const applyParams = useCallback((params: Record<string, string>) => {
    const brand = parseBrand(params.brand);
    const locale = parseLocale(params.locale);
    const beforeMs = parseMs(params.before);
    const afterMs = parseMs(params.after);
    if (!brand && !locale && beforeMs === undefined && afterMs === undefined) return;
    setSelection((prev) => ({
      key: prev.key + 1,
      brand: brand ?? prev.brand,
      locale: locale ?? prev.locale,
      beforeMs: beforeMs !== undefined ? beforeMs : null,
      afterMs: afterMs !== undefined ? afterMs : prev.afterMs,
    }));
  }, []);

  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(WIDGET_HANDOFF_CHANNEL);
      bc.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as { app?: string; params?: Record<string, string> } | null;
        if (msg?.app === "compare" && msg.params) {
          lastBroadcastAt.current = Date.now();
          applyParams(msg.params);
        }
      };
    } catch {
      /* ignore */
    }
    const checkServerHandoff = () => {
      if (Date.now() - lastBroadcastAt.current < 1000) return;
      fetch("/api/widgets/handoff?app=compare", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { params?: Record<string, string> | null } | null) => {
          if (j?.params) applyParams(j.params);
        })
        .catch(() => undefined);
    };
    const onVis = () => {
      if (document.visibilityState === "visible") checkServerHandoff();
    };
    window.addEventListener("focus", checkServerHandoff);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      bc?.close();
      window.removeEventListener("focus", checkServerHandoff);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [applyParams]);

  if (!initialTimeline.enabled) {
    return (
      <div style={{ height: "100vh", display: "grid", placeItems: "center", padding: 32, font: "14px/1.5 Inter,system-ui,sans-serif" }}>
        <div style={{ maxWidth: 460, padding: 24, borderRadius: 6, border: "1px solid #DDE3EE", background: "#FFFFFF" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: 17 }}>Compare unavailable</h1>
          <p style={{ margin: 0, color: "#647696" }}>
            {initialTimeline.reason ?? "Start a local Contentstack CLI session (`csdx auth:login`) to compare scheduled releases."}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div style={{ height: "100vh", width: "100vw" }}>
      <ReleaseCompare
        key={selection.key}
        releases={initialTimeline.releases}
        brands={initialTimeline.brands}
        initialBrand={selection.brand}
        initialLocale={selection.locale}
        initialBeforeMs={selection.beforeMs}
        initialAfterMs={selection.afterMs}
      />
    </div>
  );
}
