"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LOCALES, type Locale, type StorefrontData } from "@storefront/core";
import {
  auditParityMatrix,
  type IssueCategory,
  type MarketCellAudit,
  type RadarIssue,
  type ThermalBand,
} from "@/lib/parity-radar";
import {
  clearSiteHeatmap,
  focusHotspotInDoc,
  renderSiteHeatmap,
  type HeatmapPaletteMode,
  type PositionedHotspot,
} from "@/lib/site-heatmap";
import type { BrandId, BrandMeta, TimelineRelease } from "@/lib/timeline-types";

type Props = {
  baseData: StorefrontData;
  baseDataByBrand?: Partial<Record<BrandId, StorefrontData>>;
  brands?: BrandMeta[];
  releases: TimelineRelease[];
  appHost?: string;
  environment?: string;
  initialBrand?: BrandId;
  initialLocale?: Locale;
  storefrontOrigin?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  onBack?: () => void;
  backLabel?: string;
  onCompare?: (brand: BrandId, locale: Locale, afterMs: number | null) => void;
};

const DEFAULT_BRANDS: readonly BrandMeta[] = [
  {
    id: "summit",
    label: "SUMMIT",
    stackName: "summit-experience",
    stackKey: process.env.NEXT_PUBLIC_CONTENTSTACK_API_KEY ?? "",
    accent: "#6C5CE7",
    storefrontUrl: "http://localhost:3002",
  },
];

const BAND_LABEL: Record<ThermalBand, string> = {
  cold: "Healthy",
  mild: "Advisory",
  warm: "Drift",
  hot: "Hotspot",
};

const CAT_LABEL: Record<IssueCategory, string> = {
  localization: "Localization",
  "brand-check": "Brand Check",
  media: "Media / DAM",
  workflow: "Workflow",
  layout: "Layout / DOM",
};

