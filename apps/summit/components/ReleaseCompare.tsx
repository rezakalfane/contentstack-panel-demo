"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LOCALES, type Locale } from "@storefront/core";
import { BRAND_AUDIENCES } from "@storefront/core/src/personalization";
import { SignOffPdfModal } from "@/components/SignOffPdfModal";
import { applyCompareDiff, clearCompareDiff } from "@/lib/compare-diff";
import type { BrandId, BrandMeta, TimelineRelease } from "@/lib/timeline-types";

type DeviceKind = "desktop" | "tablet" | "mobile";
type CompareMode = "slider" | "side-by-side";

type Props = {
  releases: TimelineRelease[];
  brands?: BrandMeta[];
  initialBrand?: BrandId;
  initialLocale?: Locale;
  initialBeforeMs?: number | null;
  initialAfterMs?: number | null;
  storefrontOrigin?: string;
  onBack?: () => void;
  backLabel?: string;
  onClose?: () => void;
};

type CompareOption = {
  key: string;
  label: string;
  ms: number | null;
  isToday: boolean;
  weekdayDay?: string;
  monthShort?: string;
  timeStr?: string;
};

const DEVICES: Record<DeviceKind, { label: string; w: number; h: number; fluid: boolean; defaultMode: CompareMode }> = {
  desktop: { label: "Desktop", w: 1366, h: 768, fluid: true, defaultMode: "slider" },
  tablet: { label: "Tablet", w: 768, h: 1024, fluid: false, defaultMode: "side-by-side" },
  mobile: { label: "Mobile", w: 390, h: 844, fluid: false, defaultMode: "side-by-side" },
};

function fmtOptionMeta(ms: number) {
  const d = new Date(ms);
  const wd = new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(d);
  const day = d.getDate();
  const mon = new Intl.DateTimeFormat("en-GB", { month: "short" }).format(d).toUpperCase();
  const time = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(d);
  return { weekdayDay: `${wd} ${day}`, monthShort: mon, timeStr: time };
}