// Strict Contentstack Venus Design System + Thermal Cold -> Warm Spectrum
const CSS = `
.cs-rad{
  --cs-bg:#F7F9FC;
  --cs-surface:#FFFFFF;
  --cs-subtle:#F4F6FA;
  --cs-border:#DDE3EE;
  --cs-border-light:#EDF1F7;
  --cs-ink:#222222;
  --cs-muted:#647696;
  --cs-primary:#6C5CE7;
  --cs-primary-hover:#5A4AD1;
  --cs-primary-tint:#F5F3FF;
  --cs-primary-border:#C7BFF7;
  display:flex;flex-direction:column;height:100%;min-height:0;
  background:var(--cs-bg);color:var(--cs-ink);
  font:400 13px/1.45 var(--font-inter),"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
  -webkit-font-smoothing:antialiased;
}
.cs-rad *{box-sizing:border-box}

/* Top Venus header */
.cs-rad-bar{
  display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  min-height:48px;padding:8px 20px;background:var(--cs-surface);border-bottom:1px solid var(--cs-border);flex:none;
}
.cs-rad-bar-left{display:flex;align-items:center;gap:10px;min-width:0}
.cs-rad-back{
  border:0;background:transparent;color:var(--cs-ink);padding:4px 6px;border-radius:4px;
  font:600 14px inherit;cursor:pointer;display:inline-flex;align-items:center;gap:7px;
}
.cs-rad-back:hover{background:var(--cs-subtle);color:var(--cs-primary)}
.cs-rad-title{font:700 15px inherit;margin:0;color:var(--cs-ink);letter-spacing:-.01em}
.cs-rad-pill-zero{
  font:600 11px inherit;padding:2px 7px;border-radius:999px;
  background:#EBF9F2;color:#0D7A4D;border:1px solid #BFEAD6;white-space:nowrap;
}
.cs-rad-bar-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}

.cs-rad-seg{display:inline-flex;border:1px solid var(--cs-border);border-radius:4px;overflow:hidden;background:var(--cs-surface)}
.cs-rad-seg button{
  display:inline-flex;align-items:center;gap:5px;border:0;border-right:1px solid var(--cs-border);
  background:transparent;color:var(--cs-muted);height:28px;padding:0 10px;
  font:600 11.5px inherit;cursor:pointer;white-space:nowrap;
}
.cs-rad-seg button:last-child{border-right:0}
.cs-rad-seg button:hover{background:var(--cs-subtle);color:var(--cs-ink)}
.cs-rad-seg button[data-active="true"]{background:var(--cs-primary-tint);color:var(--cs-primary)}

.cs-rad-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  height:28px;padding:0 10px;border-radius:4px;border:1px solid var(--cs-border);
  background:var(--cs-surface);color:var(--cs-ink);font:600 11.5px inherit;cursor:pointer;white-space:nowrap;
}
.cs-rad-btn:hover{border-color:var(--cs-primary);color:var(--cs-primary);background:var(--cs-primary-tint)}
.cs-rad-btn[data-active="true"]{border-color:var(--cs-primary);background:var(--cs-primary-tint);color:var(--cs-primary)}
.cs-rad-btn-primary{background:var(--cs-primary);border-color:var(--cs-primary);color:#FFFFFF}
.cs-rad-btn-primary:hover{background:var(--cs-primary-hover);border-color:var(--cs-primary-hover);color:#FFFFFF}

/* Top Parity Matrix Strip */
.cs-rad-matrix-wrap{
  flex:none;background:var(--cs-surface);border-bottom:1px solid var(--cs-border);
  padding:10px 20px 12px;display:flex;flex-direction:column;gap:8px;
}
.cs-rad-matrix-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.cs-rad-kpis{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cs-rad-kpi{
  display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:4px;
  border:1px solid var(--cs-border);background:var(--cs-subtle);font:600 11.5px inherit;color:var(--cs-ink);
}
.cs-rad-kpi[data-tone="hot"]{background:#FEF2F2;border-color:#FECACA;color:#B91C1C}
.cs-rad-kpi[data-tone="warm"]{background:#FFF7ED;border-color:#FED7AA;color:#C2410C}
.cs-rad-kpi[data-tone="cold"]{background:#EFF6FF;border-color:#BFDBFE;color:#1D4ED8}

/* Cold -> Warm Spectrum Legend inspired by Color Wheel + Thermal Heatmap */
.cs-rad-legend{display:inline-flex;align-items:center;gap:8px;font:600 11px inherit;color:var(--cs-muted)}
.cs-rad-spectrum{
  width:150px;height:9px;border-radius:999px;border:1px solid rgba(15,23,42,.12);
  background:linear-gradient(90deg,#3B82F6 0%,#22D3EE 22%,#22C55E 44%,#FACC15 66%,#F97316 84%,#DC2626 100%);
}

.cs-rad-grid{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;
}
@media (max-width: 1020px){.cs-rad-grid{grid-template-columns:1fr}}

.cs-rad-brand-card{
  border:1px solid var(--cs-border);border-radius:6px;background:var(--cs-bg);
  padding:7px 9px;display:flex;flex-direction:column;gap:6px;
}
.cs-rad-brand-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.cs-rad-brand-name{display:inline-flex;align-items:center;gap:6px;font:700 11.5px inherit;letter-spacing:.04em;color:var(--cs-ink)}
.cs-rad-dot{width:8px;height:8px;border-radius:50%;flex:none}
.cs-rad-cells{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}

.cs-rad-cell{
  position:relative;border:1px solid var(--cs-border);border-radius:5px;background:var(--cs-surface);
  padding:6px 8px;cursor:pointer;text-align:left;font-family:inherit;
  display:flex;flex-direction:column;gap:4px;overflow:hidden;
  transition:border-color .12s,box-shadow .12s,transform .1s;
}
.cs-rad-cell::before{content:"";position:absolute;top:0;left:0;right:0;height:3px}
.cs-rad-cell[data-band="cold"]::before{background:linear-gradient(90deg,#2563EB,#10B981)}
.cs-rad-cell[data-band="mild"]::before{background:linear-gradient(90deg,#22C55E,#EAB308)}
.cs-rad-cell[data-band="warm"]::before{background:linear-gradient(90deg,#F59E0B,#EA580C)}
.cs-rad-cell[data-band="hot"]::before{background:linear-gradient(90deg,#EA580C,#DC2626)}
.cs-rad-cell:hover{border-color:#A59BF2;transform:translateY(-1px)}
.cs-rad-cell[data-selected="true"]{
  border-color:var(--cs-primary);box-shadow:0 0 0 2px rgba(108,92,231,.22);background:var(--cs-primary-tint);
}
.cs-rad-cell-row{display:flex;align-items:center;justify-content:space-between;gap:4px}
.cs-rad-loc{font:700 11.5px inherit;color:var(--cs-ink)}
.cs-rad-score{
  font:800 11px inherit;padding:1px 5px;border-radius:3px;font-variant-numeric:tabular-nums;
}
.cs-rad-cell[data-band="cold"] .cs-rad-score{background:#EBF9F2;color:#0D7A4D}
.cs-rad-cell[data-band="mild"] .cs-rad-score{background:#FEFCE8;color:#A16207}
.cs-rad-cell[data-band="warm"] .cs-rad-score{background:#FFF7ED;color:#C2410C}
.cs-rad-cell[data-band="hot"] .cs-rad-score{background:#FEF2F2;color:#B91C1C}
.cs-rad-counts{display:flex;align-items:center;gap:6px;font:600 10.5px inherit;color:var(--cs-muted);font-variant-numeric:tabular-nums}
.cs-rad-c-blk{color:#DC2626}
.cs-rad-c-wrn{color:#D97706}
.cs-rad-c-ok{color:#0D7A4D}

/* Main Split Workspace */
.cs-rad-body{display:flex;flex:1;min-height:0;overflow:hidden}

/* Left: Live Thermal Site Preview */
.cs-rad-stage{flex:1;min-width:0;display:flex;flex-direction:column;background:#E5E9F2;border-right:1px solid var(--cs-border)}
.cs-rad-subbar{
  display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
  padding:8px 16px;background:var(--cs-surface);border-bottom:1px solid var(--cs-border);flex:none;
}
.cs-rad-sub-group{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cs-rad-select{
  height:28px;padding:0 24px 0 8px;border-radius:4px;border:1px solid var(--cs-border);
  background:var(--cs-surface);color:var(--cs-ink);font:600 11.5px inherit;cursor:pointer;max-width:230px;
}
.cs-rad-slider-lbl{display:inline-flex;align-items:center;gap:6px;font:600 11px inherit;color:var(--cs-muted)}
.cs-rad-slider-lbl input{width:76px;accent-color:var(--cs-primary);cursor:pointer}

.cs-rad-frame-outer{
  flex:1;min-height:0;position:relative;display:flex;justify-content:center;overflow:hidden;
  padding:0;background:#E5E9F2;
}
.cs-rad-frame-outer[data-viewport="mobile"]{padding:14px}
.cs-rad-frame-shell{
  position:relative;width:100%;height:100%;background:#FFFFFF;overflow:hidden;
}
.cs-rad-frame-outer[data-viewport="mobile"] .cs-rad-frame-shell{
  width:390px;max-width:100%;border-radius:10px;border:1px solid var(--cs-border);
  box-shadow:0 10px 30px rgba(16,24,40,.14);
}
.cs-rad-frame-shell iframe{width:100%;height:100%;border:0;display:block;background:#FFFFFF}

@keyframes cs-rad-spin{to{transform:rotate(360deg)}}
.cs-rad-loading{
  position:absolute;inset:0;z-index:20;display:grid;place-items:center;
  background:rgba(247,249,252,.84);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);
}
.cs-rad-loading-card{
  display:inline-flex;align-items:center;gap:10px;padding:10px 16px;border-radius:6px;
  background:#FFFFFF;border:1px solid var(--cs-border);box-shadow:0 8px 24px rgba(16,24,40,.1);
  font:600 12.5px inherit;color:var(--cs-ink);
}
.cs-rad-spinner{
  width:15px;height:15px;border-radius:50%;border:2.5px solid #E5E0FF;border-top-color:var(--cs-primary);
  animation:cs-rad-spin .7s linear infinite;
}

/* Right: Spotted Issues Inspector */
.cs-rad-side{
  width:372px;flex:none;display:flex;flex-direction:column;min-height:0;background:var(--cs-surface);
}
@media (max-width: 960px){.cs-rad-side{width:310px}}
.cs-rad-side-head{
  padding:12px 14px 10px;border-bottom:1px solid var(--cs-border);display:flex;flex-direction:column;gap:8px;flex:none;
}
.cs-rad-side-title-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.cs-rad-side-h2{margin:0;font:700 13.5px inherit;color:var(--cs-ink);display:inline-flex;align-items:center;gap:6px}
.cs-rad-side-stats{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font:600 11px inherit;color:var(--cs-muted)}
.cs-rad-stat-chip{
  padding:2px 6px;border-radius:4px;background:var(--cs-subtle);border:1px solid var(--cs-border-light);
}
.cs-rad-filters{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.cs-rad-fbtn{
  border:1px solid var(--cs-border);background:var(--cs-surface);color:var(--cs-muted);
  height:23px;padding:0 7px;border-radius:4px;font:600 10.5px inherit;cursor:pointer;
}
.cs-rad-fbtn:hover{color:var(--cs-ink);background:var(--cs-subtle)}
.cs-rad-fbtn[data-active="true"]{border-color:var(--cs-primary);background:var(--cs-primary-tint);color:var(--cs-primary)}

.cs-rad-list{
  flex:1;min-height:0;overflow-y:auto;padding:10px 12px 18px;display:flex;flex-direction:column;gap:8px;
}
.cs-rad-empty{
  padding:24px 14px;text-align:center;border:1px dashed var(--cs-border);border-radius:6px;
  background:var(--cs-subtle);color:var(--cs-muted);font-size:12px;
}
.cs-rad-issue{
  border:1px solid var(--cs-border);border-left:3.5px solid #94A3B8;border-radius:5px;
  background:var(--cs-surface);padding:9px 10px;cursor:pointer;text-align:left;font-family:inherit;
  display:flex;flex-direction:column;gap:5px;transition:border-color .12s,box-shadow .12s,background .12s;
}
.cs-rad-issue[data-sev="blocker"]{border-left-color:#DC2626;background:#FFFDFD}
.cs-rad-issue[data-sev="warning"]{border-left-color:#EA580C}
.cs-rad-issue[data-sev="advisory"]{border-left-color:#CA8A04}
.cs-rad-issue:hover{border-color:#B7B0F2;background:#FAF9FF}
.cs-rad-issue[data-selected="true"]{
  border-color:var(--cs-primary);box-shadow:0 0 0 2px rgba(108,92,231,.2);background:var(--cs-primary-tint);
}
.cs-rad-issue-top{display:flex;align-items:flex-start;gap:7px}
.cs-rad-pin-mini{
  flex:none;min-width:20px;height:20px;padding:0 5px;border-radius:999px;
  display:inline-flex;align-items:center;justify-content:center;
  font:800 10px inherit;color:#FFFFFF;margin-top:1px;
}
.cs-rad-pin-mini[data-sev="blocker"]{background:#DC2626}
.cs-rad-pin-mini[data-sev="warning"]{background:#EA580C}
.cs-rad-pin-mini[data-sev="advisory"]{background:#CA8A04}
.cs-rad-issue-title{font:700 12px/1.35 inherit;color:var(--cs-ink);flex:1}
.cs-rad-issue-cat{
  flex:none;font:600 9.5px inherit;padding:1px 5px;border-radius:3px;
  background:var(--cs-subtle);color:var(--cs-muted);border:1px solid var(--cs-border-light);
  text-transform:uppercase;letter-spacing:.03em;
}
.cs-rad-issue-detail{font:400 11.5px/1.45 inherit;color:#475569;padding-left:27px}
.cs-rad-issue-foot{
  display:flex;align-items:center;justify-content:space-between;gap:8px;padding-left:27px;margin-top:2px;
}
.cs-rad-issue-loc-tag{font:600 10.5px inherit;color:var(--cs-muted)}
.cs-rad-fix-link{
  font:600 11px inherit;color:var(--cs-primary);text-decoration:none;
}
.cs-rad-fix-link:hover{text-decoration:underline}
`;