// Strict Contentstack Compare Website UI (Venus Design System)
const CSS = `
.cs-cmp{
  --cs-bg:#EEF1F7;
  --cs-surface:#FFFFFF;
  --cs-subtle:#F4F6FA;
  --cs-border:#DDE3EE;
  --cs-ink:#222222;
  --cs-muted:#647696;
  --cs-primary:#6C5CE7;
  --cs-primary-hover:#5A4AD1;
  --cs-primary-tint:#F5F3FF;
  display:flex;flex-direction:column;height:100%;min-height:0;
  background:var(--cs-bg);color:var(--cs-ink);
  font:400 13px/1.45 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
  -webkit-font-smoothing:antialiased;
}
.cs-cmp *{box-sizing:border-box}

/* Top header bar: "← Compare Website" */
.cs-cmp-bar{
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  height:48px;padding:0 20px;background:var(--cs-surface);border-bottom:1px solid var(--cs-border);flex:none;
}
.cs-cmp-bar-left{display:flex;align-items:center;gap:10px}
.cs-cmp-back{
  border:0;background:transparent;color:var(--cs-ink);padding:4px 6px;border-radius:4px;
  font:600 14px "Inter",system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:8px;
}
.cs-cmp-back:hover{background:var(--cs-subtle);color:var(--cs-primary)}
.cs-cmp-bar-right{display:flex;align-items:center;gap:8px}

.cs-seg{display:inline-flex;border:1px solid var(--cs-border);border-radius:4px;overflow:hidden;background:var(--cs-surface)}
.cs-seg button{display:inline-flex;align-items:center;gap:5px;border:0;border-right:1px solid var(--cs-border);background:transparent;color:var(--cs-muted);height:28px;padding:0 9px;font:600 11.5px "Inter",system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.cs-seg button:last-child{border-right:0}
.cs-seg button:hover{background:var(--cs-subtle);color:var(--cs-ink)}
.cs-seg button[data-active="true"]{background:var(--cs-primary-tint);color:var(--cs-primary)}
.cs-brand-dot{width:7px;height:7px;border-radius:50%;flex:none;display:inline-block}

.cs-icon-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:5px;
  height:28px;padding:0 9px;border-radius:4px;border:1px solid var(--cs-border);
  background:var(--cs-surface);color:var(--cs-muted);font:600 11.5px "Inter",system-ui,sans-serif;cursor:pointer;
}
.cs-icon-btn:hover{border-color:var(--cs-primary);color:var(--cs-primary)}
.cs-icon-btn[data-active="true"]{border-color:var(--cs-primary);background:var(--cs-primary-tint);color:var(--cs-primary)}
.cs-pdf-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  height:28px;padding:0 11px;border-radius:4px;border:1px solid var(--cs-primary);
  background:var(--cs-primary);color:#FFFFFF;font:600 11.5px "Inter",system-ui,sans-serif;cursor:pointer;white-space:nowrap;
  transition:background .12s,opacity .12s;
}
.cs-pdf-btn:hover{background:var(--cs-primary-hover);border-color:var(--cs-primary-hover)}
.cs-pdf-btn:disabled{opacity:.7;cursor:wait}
.cs-pdf-spin{width:11px;height:11px;border-radius:50%;border:2px solid rgba(255,255,255,.4);border-top-color:#FFFFFF;animation:cs-cmp-spin .7s linear infinite}

/* Centered floating Venus control panel + collapse eye tab */
.cs-ctrl-zone{
  display:flex;flex-direction:column;align-items:center;
  padding:12px 16px 14px;flex:none;position:relative;z-index:30;
  background:var(--cs-bg);
}
.cs-ctrl-zone[data-collapsed="true"]{padding:6px 16px}
.cs-eye-tab{
  width:34px;height:28px;border-radius:4px 4px 0 0;
  border:1px solid var(--cs-border);border-bottom:0;
  background:var(--cs-surface);color:var(--cs-muted);
  display:inline-flex;align-items:center;justify-content:center;
  cursor:pointer;box-shadow:0 -1px 4px rgba(16,24,40,.04);
}
.cs-ctrl-zone[data-collapsed="true"] .cs-eye-tab{border-bottom:1px solid var(--cs-border);border-radius:4px}
.cs-eye-tab:hover{color:var(--cs-primary);border-color:var(--cs-primary)}

.cs-ctrl-card{
  width:min(820px,100%);
  background:var(--cs-surface);
  border:1px solid var(--cs-border);
  border-radius:6px;
  box-shadow:0 4px 18px rgba(16,24,40,.08);
  padding:12px 16px;
  display:flex;flex-direction:column;gap:9px;
}
.cs-ctrl-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.cs-side-stack{display:flex;flex-direction:column;gap:6px;flex:1;min-width:205px;max-width:270px}
.cs-aud-select{
  width:100%;height:30px;padding:0 24px 0 9px;border-radius:4px;
  border:1px solid var(--cs-border);background:var(--cs-subtle);color:var(--cs-ink);
  font:500 12px "Inter",system-ui,sans-serif;cursor:pointer;
}
.cs-aud-select[data-active="true"]{border-color:var(--cs-primary);background:var(--cs-primary-tint);color:var(--cs-primary);font-weight:600}
.cs-center-stack{display:flex;flex-direction:column;align-items:center;gap:6px;flex:none}

/* Custom Contentstack Venus dropdown */
.cs-dd{position:relative;flex:1;min-width:190px;max-width:255px}
.cs-dd-btn{
  width:100%;height:34px;padding:0 10px;border-radius:4px;
  border:1px solid var(--cs-border);background:var(--cs-surface);color:var(--cs-ink);
  display:flex;align-items:center;gap:8px;cursor:pointer;
  font:500 13px "Inter",system-ui,sans-serif;text-align:left;
  transition:border-color .12s,box-shadow .12s;
}
.cs-dd-btn:hover{border-color:#B7B0F2}
.cs-dd-btn[aria-expanded="true"]{border-color:var(--cs-primary);box-shadow:0 0 0 2px rgba(108,92,231,.15)}
.cs-dd-label{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cs-dd-caret{color:var(--cs-muted);font-size:11px;flex:none}
.cs-dd-btn[aria-expanded="true"] .cs-dd-caret{color:var(--cs-primary)}

.cs-dd-menu{
  position:absolute;top:calc(100% + 4px);left:0;min-width:270px;width:100%;
  background:var(--cs-surface);border:1px solid var(--cs-border);border-radius:6px;
  box-shadow:0 12px 32px rgba(16,24,40,.16);padding:6px 0;z-index:50;
}
.cs-dd-item{
  width:100%;border:0;background:transparent;padding:8px 14px;cursor:pointer;
  display:flex;align-items:center;gap:12px;text-align:left;
  color:var(--cs-ink);font-family:inherit;
}
.cs-dd-item:hover{background:var(--cs-subtle)}
.cs-dd-item[data-selected="true"]{background:var(--cs-primary-tint)}
.cs-dd-datecol{width:46px;flex:none;display:flex;flex-direction:column;line-height:1.15}
.cs-dd-day{font-size:12px;font-weight:700;color:var(--cs-ink)}
.cs-dd-mon{font-size:9.5px;font-weight:700;color:var(--cs-muted);letter-spacing:.04em}
.cs-dd-item[data-selected="true"] .cs-dd-day,.cs-dd-item[data-selected="true"] .cs-dd-mon{color:var(--cs-primary)}
.cs-dd-infocol{display:flex;flex-direction:column;min-width:0;flex:1}
.cs-dd-name{font-size:13px;font-weight:600;color:var(--cs-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cs-dd-item[data-selected="true"] .cs-dd-name{color:var(--cs-primary)}
.cs-dd-time{font-size:11px;color:var(--cs-muted);font-variant-numeric:tabular-nums}

.cs-diff-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  height:34px;padding:0 14px;border-radius:4px;
  border:1px solid var(--cs-primary);background:var(--cs-surface);color:var(--cs-primary);
  font:600 12.5px "Inter",system-ui,sans-serif;cursor:pointer;white-space:nowrap;
  transition:background .12s,color .12s;
}
.cs-diff-btn:hover{background:var(--cs-primary-tint)}
.cs-diff-btn[data-active="true"]{background:var(--cs-primary);color:#FFFFFF}
.cs-diff-count{
  display:inline-flex;align-items:center;justify-content:center;
  min-width:18px;height:18px;padding:0 5px;border-radius:999px;
  background:rgba(255,255,255,.22);color:#FFFFFF;font-size:10.5px;font-weight:700;
  font-variant-numeric:tabular-nums;
}

/* Row 2: Device + dimensions + mode */
.cs-dim-group{display:inline-flex;align-items:center;gap:6px;color:var(--cs-muted);font-size:12px;font-weight:600}
.cs-dim-box{
  width:64px;height:32px;padding:0 8px;border-radius:4px;border:1px solid var(--cs-border);
  background:var(--cs-surface);color:var(--cs-ink);font:500 12.5px "Inter",system-ui,sans-serif;
  display:inline-flex;align-items:center;font-variant-numeric:tabular-nums;
}

/* Stage */
.cs-cmp-stage{flex:1;min-height:0;position:relative;overflow:hidden;background:#E5E9F2;border-top:1px solid var(--cs-border)}

/* Curtain Slider Mode */
.cs-curtain{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;background:#FFFFFF}
.cs-layer{position:absolute;inset:0;width:100%;height:100%}
.cs-layer iframe{width:100%;height:100%;border:0;display:block;background:#FFFFFF}
.cs-curtain[data-dragging="true"] iframe{pointer-events:none}

.cs-divider{
  position:absolute;top:0;bottom:0;z-index:20;
  width:2px;background:var(--cs-primary);
  transform:translateX(-1px);cursor:ew-resize;
  box-shadow:0 0 0 1px rgba(255,255,255,.8),0 0 14px rgba(108,92,231,.45);
}
.cs-divider-hit{position:absolute;top:0;bottom:0;left:-16px;right:-16px;cursor:ew-resize}
.cs-handle{
  position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
  width:42px;height:42px;border-radius:50%;
  background:var(--cs-primary);color:#FFFFFF;
  border:3px solid #FFFFFF;
  box-shadow:0 6px 20px rgba(20,24,60,.35);
  display:flex;align-items:center;justify-content:center;gap:4px;
  font:800 13px system-ui,sans-serif;cursor:ew-resize;
  transition:transform .12s,background .12s;
}
.cs-divider:hover .cs-handle,.cs-curtain[data-dragging="true"] .cs-handle{
  background:var(--cs-primary-hover);
  transform:translate(-50%,-50%) scale(1.08);
}

.cs-float-tag{
  position:absolute;top:86px;z-index:15;pointer-events:none;
  display:inline-flex;align-items:center;gap:6px;
  height:26px;padding:0 10px;border-radius:4px;
  background:rgba(255,255,255,.95);border:1px solid var(--cs-border);
  box-shadow:0 2px 8px rgba(16,24,40,.14);
  font:600 11.5px "Inter",system-ui,sans-serif;color:var(--cs-ink);
}
.cs-float-tag[data-side="left"]{left:14px}
.cs-float-tag[data-side="right"]{right:14px;border-color:var(--cs-primary);color:var(--cs-primary)}
.cs-float-dot{width:7px;height:7px;border-radius:50%;background:var(--cs-muted)}
.cs-float-tag[data-side="right"] .cs-float-dot{background:var(--cs-primary)}

/* Venus loading overlay while iframes hydrate & apply future releases */
@keyframes cs-cmp-spin{to{transform:rotate(360deg)}}
.cs-load-overlay{
  position:absolute;inset:0;z-index:25;
  display:grid;place-items:center;
  background:rgba(247,249,252,.86);
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
  transition:opacity .18s ease;
}
.cs-load-card{
  display:inline-flex;align-items:center;gap:11px;
  padding:12px 18px;border-radius:6px;
  background:#FFFFFF;border:1px solid var(--cs-border);
  box-shadow:0 8px 28px rgba(16,24,40,.12);
  font:600 13px "Inter",system-ui,sans-serif;color:var(--cs-ink);
}
.cs-load-spinner{
  width:16px;height:16px;border-radius:50%;
  border:2.5px solid #E5E0FF;border-top-color:var(--cs-primary);
  animation:cs-cmp-spin .7s linear infinite;flex:none;
}
.cs-load-sub{font-size:11.5px;font-weight:500;color:var(--cs-muted);display:block;margin-top:1px}

/* Side-by-Side Mode: fits cleanly inside stage with zero outer vertical scrollbar */
.cs-sbs-wrap{
  width:100%;height:100%;overflow:hidden;
  display:flex;align-items:stretch;justify-content:center;
  gap:20px;padding:14px 20px;
}
.cs-device-col{display:flex;flex-direction:column;flex:none;height:100%;min-height:0}
.cs-device-col[data-fluid="true"]{flex:1;min-width:0}
.cs-device-head{
  display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none;
  padding:7px 12px;border-radius:6px 6px 0 0;
  background:var(--cs-surface);border:1px solid var(--cs-border);border-bottom:0;
  font-size:12px;font-weight:700;color:var(--cs-ink);
}
.cs-device-head[data-side="after"]{color:var(--cs-primary);background:var(--cs-primary-tint);border-color:#C7BFF7}
.cs-device-badge{font-size:10.5px;font-weight:600;padding:1px 7px;border-radius:4px;background:var(--cs-subtle);color:var(--cs-muted);border:1px solid var(--cs-border)}
.cs-device-head[data-side="after"] .cs-device-badge{background:#FFFFFF;color:var(--cs-primary);border-color:#C7BFF7}
.cs-device-frame{
  flex:1;min-height:0;position:relative;
  border:1px solid var(--cs-border);border-radius:0 0 6px 6px;
  background:#FFFFFF;overflow:hidden;
  box-shadow:0 6px 22px rgba(16,24,40,.1);
}
.cs-device-frame iframe{width:100%;height:100%;border:0;display:block}
`;

function ReleaseDropdown({
  options,
  valueKey,
  onChange,
  alignRight = false,
}: {
  options: CompareOption[];
  valueKey: string;
  onChange: (key: string) => void;
  alignRight?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.key === valueKey) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div className="cs-dd" ref={wrapRef}>
      <button
        type="button"
        className="cs-dd-btn"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span style={{ color: selected.isToday ? "#647696" : "#6C5CE7", fontSize: 13 }}>
          {selected.isToday ? "◷" : "⇧"}
        </span>
        <span className="cs-dd-label">{selected.label}</span>
        <span className="cs-dd-caret">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <div className="cs-dd-menu" style={alignRight ? { left: "auto", right: 0 } : undefined}>
          {options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className="cs-dd-item"
              data-selected={opt.key === valueKey ? "true" : "false"}
              onClick={() => {
                onChange(opt.key);
                setOpen(false);
              }}
            >
              <span style={{ color: opt.key === valueKey ? "#6C5CE7" : "#94A3B8", fontSize: 13 }}>
                {opt.isToday ? "◷" : "⇧"}
              </span>
              {opt.isToday ? (
                <div className="cs-dd-infocol">
                  <span className="cs-dd-name">Today</span>
                  <span className="cs-dd-time">Published live state</span>
                </div>
              ) : (
                <>
                  <div className="cs-dd-datecol">
                    <span className="cs-dd-day">{opt.weekdayDay}</span>
                    <span className="cs-dd-mon">{opt.monthShort}</span>
                  </div>
                  <div className="cs-dd-infocol">
                    <span className="cs-dd-name">{opt.label}</span>
                    <span className="cs-dd-time">{opt.timeStr}</span>
                  </div>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReleaseCompare({
  releases,
  brands,
  initialBrand = "summit",
  initialLocale = "en",
  initialBeforeMs = null,
  initialAfterMs,
  storefrontOrigin,
  onBack,
  backLabel = "Compare Website",
  onClose,
}: Props) {
  const [activeBrand, setActiveBrand] = useState<BrandId>(initialBrand);

  const availableBrands = useMemo(() => {
    if (!brands || brands.length <= 1) return [];
    const present = new Set(releases.map((r) => r.brand ?? "summit"));
    return brands.filter((b) => present.has(b.id));
  }, [brands, releases]);

  const brandReleases = useMemo(
    () =>
      releases
        .filter((r) => (r.brand ?? "summit") === activeBrand)
        .sort((a, b) => a.scheduledMs - b.scheduledMs),
    [releases, activeBrand],
  );

  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [beforeKey, setBeforeKey] = useState<string>(initialBeforeMs ? String(initialBeforeMs) : "now");
  const [afterKey, setAfterKey] = useState<string>(() => {
    if (initialAfterMs) return String(initialAfterMs);
    return brandReleases[0] ? String(brandReleases[0].scheduledMs) : "now";
  });
  const [beforeAudience, setBeforeAudience] = useState<string>("default");
  const [afterAudience, setAfterAudience] = useState<string>("default");
  const [device, setDevice] = useState<DeviceKind>("desktop");
  const [rotated, setRotated] = useState(false);
  const [mode, setMode] = useState<CompareMode>("slider");
  const [showDiff, setShowDiff] = useState(true);
  const [syncScroll, setSyncScroll] = useState(true);
  const [controlsHidden, setControlsHidden] = useState(false);
  const [pos, setPos] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [leftReady, setLeftReady] = useState(false);
  const [rightReady, setRightReady] = useState(false);
  const [diffTick, setDiffTick] = useState(0);
  const [diffCount, setDiffCount] = useState(0);
  const [pdfModal, setPdfModal] = useState<{ url: string; title: string; subtitle: string } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const leftFrameRef = useRef<HTMLIFrameElement | null>(null);
  const rightFrameRef = useRef<HTMLIFrameElement | null>(null);
  const driverRef = useRef<"left" | "right" | null>(null);
  const driverTimerRef = useRef<number | null>(null);
  const [stageWidth, setStageWidth] = useState(1366);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setStageWidth(el.clientWidth || 1366);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const origin =
    storefrontOrigin ??
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3002");

  const options = useMemo<CompareOption[]>(
    () => [
      { key: "now", label: "Today", ms: null, isToday: true },
      ...brandReleases.map((r) => ({
        key: String(r.scheduledMs),
        label: r.name,
        ms: r.scheduledMs,
        isToday: false,
        ...fmtOptionMeta(r.scheduledMs),
      })),
    ],
    [brandReleases],
  );

  const audiences = useMemo(
    () => [{ key: "default", name: "All Visitors (Default)" }, ...(BRAND_AUDIENCES[activeBrand] ?? [])],
    [activeBrand],
  );

  const beforeOpt = options.find((o) => o.key === beforeKey) ?? options[0];
  const afterOpt = options.find((o) => o.key === afterKey) ?? options[options.length - 1];
  const beforeAudObj = audiences.find((a) => a.key === beforeAudience) ?? audiences[0];
  const afterAudObj = audiences.find((a) => a.key === afterAudience) ?? audiences[0];
  const beforeDisplay = beforeAudience === "default" ? beforeOpt.label : `${beforeOpt.label} · ${beforeAudObj.name}`;
  const afterDisplay = afterAudience === "default" ? afterOpt.label : `${afterOpt.label} · ${afterAudObj.name}`;

  const pickDevice = (d: DeviceKind) => {
    setDevice(d);
    setRotated(false);
    setMode(DEVICES[d].defaultMode);
  };

  const buildFrameUrl = useCallback(
    (brand: BrandId, side: "left" | "right", ms: number | null, _diff: boolean, audienceKey: string) => {
      // Visual diffs (Contentstack red strikethrough + green underline/outlines) are painted by compare-diff.ts across
      // both same-origin iframes, so keep the inner iframes free of the standalone purple .tt-diff-ring badges.
      const qs = new URLSearchParams({ embed: "compare", side, diff: "0", audience: audienceKey });
      if (ms !== null) qs.set("at", new Date(ms).toISOString());
      const basePath = brand === "summit" ? `/${locale}` : `/preview-brand/${brand}/${locale}`;
      return `${origin}${basePath}?${qs.toString()}`;
    },
    [origin, locale],
  );

  const switchBrand = useCallback(
    (nextBrand: BrandId) => {
      if (nextBrand === activeBrand) return;
      const nextRels = releases
        .filter((r) => (r.brand ?? "summit") === nextBrand)
        .sort((a, b) => a.scheduledMs - b.scheduledMs);
      const nextAfterMs = nextRels[0]?.scheduledMs ?? null;
      setActiveBrand(nextBrand);
      setBeforeKey("now");
      setAfterKey(nextAfterMs ? String(nextAfterMs) : "now");
      setBeforeAudience("default");
      setAfterAudience("default");
      setLeftReady(false);
      setRightReady(false);
      prevLeftDeps.current = { brand: nextBrand, locale, audience: "default" };
      prevRightDeps.current = { brand: nextBrand, locale, audience: "default" };
      setLeftUrl(buildFrameUrl(nextBrand, "left", null, false, "default"));
      setRightUrl(buildFrameUrl(nextBrand, "right", nextAfterMs, showDiff, "default"));
    },
    [activeBrand, releases, locale, showDiff, buildFrameUrl],
  );

  const [leftUrl, setLeftUrl] = useState(() => buildFrameUrl(activeBrand, "left", beforeOpt.ms, false, beforeAudience));
  const [rightUrl, setRightUrl] = useState(() => buildFrameUrl(activeBrand, "right", afterOpt.ms, showDiff, afterAudience));
  const prevLeftDeps = useRef({ brand: activeBrand, locale, audience: beforeAudience });
  const prevRightDeps = useRef({ brand: activeBrand, locale, audience: afterAudience });

  // Only reload an individual iframe when its brand, locale, or Personalize audience changes (date swaps stay 0ms via postMessage)
  useEffect(() => {
    if (
      prevLeftDeps.current.brand !== activeBrand ||
      prevLeftDeps.current.locale !== locale ||
      prevLeftDeps.current.audience !== beforeAudience
    ) {
      prevLeftDeps.current = { brand: activeBrand, locale, audience: beforeAudience };
      setLeftReady(false);
      setLeftUrl(buildFrameUrl(activeBrand, "left", beforeOpt.ms, false, beforeAudience));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBrand, locale, beforeAudience]);

  useEffect(() => {
    if (
      prevRightDeps.current.brand !== activeBrand ||
      prevRightDeps.current.locale !== locale ||
      prevRightDeps.current.audience !== afterAudience
    ) {
      prevRightDeps.current = { brand: activeBrand, locale, audience: afterAudience };
      setRightReady(false);
      setRightUrl(buildFrameUrl(activeBrand, "right", afterOpt.ms, showDiff, afterAudience));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBrand, locale, afterAudience]);

  // Reset ready flags when switching between slider & side-by-side (iframes remount)
  useEffect(() => {
    setLeftReady(false);
    setRightReady(false);
    const fallback = window.setTimeout(() => {
      setLeftReady(true);
      setRightReady(true);
    }, 4500);
    return () => window.clearTimeout(fallback);
  }, [mode]);

  // Safety timeout whenever an individual pane reloads for an audience/locale/brand change
  useEffect(() => {
    if (leftReady) return;
    const t = window.setTimeout(() => setLeftReady(true), 4500);
    return () => window.clearTimeout(t);
  }, [leftReady, leftUrl]);

  useEffect(() => {
    if (rightReady) return;
    const t = window.setTimeout(() => setRightReady(true), 4500);
    return () => window.clearTimeout(t);
  }, [rightReady, rightUrl]);

  const pushStateToFrames = useCallback(() => {
    try {
      // Restore original React text nodes in both iframes BEFORE React applies any new release timestamp
      clearCompareDiff(leftFrameRef.current?.contentDocument);
      clearCompareDiff(rightFrameRef.current?.contentDocument);
      leftFrameRef.current?.contentWindow?.postMessage(
        { type: "summit:set-at", atMs: beforeOpt.ms, showDiff: false, releases: brandReleases },
        origin,
      );
      rightFrameRef.current?.contentWindow?.postMessage(
        { type: "summit:set-at", atMs: afterOpt.ms, showDiff: false, releases: brandReleases },
        origin,
      );
    } catch {
      /* ignore */
    }
  }, [beforeOpt.ms, afterOpt.ms, brandReleases, origin]);

  useEffect(() => {
    pushStateToFrames();
  }, [pushStateToFrames]);

  // Listen for iframe hello & ready messages so the overlay clears the instant future releases render
  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "summit:compare-hello") {
        pushStateToFrames();
      } else if (msg.type === "summit:compare-ready") {
        if (msg.side === "left") setLeftReady(true);
        else if (msg.side === "right") setRightReady(true);
        setDiffTick((t) => t + 1);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [origin, pushStateToFrames]);

  // Paint Contentstack-style visual differences (red strikethrough on Before, green underline/outlines on After)
  useEffect(() => {
    const leftDoc = leftFrameRef.current?.contentDocument;
    const rightDoc = rightFrameRef.current?.contentDocument;

    if (!showDiff) {
      clearCompareDiff(leftDoc);
      clearCompareDiff(rightDoc);
      setDiffCount(0);
      return;
    }
    if (!leftReady || !rightReady) return;

    let raf1 = 0;
    let raf2 = 0;
    const run = () => {
      try {
        const ld = leftFrameRef.current?.contentDocument;
        const rd = rightFrameRef.current?.contentDocument;
        const n = applyCompareDiff(ld, rd);
        setDiffCount(n);
      } catch {
        /* ignore cross-origin or unloading frame */
      }
    };

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(run);
    });
    const t = window.setTimeout(run, 180);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(t);
      try {
        clearCompareDiff(leftFrameRef.current?.contentDocument);
        clearCompareDiff(rightFrameRef.current?.contentDocument);
      } catch {
        /* ignore */
      }
    };
  }, [
    showDiff,
    leftReady,
    rightReady,
    beforeOpt.ms,
    afterOpt.ms,
    beforeAudience,
    afterAudience,
    activeBrand,
    locale,
    mode,
    diffTick,
  ]);

  // One-way driver-locked scroll sync: avoids ping-pong feedback loops between iframes.
  const attachScrollSync = useCallback(() => {
    const lw = leftFrameRef.current?.contentWindow;
    const rw = rightFrameRef.current?.contentWindow;
    if (!lw || !rw) return;

    const claimDriver = (side: "left" | "right") => {
      driverRef.current = side;
      if (driverTimerRef.current) window.clearTimeout(driverTimerRef.current);
      driverTimerRef.current = window.setTimeout(() => {
        driverRef.current = null;
      }, 140);
    };

    const onLeftInput = () => claimDriver("left");
    const onRightInput = () => claimDriver("right");

    const onLeftScroll = () => {
      if (!syncScroll || driverRef.current === "right") return;
      claimDriver("left");
      if (Math.abs(rw.scrollY - lw.scrollY) > 0.5 || Math.abs(rw.scrollX - lw.scrollX) > 0.5) {
        rw.scrollTo({ left: lw.scrollX, top: lw.scrollY, behavior: "instant" });
      }
    };
    const onRightScroll = () => {
      if (!syncScroll || driverRef.current === "left") return;
      claimDriver("right");
      if (Math.abs(lw.scrollY - rw.scrollY) > 0.5 || Math.abs(lw.scrollX - rw.scrollX) > 0.5) {
        lw.scrollTo({ left: rw.scrollX, top: rw.scrollY, behavior: "instant" });
      }
    };

    lw.addEventListener("wheel", onLeftInput, { passive: true });
    lw.addEventListener("touchstart", onLeftInput, { passive: true });
    lw.addEventListener("pointerdown", onLeftInput, { passive: true });
    lw.addEventListener("scroll", onLeftScroll, { passive: true });

    rw.addEventListener("wheel", onRightInput, { passive: true });
    rw.addEventListener("touchstart", onRightInput, { passive: true });
    rw.addEventListener("pointerdown", onRightInput, { passive: true });
    rw.addEventListener("scroll", onRightScroll, { passive: true });

    return () => {
      try {
        lw.removeEventListener("wheel", onLeftInput);
        lw.removeEventListener("touchstart", onLeftInput);
        lw.removeEventListener("pointerdown", onLeftInput);
        lw.removeEventListener("scroll", onLeftScroll);
        rw.removeEventListener("wheel", onRightInput);
        rw.removeEventListener("touchstart", onRightInput);
        rw.removeEventListener("pointerdown", onRightInput);
        rw.removeEventListener("scroll", onRightScroll);
      } catch {
        /* ignore */
      }
    };
  }, [syncScroll]);

  useEffect(() => {
    const cleanup = attachScrollSync();
    return cleanup;
  }, [attachScrollSync, mode, device, rotated, leftUrl, rightUrl]);

  const updatePosFromClientX = useCallback((clientX: number) => {
    const el = curtainRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPos(Math.max(2, Math.min(98, pct)));
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => updatePosFromClientX(e.clientX);
    const onUp = () => setDragging(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, updatePosFromClientX]);

  const openSignOffPdf = useCallback(() => {
    const qs = new URLSearchParams({
      brand: activeBrand,
      locale,
      beforeAudience,
      afterAudience,
    });
    if (beforeOpt.ms !== null) qs.set("beforeAt", new Date(beforeOpt.ms).toISOString());
    if (afterOpt.ms !== null) qs.set("afterAt", new Date(afterOpt.ms).toISOString());
    const brandLabel = availableBrands.find((b) => b.id === activeBrand)?.label ?? activeBrand.toUpperCase();
    setPdfModal({
      url: `${origin}/api/signoff-pdf?${qs.toString()}`,
      title: `${brandLabel} · ${afterOpt.label}`,
      subtitle: `${beforeDisplay} → ${afterDisplay} (${locale.toUpperCase()})`,
    });
  }, [activeBrand, locale, beforeAudience, afterAudience, beforeOpt.ms, afterOpt.ms, afterOpt.label, beforeDisplay, afterDisplay, availableBrands, origin]);

  const devSpec = DEVICES[device];
  const frameW = devSpec.fluid ? null : rotated ? devSpec.h : devSpec.w;
  const frameH = rotated ? devSpec.w : devSpec.h;

  // In Side-by-Side mode, scale fixed-width devices (e.g. two 768px Tablets) down cleanly if needed so both fit with zero overflow
  const sbsScale =
    mode === "side-by-side" && frameW
      ? Math.min(1, Math.max(0.45, (stageWidth - 64) / (2 * frameW)))
      : 1;
  const scaledW = frameW ? Math.round(frameW * sbsScale) : null;

  return (
    <div className="cs-cmp">
      <style>{CSS}</style>

      {/* Top header matching Contentstack Compare Website */}
      <header className="cs-cmp-bar">
        <div className="cs-cmp-bar-left">
          {onBack ? (
            <button type="button" className="cs-cmp-back" onClick={onBack}>
              <span>←</span>
              <span>{backLabel.replace(/^←\s*/, "")}</span>
            </button>
          ) : (
            <span style={{ fontWeight: 700, fontSize: 14 }}>Compare Website</span>
          )}
        </div>
        <div className="cs-cmp-bar-right">
          {availableBrands.length > 1 && (
            <div className="cs-seg" role="group" aria-label="Brand">
              {availableBrands.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  data-active={activeBrand === b.id ? "true" : "false"}
                  onClick={() => switchBrand(b.id)}
                >
                  <span className="cs-brand-dot" style={{ background: b.accent }} />
                  {b.label}
                </button>
              ))}
            </div>
          )}
          <div className="cs-seg" role="group" aria-label="Language">
            {LOCALES.map((loc) => (
              <button
                key={loc}
                type="button"
                data-active={locale === loc ? "true" : "false"}
                onClick={() => setLocale(loc)}
              >
                {loc.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="cs-pdf-btn"
            onClick={openSignOffPdf}
            title="Preview and download an executive A4 Campaign Sign-Off Pack PDF with Desktop & Mobile Before/After screenshots, field diffs, and pinned versions"
          >
            <span>Sign-Off Pack PDF</span>
          </button>
          {onClose && (
            <button type="button" className="cs-icon-btn" onClick={onClose} aria-label="Close Compare">
              ✕ Close
            </button>
          )}
        </div>
      </header>

      {/* Centered floating Contentstack Compare control card */}
      <div className="cs-ctrl-zone" data-collapsed={controlsHidden ? "true" : "false"}>
        <button
          type="button"
          className="cs-eye-tab"
          onClick={() => setControlsHidden((v) => !v)}
          title={controlsHidden ? "Show compare controls" : "Hide compare controls"}
          aria-label={controlsHidden ? "Show compare controls" : "Hide compare controls"}
        >
          {controlsHidden ? "👁" : "⊘"}
        </button>

        {!controlsHidden && (
          <div className="cs-ctrl-card">
            {/* Row 1: Before (Date + Audience) | Highlight Differences + Swap | After (Date + Audience) */}
            <div className="cs-ctrl-row" style={{ alignItems: "stretch" }}>
              <div className="cs-side-stack">
                <ReleaseDropdown options={options} valueKey={beforeKey} onChange={setBeforeKey} />
                <select
                  className="cs-aud-select"
                  aria-label="Before audience (Personalize)"
                  data-active={beforeAudience !== "default" ? "true" : "false"}
                  value={beforeAudience}
                  onChange={(e) => setBeforeAudience(e.target.value)}
                >
                  {audiences.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.key === "default" ? "Audience: All Visitors" : `Personalize: ${a.name}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="cs-center-stack">
                <button
                  type="button"
                  className="cs-diff-btn"
                  data-active={showDiff ? "true" : "false"}
                  title="Red strikethrough & outline = removed/before · Green underline & outline = added/after"
                  onClick={() => setShowDiff((v) => !v)}
                >
                  <span>Highlight Differences</span>
                  {showDiff && diffCount > 0 && <span className="cs-diff-count">{diffCount}</span>}
                </button>
                <button
                  type="button"
                  className="cs-icon-btn"
                  title="Swap Before and After (dates and audiences)"
                  onClick={() => {
                    setBeforeKey(afterKey);
                    setAfterKey(beforeKey);
                    setBeforeAudience(afterAudience);
                    setAfterAudience(beforeAudience);
                  }}
                >
                  ⇄ Swap sides
                </button>
              </div>

              <div className="cs-side-stack">
                <ReleaseDropdown options={options} valueKey={afterKey} onChange={setAfterKey} alignRight />
                <select
                  className="cs-aud-select"
                  aria-label="After audience (Personalize)"
                  data-active={afterAudience !== "default" ? "true" : "false"}
                  value={afterAudience}
                  onChange={(e) => setAfterAudience(e.target.value)}
                >
                  {audiences.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.key === "default" ? "Audience: All Visitors" : `Personalize: ${a.name}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Device selector | W x H | Layout & Sync controls */}
            <div className="cs-ctrl-row">
              <div style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <select
                  aria-label="Device viewport"
                  value={device}
                  onChange={(e) => pickDevice(e.target.value as DeviceKind)}
                  style={{
                    height: 32,
                    padding: "0 26px 0 10px",
                    borderRadius: 4,
                    border: "1px solid #DDE3EE",
                    background: "#FFFFFF",
                    color: "#222222",
                    font: '500 13px "Inter", system-ui, sans-serif',
                    cursor: "pointer",
                  }}
                >
                  <option value="desktop">Desktop</option>
                  <option value="tablet">Tablet</option>
                  <option value="mobile">Mobile</option>
                </select>

                <div className="cs-dim-group">
                  <span className="cs-dim-box">{frameW ?? devSpec.w}</span>
                  <span>×</span>
                  <span className="cs-dim-box">{frameH}</span>
                </div>
              </div>

              <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <div className="cs-seg" role="group" aria-label="Compare layout">
                  <button
                    type="button"
                    data-active={mode === "slider" ? "true" : "false"}
                    onClick={() => setMode("slider")}
                    title="Before / After curtain slider"
                  >
                    Slider
                  </button>
                  <button
                    type="button"
                    data-active={mode === "side-by-side" ? "true" : "false"}
                    onClick={() => setMode("side-by-side")}
                    title="Side-by-side view"
                  >
                    Side by Side
                  </button>
                </div>

                <button
                  type="button"
                  className="cs-icon-btn"
                  data-active={syncScroll ? "true" : "false"}
                  onClick={() => setSyncScroll((v) => !v)}
                  title="Synchronize scroll between Before and After"
                >
                  Sync
                </button>

                {!devSpec.fluid && (
                  <button
                    type="button"
                    className="cs-icon-btn"
                    data-active={rotated ? "true" : "false"}
                    onClick={() => setRotated((v) => !v)}
                    title="Rotate device orientation"
                  >
                    ↻
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Stage: Curtain Slider (Desktop default) or Side-by-Side (Tablet/Mobile default) */}
      <div className="cs-cmp-stage" ref={stageRef}>
        {mode === "slider" ? (
          <div
            ref={curtainRef}
            className="cs-curtain"
            data-dragging={dragging ? "true" : "false"}
            style={
              frameW
                ? {
                    width: frameW,
                    height: "100%",
                    margin: "0 auto",
                    borderLeft: "1px solid #DDE3EE",
                    borderRight: "1px solid #DDE3EE",
                  }
                : undefined
            }
          >
            {/* Bottom layer: AFTER (revealed on the right of the handle) */}
            <div className="cs-layer">
              <iframe
                ref={rightFrameRef}
                title={`After: ${afterDisplay}`}
                src={rightUrl}
                onLoad={() => {
                  pushStateToFrames();
                  attachScrollSync();
                }}
              />
            </div>

            {/* Top layer: BEFORE (clipped to the left of the handle) */}
            <div className="cs-layer" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
              <iframe
                ref={leftFrameRef}
                title={`Before: ${beforeDisplay}`}
                src={leftUrl}
                onLoad={() => {
                  pushStateToFrames();
                  attachScrollSync();
                }}
              />
            </div>

            <div className="cs-float-tag" data-side="left">
              <span className="cs-float-dot" />
              <span>{beforeDisplay}</span>
            </div>
            <div className="cs-float-tag" data-side="right">
              <span className="cs-float-dot" />
              <span>{afterDisplay}</span>
            </div>

            <div
              className="cs-divider"
              style={{ left: `${pos}%` }}
              role="slider"
              tabIndex={0}
              aria-label="Before and After curtain slider"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pos)}
              onPointerDown={(e) => {
                e.preventDefault();
                setDragging(true);
                updatePosFromClientX(e.clientX);
              }}
              onDoubleClick={() => setPos(50)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") setPos((p) => Math.max(2, p - 4));
                if (e.key === "ArrowRight") setPos((p) => Math.min(98, p + 4));
              }}
            >
              <div className="cs-divider-hit" />
              <div className="cs-handle" title="Drag left/right to compare (double-click to center)">
                <span>‹</span>
                <span>›</span>
              </div>
            </div>

            {(!leftReady || !rightReady) && (
              <div className="cs-load-overlay" role="status" aria-live="polite">
                <div className="cs-load-card">
                  <span className="cs-load-spinner" />
                  <div>
                    <span>Loading comparison…</span>
                    <span className="cs-load-sub">
                      {beforeDisplay} vs {afterDisplay}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="cs-sbs-wrap">
            <div
              className="cs-device-col"
              data-fluid={!scaledW ? "true" : "false"}
              style={scaledW ? { width: scaledW } : undefined}
            >
              <div className="cs-device-head" data-side="before">
                <span>{beforeDisplay}</span>
                <span className="cs-device-badge">
                  {devSpec.label}
                  {frameW && sbsScale < 0.99 ? ` · ${Math.round(sbsScale * 100)}%` : ""}
                </span>
              </div>
              <div className="cs-device-frame">
                {!leftReady && (
                  <div className="cs-load-overlay" role="status">
                    <div className="cs-load-card">
                      <span className="cs-load-spinner" />
                      <span>Loading {beforeDisplay}…</span>
                    </div>
                  </div>
                )}
                <iframe
                  ref={leftFrameRef}
                  title={`Before: ${beforeDisplay}`}
                  src={leftUrl}
                  style={
                    frameW && sbsScale < 1
                      ? {
                          width: frameW,
                          height: `${100 / sbsScale}%`,
                          transform: `scale(${sbsScale})`,
                          transformOrigin: "top left",
                        }
                      : undefined
                  }
                  onLoad={() => {
                    pushStateToFrames();
                    attachScrollSync();
                  }}
                />
              </div>
            </div>

            <div
              className="cs-device-col"
              data-fluid={!scaledW ? "true" : "false"}
              style={scaledW ? { width: scaledW } : undefined}
            >
              <div className="cs-device-head" data-side="after">
                <span>{afterDisplay}</span>
                <span className="cs-device-badge">
                  {devSpec.label}
                  {frameW && sbsScale < 0.99 ? ` · ${Math.round(sbsScale * 100)}%` : ""}
                </span>
              </div>
              <div className="cs-device-frame">
                {!rightReady && (
                  <div className="cs-load-overlay" role="status">
                    <div className="cs-load-card">
                      <span className="cs-load-spinner" />
                      <span>Loading {afterDisplay}…</span>
                    </div>
                  </div>
                )}
                <iframe
                  ref={rightFrameRef}
                  title={`After: ${afterDisplay}`}
                  src={rightUrl}
                  style={
                    frameW && sbsScale < 1
                      ? {
                          width: frameW,
                          height: `${100 / sbsScale}%`,
                          transform: `scale(${sbsScale})`,
                          transformOrigin: "top left",
                        }
                      : undefined
                  }
                  onLoad={() => {
                    pushStateToFrames();
                    attachScrollSync();
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {pdfModal && (
        <SignOffPdfModal
          requestUrl={pdfModal.url}
          title={pdfModal.title}
          subtitle={pdfModal.subtitle}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
}