function fmtDateShort(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(ms));
}

export function ParityRadar({
  baseData,
  baseDataByBrand,
  brands,
  releases,
  appHost = "eu-app.contentstack.com",
  environment = "preview",
  initialBrand = "summit",
  initialLocale = "fr",
  storefrontOrigin,
  refreshing = false,
  onRefresh,
  onBack,
  backLabel = "Release Calendar",
  onCompare,
}: Props) {
  const brandList = useMemo<readonly BrandMeta[]>(
    () => (brands && brands.length > 0 ? brands : DEFAULT_BRANDS),
    [brands],
  );

  const [includeScheduled, setIncludeScheduled] = useState(true);
  const [matrixExpanded, setMatrixExpanded] = useState(true);
  const [activeBrand, setActiveBrand] = useState<BrandId>(initialBrand);
  const [activeLocale, setActiveLocale] = useState<Locale>(initialLocale);
  const [selectedAtMs, setSelectedAtMs] = useState<number | null | "auto">("auto");
  const [heatmapOn, setHeatmapOn] = useState(true);
  const [paletteMode, setPaletteMode] = useState<HeatmapPaletteMode>("issues");
  const [showPins, setShowPins] = useState(true);
  const [opacity, setOpacity] = useState(0.76);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [filter, setFilter] = useState<"all" | "blocker" | "warning" | IssueCategory>("all");
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [renderTick, setRenderTick] = useState(0);
  const [hotspots, setHotspots] = useState<PositionedHotspot[]>([]);
  const [domIssues, setDomIssues] = useState<RadarIssue[]>([]);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const origin =
    storefrontOrigin ??
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3002");

  const brandReleases = useMemo(
    () =>
      releases
        .filter((r) => (r.brand ?? "summit") === activeBrand)
        .sort((a, b) => a.scheduledMs - b.scheduledMs),
    [releases, activeBrand],
  );

  // Effective release timestamp for the currently inspected brand
  const effectiveAtMs = useMemo<number | null>(() => {
    if (selectedAtMs !== "auto") return selectedAtMs;
    if (!includeScheduled || brandReleases.length === 0) return null;
    // Default to latest scheduled release so all queued changes (including Wild Vanoise) are visible on the site
    return brandReleases[brandReleases.length - 1].scheduledMs;
  }, [selectedAtMs, includeScheduled, brandReleases]);

  // Compute the full 3x3 Cross-Brand x Locale Parity Matrix (0 AI credits, <2ms)
  const matrix = useMemo(() => {
    const atMsByBrand: Partial<Record<BrandId, number | null>> = {};
    if (selectedAtMs !== "auto") {
      atMsByBrand[activeBrand] = selectedAtMs;
    }
    return auditParityMatrix({
      baseData,
      baseDataByBrand,
      brands: brandList,
      releases,
      includeScheduled,
      atMsByBrand,
      appHost,
    });
  }, [baseData, baseDataByBrand, brandList, releases, includeScheduled, selectedAtMs, activeBrand, appHost]);

  const activeCell: MarketCellAudit | undefined =
    matrix.byKey[`${activeBrand}:${activeLocale}`] ?? matrix.cells[0];

  const mergedIssues = useMemo(() => {
    const base = activeCell?.issues ?? [];
    const seen = new Set(base.map((i) => i.id));
    return [...base, ...domIssues.filter((d) => !seen.has(d.id))];
  }, [activeCell, domIssues]);

  const filteredIssues = useMemo(() => {
    if (filter === "all") return mergedIssues;
    if (filter === "blocker" || filter === "warning") {
      return mergedIssues.filter((i) => i.severity === filter);
    }
    return mergedIssues.filter((i) => i.category === filter);
  }, [mergedIssues, filter]);

  const hotspotByIssueId = useMemo(() => {
    const m = new Map<string, PositionedHotspot>();
    for (const h of hotspots) m.set(h.issue.id, h);
    return m;
  }, [hotspots]);

  const buildFrameUrl = useCallback(
    (brand: BrandId, locale: Locale, atMs: number | null) => {
      const qs = new URLSearchParams({ embed: "compare", side: "radar", diff: "0", audience: "default" });
      if (atMs !== null) qs.set("at", new Date(atMs).toISOString());
      const basePath = brand === "summit" ? `/${locale}` : `/preview-brand/${brand}/${locale}`;
      return `${origin}${basePath}?${qs.toString()}`;
    },
    [origin],
  );

  const [iframeUrl, setIframeUrl] = useState(() => buildFrameUrl(activeBrand, activeLocale, effectiveAtMs));

  // Only reload the iframe when brand, locale, or origin changes (release timestamp swaps stay 0ms via postMessage)
  const prevNavRef = useRef({ brand: activeBrand, locale: activeLocale, origin });
  useEffect(() => {
    if (
      prevNavRef.current.brand !== activeBrand ||
      prevNavRef.current.locale !== activeLocale ||
      prevNavRef.current.origin !== origin
    ) {
      prevNavRef.current = { brand: activeBrand, locale: activeLocale, origin };
      setFrameReady(false);
      setDomIssues([]);
      setHotspots([]);
      setSelectedIssueId(null);
      setIframeUrl(buildFrameUrl(activeBrand, activeLocale, effectiveAtMs));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBrand, activeLocale, origin, buildFrameUrl]);

  // Safety timeout so loading overlay always clears
  useEffect(() => {
    if (frameReady) return;
    const t = window.setTimeout(() => setFrameReady(true), 4500);
    return () => window.clearTimeout(t);
  }, [frameReady, activeBrand, activeLocale]);

  // Push timestamp to iframe cleanly via postMessage
  const pushAtToFrame = useCallback(() => {
    try {
      clearSiteHeatmap(iframeRef.current?.contentDocument);
      iframeRef.current?.contentWindow?.postMessage(
        { type: "summit:set-at", atMs: effectiveAtMs, showDiff: false, releases: brandReleases },
        origin,
      );
    } catch {
      /* ignore */
    }
  }, [effectiveAtMs, brandReleases, origin]);

  useEffect(() => {
    pushAtToFrame();
  }, [pushAtToFrame]);

  // Listen for iframe handshake messages
  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "summit:compare-hello") {
        pushAtToFrame();
      } else if (msg.type === "summit:compare-ready" && msg.side === "radar") {
        setFrameReady(true);
        setRenderTick((t) => t + 1);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [origin, pushAtToFrame]);

  // Paint thermal heatmap onto the live storefront iframe
  useEffect(() => {
    if (!frameReady) return;
    let raf1 = 0;
    let raf2 = 0;
    const paint = () => {
      try {
        const doc = iframeRef.current?.contentDocument;
        if (!doc) return;
        const res = renderSiteHeatmap(doc, {
          brand: activeBrand,
          locale: activeLocale,
          issues: activeCell?.issues ?? [],
          enabled: heatmapOn,
          paletteMode,
          opacity,
          showPins,
          selectedIssueId,
          onSelectIssue: (id) => setSelectedIssueId(id),
        });
        setHotspots(res.hotspots);
        setDomIssues(res.domIssues);
      } catch {
        /* ignore cross-origin or unloading frame */
      }
    };

    const schedulePaint = () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(paint);
      });
    };

    schedulePaint();
    const t1 = window.setTimeout(paint, 260);
    const t2 = window.setTimeout(paint, 900);
    window.addEventListener("resize", schedulePaint);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", schedulePaint);
    };
  }, [
    frameReady,
    activeBrand,
    activeLocale,
    activeCell,
    heatmapOn,
    paletteMode,
    opacity,
    showPins,
    selectedIssueId,
    viewport,
    renderTick,
  ]);

  const handleSelectIssue = useCallback(
    (issueId: string) => {
      setSelectedIssueId(issueId);
      const hs = hotspotByIssueId.get(issueId);
      focusHotspotInDoc(iframeRef.current?.contentDocument, hs);
    },
    [hotspotByIssueId],
  );

  const selectMarket = (brand: BrandId, loc: Locale) => {
    if (brand !== activeBrand) {
      setSelectedAtMs("auto");
    }
    setActiveBrand(brand);
    setActiveLocale(loc);
    setSelectedIssueId(null);
  };

  return (
    <div className="cs-rad">
      <style>{CSS}</style>

      {/* Top Venus Bar */}
      <header className="cs-rad-bar">
        <div className="cs-rad-bar-left">
          {onBack ? (
            <button type="button" className="cs-rad-back" onClick={onBack}>
              <span>←</span>
              <span>{backLabel}</span>
            </button>
          ) : (
            <h1 className="cs-rad-title">Parity &amp; Drift Radar</h1>
          )}
          <span style={{ color: "#CBD5E1" }}>|</span>
          <span style={{ fontWeight: 700, fontSize: 13.5, color: "#222222" }}>
            Cross-Brand Thermal Heatmap
          </span>
          <span className="cs-rad-pill-zero">0 AI Credits · {environment}</span>
        </div>

        <div className="cs-rad-bar-right">
          <div className="cs-rad-seg" role="group" aria-label="Audit horizon">
            <button
              type="button"
              data-active={!includeScheduled ? "true" : "false"}
              onClick={() => {
                setIncludeScheduled(false);
                setSelectedAtMs("auto");
              }}
            >
              Live Now
            </button>
            <button
              type="button"
              data-active={includeScheduled ? "true" : "false"}
              onClick={() => {
                setIncludeScheduled(true);
                setSelectedAtMs("auto");
              }}
            >
              With Scheduled Releases
            </button>
          </div>
          <button
            type="button"
            className="cs-rad-btn"
            data-active={matrixExpanded ? "true" : "false"}
            onClick={() => setMatrixExpanded((v) => !v)}
          >
            {matrixExpanded ? "Hide Matrix" : "Show 3×3 Matrix"}
          </button>
          {onCompare && (
            <button
              type="button"
              className="cs-rad-btn cs-rad-btn-primary"
              onClick={() => onCompare(activeBrand, activeLocale, effectiveAtMs)}
            >
              Compare Website →
            </button>
          )}
          {onRefresh && (
            <button type="button" className="cs-rad-btn" onClick={onRefresh} disabled={refreshing}>
              {refreshing ? "Refreshing…" : "↻ Refresh"}
            </button>
          )}
        </div>
      </header>

      {/* Collapsible 3x3 Cross-Brand x Locale Thermal Matrix */}
      {matrixExpanded && (
        <section className="cs-rad-matrix-wrap" aria-label="Cross-Brand Locale Parity Matrix">
          <div className="cs-rad-matrix-head">
            <div className="cs-rad-kpis">
              <span className="cs-rad-kpi" data-tone={matrix.totalBlockers > 0 ? "hot" : "cold"}>
                ⛔ {matrix.totalBlockers} Blocker{matrix.totalBlockers === 1 ? "" : "s"}
              </span>
              <span className="cs-rad-kpi" data-tone={matrix.totalWarnings > 0 ? "warm" : "cold"}>
                ⚠ {matrix.totalWarnings} Warning{matrix.totalWarnings === 1 ? "" : "s"}
              </span>
              <span className="cs-rad-kpi">
                {matrix.totalAdvisories} Advisor{matrix.totalAdvisories === 1 ? "y" : "ies"}
              </span>
              <span className="cs-rad-kpi" data-tone="cold">
                {matrix.cells.length} Markets Audited (EN · FR · DE)
              </span>
            </div>

            <div className="cs-rad-legend" title="Cold (healthy) to Warm (warnings & blockers)">
              <span>COLD · Healthy</span>
              <span className="cs-rad-spectrum" />
              <span>HOT · Issues</span>
            </div>
          </div>

          <div className="cs-rad-grid">
            {brandList.map((b) => (
              <div key={b.id} className="cs-rad-brand-card">
                <div className="cs-rad-brand-top">
                  <span className="cs-rad-brand-name">
                    <span className="cs-rad-dot" style={{ background: b.accent }} />
                    {b.label}
                  </span>
                  <span style={{ fontSize: 10.5, color: "#647696", fontWeight: 600 }}>{b.stackName}</span>
                </div>
                <div className="cs-rad-cells">
                  {LOCALES.map((loc) => {
                    const cell = matrix.byKey[`${b.id}:${loc}`];
                    if (!cell) return null;
                    const isSel = activeBrand === b.id && activeLocale === loc;
                    return (
                      <button
                        key={loc}
                        type="button"
                        className="cs-rad-cell"
                        data-band={cell.band}
                        data-selected={isSel ? "true" : "false"}
                        onClick={() => selectMarket(b.id, loc)}
                        title={`${b.label} (${loc.toUpperCase()}) · Score ${cell.score}/100 (${BAND_LABEL[cell.band]})`}
                      >
                        <div className="cs-rad-cell-row">
                          <span className="cs-rad-loc">{loc.toUpperCase()}</span>
                          <span className="cs-rad-score">{cell.score}</span>
                        </div>
                        <div className="cs-rad-counts">
                          {cell.blockers > 0 && <span className="cs-rad-c-blk">⛔ {cell.blockers}</span>}
                          {cell.warnings > 0 && <span className="cs-rad-c-wrn">⚠ {cell.warnings}</span>}
                          {cell.blockers === 0 && cell.warnings === 0 && (
                            <span className="cs-rad-c-ok">
                              {cell.advisories > 0 ? `${cell.advisories} info` : "✓ Clean"}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Workspace: Live Thermal Site Heatmap (Left) + Spotted Issues Inspector (Right) */}
      <div className="cs-rad-body">
        <div className="cs-rad-stage">
          {/* Site Heatmap Controls */}
          <div className="cs-rad-subbar">
            <div className="cs-rad-sub-group">
              <button
                type="button"
                className="cs-rad-btn"
                data-active={heatmapOn ? "true" : "false"}
                onClick={() => setHeatmapOn((v) => !v)}
              >
                {heatmapOn ? "● Heatmap ON" : "○ Heatmap OFF"}
              </button>

              <div className="cs-rad-seg" role="group" aria-label="Thermal palette mode">
                <button
                  type="button"
                  data-active={paletteMode === "issues" ? "true" : "false"}
                  onClick={() => setPaletteMode("issues")}
                  title="Classic eye-tracking thermal map over spotted issues only (green → yellow → orange → red)"
                >
                  Hotspots
                </button>
                <button
                  type="button"
                  data-active={paletteMode === "spectrum" ? "true" : "false"}
                  onClick={() => setPaletteMode("spectrum")}
                  title="Full Cold → Warm color spectrum (cool blue/cyan healthy sections + hot issue blobs)"
                >
                  Cold → Warm
                </button>
              </div>

              <button
                type="button"
                className="cs-rad-btn"
                data-active={showPins ? "true" : "false"}
                onClick={() => setShowPins((v) => !v)}
              >
                {showPins ? "Pins ON" : "Pins OFF"}
              </button>

              <label className="cs-rad-slider-lbl">
                <span>Intensity</span>
                <input
                  type="range"
                  min={25}
                  max={95}
                  value={Math.round(opacity * 100)}
                  onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                />
                <span>{Math.round(opacity * 100)}%</span>
              </label>
            </div>

            <div className="cs-rad-sub-group">
              <select
                className="cs-rad-select"
                aria-label="Release point"
                value={effectiveAtMs === null ? "now" : String(effectiveAtMs)}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedAtMs(val === "now" ? null : Number(val));
                }}
              >
                <option value="now">Today (Published live)</option>
                {brandReleases.map((r) => (
                  <option key={r.uid} value={String(r.scheduledMs)}>
                    {fmtDateShort(r.scheduledMs)} · {r.name}
                  </option>
                ))}
              </select>

              <div className="cs-rad-seg" role="group" aria-label="Viewport">
                <button
                  type="button"
                  data-active={viewport === "desktop" ? "true" : "false"}
                  onClick={() => setViewport("desktop")}
                >
                  Desktop
                </button>
                <button
                  type="button"
                  data-active={viewport === "mobile" ? "true" : "false"}
                  onClick={() => setViewport("mobile")}
                >
                  Mobile
                </button>
              </div>
            </div>
          </div>

          {/* Live Storefront Iframe with Projected Thermal Canvas */}
          <div className="cs-rad-frame-outer" data-viewport={viewport}>
            <div className="cs-rad-frame-shell">
              <iframe
                ref={iframeRef}
                key={`${activeBrand}:${activeLocale}`}
                src={iframeUrl}
                title={`Thermal Heatmap · ${activeBrand.toUpperCase()} (${activeLocale.toUpperCase()})`}
              />
              {!frameReady && (
                <div className="cs-rad-loading">
                  <div className="cs-rad-loading-card">
                    <span className="cs-rad-spinner" />
                    <span>
                      Scanning {activeBrand.toUpperCase()} ({activeLocale.toUpperCase()}) live DOM…
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Panel: Spotted Issues Inspector */}
        <aside className="cs-rad-side" aria-label="Spotted Issues">
          <div className="cs-rad-side-head">
            <div className="cs-rad-side-title-row">
              <h2 className="cs-rad-side-h2">
                <span
                  className="cs-rad-dot"
                  style={{ background: activeCell?.brandAccent ?? "#6C5CE7" }}
                />
                <span>
                  {activeCell?.brandLabel ?? activeBrand.toUpperCase()} · {activeLocale.toUpperCase()}
                </span>
              </h2>
              {activeCell && (
                <span
                  className="cs-rad-kpi"
                  data-tone={
                    activeCell.band === "hot"
                      ? "hot"
                      : activeCell.band === "warm"
                        ? "warm"
                        : "cold"
                  }
                >
                  Score {activeCell.score}/100 · {BAND_LABEL[activeCell.band]}
                </span>
              )}
            </div>

            {activeCell && (
              <div className="cs-rad-side-stats">
                <span className="cs-rad-stat-chip">DAM: {activeCell.stats.damImages}</span>
                <span className="cs-rad-stat-chip">Fallback: {activeCell.stats.fallbackImages}</span>
                <span className="cs-rad-stat-chip">Hotspots: {hotspots.length}</span>
                {domIssues.length > 0 && (
                  <span className="cs-rad-stat-chip">Live DOM: {domIssues.length}</span>
                )}
              </div>
            )}

            <div className="cs-rad-filters" role="group" aria-label="Filter issues">
              {(
                [
                  ["all", `All (${mergedIssues.length})`],
                  ["blocker", `Blockers (${mergedIssues.filter((i) => i.severity === "blocker").length})`],
                  ["warning", `Warnings (${mergedIssues.filter((i) => i.severity === "warning").length})`],
                  ["localization", "Localization"],
                  ["media", "Media"],
                  ["workflow", "Workflow"],
                  ["layout", "DOM"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className="cs-rad-fbtn"
                  data-active={filter === k ? "true" : "false"}
                  onClick={() => setFilter(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="cs-rad-list">
            {filteredIssues.length === 0 ? (
              <div className="cs-rad-empty">
                ✓ No spotted issues in this filter for{" "}
                <strong>
                  {activeBrand.toUpperCase()} ({activeLocale.toUpperCase()})
                </strong>
                .
              </div>
            ) : (
              filteredIssues.map((issue) => {
                const hs = hotspotByIssueId.get(issue.id);
                const isSel = selectedIssueId === issue.id;
                return (
                  <div
                    key={issue.id}
                    role="button"
                    tabIndex={0}
                    className="cs-rad-issue"
                    data-sev={issue.severity}
                    data-selected={isSel ? "true" : "false"}
                    onClick={() => handleSelectIssue(issue.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectIssue(issue.id);
                      }
                    }}
                  >
                    <div className="cs-rad-issue-top">
                      <span className="cs-rad-pin-mini" data-sev={issue.severity}>
                        {hs ? hs.index : "•"}
                      </span>
                      <span className="cs-rad-issue-title">{issue.title}</span>
                      <span className="cs-rad-issue-cat">{CAT_LABEL[issue.category]}</span>
                    </div>
                    <div className="cs-rad-issue-detail">{issue.detail}</div>
                    <div className="cs-rad-issue-foot">
                      <span className="cs-rad-issue-loc-tag">
                        {hs ? `Mapped on page · Pin #${hs.index}` : issue.fromDom ? "Live DOM" : "CMS payload"}
                      </span>
                      {issue.fixHref && (
                        <a
                          href={issue.fixHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="cs-rad-fix-link"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Edit in Contentstack ↗
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
