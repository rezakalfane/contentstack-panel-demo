"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LOCALES, type Locale, type StorefrontData } from "@storefront/core";
import { SignOffPdfModal } from "@/components/SignOffPdfModal";
import {
  auditReleases,
  computeMultiBrandDiffs,
  type BrandId,
  type BrandMeta,
  type ReadinessCategory,
  type ReleaseDiffSummary,
  type TimelineRelease,
} from "@/lib/timeline-types";

type BrandScope = "all" | BrandId;

type Props = {
  baseData: StorefrontData;
  baseDataByBrand?: Partial<Record<BrandId, StorefrontData>>;
  brands?: BrandMeta[];
  defaultBrandScope?: BrandScope;
  initialShowGuardrails?: boolean;
  releases: TimelineRelease[];
  initialLocale?: Locale;
  stackKey?: string;
  appHost?: string;
  environment?: string;
  fetchedAt?: string;
  cached?: boolean;
  syncError?: string | null;
  onDismissSyncError?: () => void;
  activeAtMs?: number | null;
  refreshing?: boolean;
  onRefresh?: () => void;
  onPreviewDate?: (ms: number) => void;
  onCompareRelease?: (ms: number | null, brand?: BrandId) => void;
  onOpenRadar?: (brand: BrandId, locale: Locale) => void;
  onClose?: () => void;
  storefrontOrigin?: string;
};

type DayCell = {
  key: string; // YYYY-MM-DD (UTC)
  date: Date;
  ms: number;
  dayNum: number;
  weekday: string;
  isWeekend: boolean;
  isToday: boolean;
  monthKey: string;
  monthLabel: string;
  releases: ReleaseDiffSummary[];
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

function utcDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function utcDayStartMs(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function fmtTimeUtc(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

function fmtShortDay(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(ms));
}

function fmtRelativeAge(iso?: string, nowMs?: number): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.round(((nowMs ?? Date.now()) - ts) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

// Strict Contentstack Venus Design System styling:
// Canvas #F7F9FC · Surfaces #FFFFFF · Borders #DDE3EE · Primary #6C5CE7 · Text #222222 / #647696 · Radii 4px / 6px.
const CSS = `
.cs-cal{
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
  --cs-success-bg:#EBF9F2;
  --cs-success-fg:#0D7A4D;
  --cs-success-bd:#BFEAD6;
  --cs-danger-bg:#FEF2F2;
  --cs-danger-fg:#C81E1E;
  --cs-weekend:#F9FAFD;
  --cs-rail-w:168px;
  display:flex;
  flex-direction:column;
  height:100%;
  min-height:0;
  font:400 13px/1.45 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
  color:var(--cs-ink);
  background:var(--cs-bg);
  -webkit-font-smoothing:antialiased;
}
.cs-cal *{box-sizing:border-box}

/* Top header bar matching Contentstack Releases header */
.cs-top{
  display:flex;
  align-items:center;
  gap:14px;
  flex-wrap:wrap;
  min-height:56px;
  padding:10px 20px;
  background:var(--cs-surface);
  border-bottom:1px solid var(--cs-border);
  flex:none;
}
.cs-title-group{display:flex;align-items:center;gap:10px;min-width:0}
.cs-h1{margin:0;font-size:17px;font-weight:700;color:var(--cs-ink);letter-spacing:-.01em}
.cs-crumb{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--cs-muted);padding-left:10px;border-left:1px solid var(--cs-border)}
.cs-env-tag{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:4px;font-size:11px;font-weight:600;background:var(--cs-subtle);color:var(--cs-muted);border:1px solid var(--cs-border)}

.cs-toolbar{margin-left:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cs-seg{display:inline-flex;border:1px solid var(--cs-border);border-radius:4px;overflow:hidden;background:var(--cs-surface)}
.cs-seg button{
  display:inline-flex;align-items:center;gap:6px;
  border:0;border-right:1px solid var(--cs-border);background:transparent;color:var(--cs-muted);
  height:32px;padding:0 10px;font:600 12px "Inter",system-ui,sans-serif;cursor:pointer;white-space:nowrap;
}
.cs-seg[data-upper="true"] button{text-transform:uppercase}
.cs-seg button:last-child{border-right:0}
.cs-seg button:hover{background:var(--cs-subtle);color:var(--cs-ink)}
.cs-seg button[data-active="true"]{background:var(--cs-primary-tint);color:var(--cs-primary)}
.cs-brand-dot{width:7px;height:7px;border-radius:50%;flex:none;display:inline-block}

/* Venus buttons: 4px radius, 32px height, crisp primary / secondary / neutral variants */
.cs-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  height:32px;padding:0 12px;border-radius:4px;
  border:1px solid var(--cs-border);background:var(--cs-surface);color:var(--cs-ink);
  font:600 12.5px "Inter",system-ui,sans-serif;cursor:pointer;text-decoration:none;white-space:nowrap;
  transition:background .12s,border-color .12s,color .12s;
}
.cs-btn:hover{background:var(--cs-subtle);border-color:#C5CFE0}
.cs-btn:disabled{opacity:.6;cursor:not-allowed}
.cs-btn-secondary{border-color:var(--cs-primary);color:var(--cs-primary);background:var(--cs-surface)}
.cs-btn-secondary:hover{background:var(--cs-primary-tint);border-color:var(--cs-primary-hover);color:var(--cs-primary-hover)}
.cs-btn-primary{border-color:var(--cs-primary);background:var(--cs-primary);color:#FFFFFF}
.cs-btn-primary:hover{background:var(--cs-primary-hover);border-color:var(--cs-primary-hover)}
.cs-btn[data-active="true"]{border-color:var(--cs-primary);background:var(--cs-primary-tint);color:var(--cs-primary)}
.cs-btn-count{
  display:inline-flex;align-items:center;justify-content:center;min-width:17px;height:17px;padding:0 5px;
  border-radius:10px;font-size:10px;font-weight:700;background:#FEF2F2;color:#C81E1E;border:1px solid #FECACA;
}
.cs-btn[data-active="true"] .cs-btn-count{background:var(--cs-primary);color:#FFFFFF;border-color:var(--cs-primary)}
.cs-cache-pill{
  display:inline-flex;align-items:center;gap:5px;
  height:26px;padding:0 9px;border-radius:4px;
  border:1px solid var(--cs-border-light);background:var(--cs-subtle);
  color:var(--cs-muted);font-size:11px;font-weight:500;white-space:nowrap;
}
.cs-cache-dot{width:6px;height:6px;border-radius:50%;background:#0D945D;flex:none}
.cs-cache-dot[data-syncing="true"]{background:var(--cs-primary);animation:cs-pulse 1s ease-in-out infinite}
@keyframes cs-pulse{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes cs-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.cs-spin{display:inline-block;animation:cs-spin .85s linear infinite}
.cs-sync-err{
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:7px 20px;background:#FFFBEB;border-bottom:1px solid #FDE68A;
  color:#92400E;font-size:12px;font-weight:500;flex:none;
}
.cs-sync-err button{
  border:0;background:transparent;color:#92400E;font-weight:700;cursor:pointer;
  padding:2px 6px;border-radius:4px;font-size:13px;line-height:1;
}
.cs-sync-err button:hover{background:#FEF3C7}

/* Compact density overrides */
.cs-cal[data-compact="true"] .cs-lane{min-height:108px}
.cs-cal[data-compact="true"] .cs-lane-rail{padding:10px 12px;gap:6px}
.cs-cal[data-compact="true"] .cs-lane-cell{padding:7px 6px 10px}
.cs-cal[data-compact="true"] .cs-day-body{padding:8px 8px 16px;gap:7px}
.cs-cal[data-compact="true"] .cs-card-head{padding:8px 10px;gap:5px}
.cs-cal[data-compact="true"] .cs-card-title{font-size:13.5px}

/* Sub-toolbar: release jump chips */
.cs-subbar{
  display:flex;align-items:center;gap:8px;padding:8px 20px;
  background:var(--cs-surface);border-bottom:1px solid var(--cs-border);
  overflow-x:auto;scrollbar-width:none;flex:none;
}
.cs-subbar::-webkit-scrollbar{display:none}
.cs-subbar-label{font-size:11.5px;font-weight:600;color:var(--cs-muted);white-space:nowrap;margin-right:2px}
.cs-chip{
  flex:none;display:inline-flex;align-items:center;gap:6px;
  height:26px;padding:0 10px;border-radius:4px;
  border:1px solid var(--cs-border);background:var(--cs-surface);color:var(--cs-ink);
  font:500 12px "Inter",system-ui,sans-serif;cursor:pointer;white-space:nowrap;
  transition:border-color .12s,background .12s;
}
.cs-chip:hover{border-color:var(--cs-primary);background:var(--cs-primary-tint);color:var(--cs-primary)}
.cs-chip[data-selected="true"]{border-color:var(--cs-primary);background:var(--cs-primary-tint);color:var(--cs-primary);font-weight:600}
.cs-chip-date{font-weight:700;color:var(--cs-primary)}
.cs-chip[data-today="true"] .cs-chip-dot{width:7px;height:7px;border-radius:50%;background:var(--cs-success-fg)}
.cs-subbar-count{margin-left:auto;font-size:12px;color:var(--cs-muted);white-space:nowrap;padding-left:10px}

/* Horizontal scrollable calendar grid */
.cs-scroll{flex:1;min-height:0;overflow:auto;position:relative;cursor:grab;user-select:none;background:var(--cs-bg)}
.cs-scroll:active{cursor:grabbing}
.cs-canvas{display:inline-flex;flex-direction:column;min-width:100%;min-height:100%}

.cs-months{display:flex;position:sticky;top:0;z-index:8;background:var(--cs-subtle);border-bottom:1px solid var(--cs-border)}
.cs-month{
  flex:none;height:30px;display:flex;align-items:center;padding:0 12px;
  font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;
  color:var(--cs-muted);border-right:1px solid var(--cs-border);white-space:nowrap;
}

/* Sticky brand rail corner headers (All-Brands Swimlanes mode) */
.cs-rail-corner{
  width:var(--cs-rail-w);flex:none;height:30px;padding:0 14px;
  position:sticky;left:0;z-index:10;
  display:flex;align-items:center;gap:6px;
  background:var(--cs-subtle);border-right:1px solid var(--cs-border);
  font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--cs-muted);
}
.cs-swim-head-row{
  display:flex;position:sticky;top:30px;z-index:7;
  background:var(--cs-surface);border-bottom:1px solid var(--cs-border);
}
.cs-rail-subhead{
  width:var(--cs-rail-w);flex:none;height:36px;padding:0 14px;
  position:sticky;left:0;z-index:10;
  display:flex;align-items:center;justify-content:space-between;
  background:var(--cs-surface);border-right:1px solid var(--cs-border);
  font-size:11.5px;font-weight:600;color:var(--cs-muted);
}
.cs-swim-day-head{
  flex:none;height:36px;padding:0 10px;
  border-right:1px solid var(--cs-border-light);
  display:flex;align-items:center;justify-content:space-between;gap:4px;
  background:var(--cs-surface);transition:width .18s ease;
}
.cs-swim-day-head[data-has-rel="true"]{background:var(--cs-bg);border-right-color:var(--cs-border)}
.cs-swim-day-head[data-weekend="true"]{background:var(--cs-weekend)}
.cs-swim-day-head[data-today="true"]{background:#F4FBF8;box-shadow:inset 0 -2px 0 var(--cs-success-fg)}
.cs-swim-day-head[data-today="true"] .cs-day-num{color:var(--cs-success-fg)}
.cs-swim-day-head[data-active-at="true"]{box-shadow:inset 0 -2px 0 var(--cs-primary)}

/* Swimlane rows */
.cs-lanes{display:flex;flex-direction:column;flex:1}
.cs-lane{
  display:flex;flex:1;min-height:192px;
  border-bottom:1px solid var(--cs-border);
  background:var(--cs-surface);
}
.cs-lane:last-child{border-bottom:0}
.cs-lane-rail{
  width:var(--cs-rail-w);flex:none;
  position:sticky;left:0;z-index:4;
  background:var(--cs-surface);
  border-right:1px solid var(--cs-border);
  border-left:3px solid var(--lane-accent,var(--cs-primary));
  box-shadow:2px 0 8px rgba(15,23,42,.04);
  padding:14px 12px;
  display:flex;flex-direction:column;justify-content:space-between;gap:10px;
  cursor:default;
}
.cs-lane-brand{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:800;letter-spacing:.03em;color:var(--cs-ink)}
.cs-lane-stack{font-size:11px;color:var(--cs-muted);margin-top:3px;word-break:break-all}
.cs-lane-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.cs-lane-count{
  display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:10px;
  font-size:11px;font-weight:600;background:var(--cs-subtle);color:var(--cs-muted);border:1px solid var(--cs-border);
}
.cs-lane-focus{
  border:0;background:transparent;padding:2px 0;color:var(--cs-primary);
  font:600 11.5px "Inter",system-ui,sans-serif;cursor:pointer;
}
.cs-lane-focus:hover{text-decoration:underline}

.cs-lane-cell{
  flex:none;padding:10px 8px 16px;
  display:flex;flex-direction:column;gap:8px;
  border-right:1px solid var(--cs-border-light);
  background:var(--cs-surface);
  transition:width .18s ease;
}
.cs-lane-cell[data-col-rel="true"]{background:var(--cs-bg);border-right-color:var(--cs-border)}
.cs-lane-cell[data-weekend="true"]{background:var(--cs-weekend)}
.cs-lane-cell[data-today="true"]{background:#F4FBF8}
.cs-lane-cell[data-active-at="true"]{box-shadow:inset 0 0 0 2px var(--cs-primary)}

/* Single-brand day columns */
.cs-days{display:flex;flex:1;min-height:480px}
.cs-day{
  flex:none;display:flex;flex-direction:column;
  border-right:1px solid var(--cs-border-light);background:var(--cs-surface);
  transition:width .18s ease;position:relative;
}
.cs-day[data-has-rel="true"]{background:var(--cs-bg);border-right-color:var(--cs-border)}
.cs-day[data-weekend="true"]{background:var(--cs-weekend)}
.cs-day[data-today="true"]{background:#F4FBF8}
.cs-day[data-active-at="true"]{box-shadow:inset 0 0 0 2px var(--cs-primary)}

.cs-day-head{
  height:36px;padding:0 10px;border-bottom:1px solid var(--cs-border);
  display:flex;align-items:center;justify-content:space-between;gap:4px;
  background:var(--cs-surface);position:sticky;top:30px;z-index:5;
}
.cs-day[data-today="true"] .cs-day-head{border-bottom:2px solid var(--cs-success-fg)}
.cs-day-num{font-size:13px;font-weight:700;color:var(--cs-ink);font-variant-numeric:tabular-nums}
.cs-day-wd{font-size:11px;font-weight:500;color:var(--cs-muted)}
.cs-day[data-today="true"] .cs-day-num{color:var(--cs-success-fg)}
.cs-today-badge{
  font-size:10px;font-weight:700;padding:1px 6px;border-radius:10px;
  background:var(--cs-success-bg);color:var(--cs-success-fg);border:1px solid var(--cs-success-bd);
}

.cs-day-body{padding:12px 10px 24px;display:flex;flex-direction:column;gap:10px;flex:1}

/* Release event card — Venus style (white surface, 6px radius, 1px #DDE3EE border, brand accent on left) */
.cs-card{
  border:1px solid var(--cs-border);
  border-left:3px solid var(--card-accent,var(--cs-primary));
  border-radius:6px;
  background:var(--cs-surface);
  box-shadow:0 1px 3px rgba(16,24,40,.06);
  overflow:hidden;
  cursor:default;
  user-select:text;
  transition:border-color .14s,box-shadow .14s;
}
.cs-card:hover{border-color:#B7B0F2;border-left-color:var(--card-accent,var(--cs-primary));box-shadow:0 4px 12px rgba(108,92,231,.09)}
.cs-card[data-open="true"]{border-color:var(--cs-primary);border-left-color:var(--card-accent,var(--cs-primary));box-shadow:0 6px 18px rgba(108,92,231,.12)}

.cs-card-head{padding:12px 14px;cursor:pointer;display:flex;flex-direction:column;gap:7px;background:var(--cs-surface)}
.cs-card-head:hover{background:#FAF9FF}
.cs-card[data-open="true"] .cs-card-head{background:var(--cs-primary-tint);border-bottom:1px solid var(--cs-border)}

.cs-thumb{width:100%;height:96px;object-fit:cover;border-radius:4px;border:1px solid var(--cs-border)}
.cs-card-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--cs-muted)}
.cs-card-meta-left{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap}
.cs-brand-pill{
  display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border-radius:4px;
  font-size:10px;font-weight:800;letter-spacing:.04em;
  background:var(--cs-subtle);color:var(--cs-ink);border:1px solid var(--cs-border);
}
.cs-status-pill{
  display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:12px;
  font-size:11px;font-weight:600;background:var(--cs-success-bg);color:var(--cs-success-fg);border:1px solid var(--cs-success-bd);
}
.cs-card-title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.cs-card-title{margin:0;font-size:14.5px;font-weight:700;color:var(--cs-ink);line-height:1.3}
.cs-card[data-open="true"] .cs-card-title{color:var(--cs-primary)}
.cs-toggle{font-size:11.5px;font-weight:600;color:var(--cs-primary);flex:none;white-space:nowrap}
.cs-card-desc{margin:0;font-size:12px;color:var(--cs-muted);line-height:1.45}

.cs-pills{display:flex;flex-wrap:wrap;gap:5px}
.cs-tag{
  display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:4px;
  font-size:11px;font-weight:600;background:var(--cs-subtle);color:var(--cs-muted);border:1px solid var(--cs-border);
}
.cs-tag[data-kind="added"]{background:var(--cs-success-bg);color:var(--cs-success-fg);border-color:var(--cs-success-bd)}
.cs-tag[data-kind="updated"]{background:var(--cs-primary-tint);color:var(--cs-primary);border-color:var(--cs-primary-border)}

/* Expanded body */
.cs-expand{padding:14px;display:flex;flex-direction:column;gap:14px;background:var(--cs-surface)}
.cs-sec-head{font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--cs-muted);margin:0 0 7px}

.cs-diff-list{display:flex;flex-direction:column;gap:7px}
.cs-diff-row{padding:8px 10px;border-radius:4px;border:1px solid var(--cs-border);background:var(--cs-bg);display:flex;flex-direction:column;gap:4px}
.cs-diff-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;font-weight:600;color:var(--cs-ink)}
.cs-diff-vals{display:flex;flex-direction:column;gap:2px;font-size:12px}
.cs-before{color:var(--cs-danger-fg);text-decoration:line-through;opacity:.85}
.cs-after{color:var(--cs-success-fg);font-weight:600}
.cs-mini-img{width:100%;height:76px;object-fit:cover;border-radius:4px;margin-top:4px;border:1px solid var(--cs-border)}

/* Venus-style entries table inside expanded card */
.cs-table{width:100%;border-collapse:collapse;border:1px solid var(--cs-border);border-radius:4px;overflow:hidden;font-size:12px}
.cs-table th{text-align:left;padding:6px 8px;background:var(--cs-subtle);color:var(--cs-muted);font-size:11px;font-weight:600;border-bottom:1px solid var(--cs-border)}
.cs-table td{padding:6px 8px;border-bottom:1px solid var(--cs-border-light);vertical-align:middle}
.cs-table tr:last-child td{border-bottom:0}
.cs-td-title{font-weight:600;color:var(--cs-ink);max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cs-td-ct{color:var(--cs-muted);font-size:11px}
.cs-locs{display:inline-flex;gap:4px;flex-wrap:wrap}
.cs-loc-link{
  display:inline-flex;align-items:center;height:20px;padding:0 6px;border-radius:4px;
  font-size:10.5px;font-weight:600;background:var(--cs-subtle);border:1px solid var(--cs-border);
  color:var(--cs-ink);text-decoration:none;
}
.cs-loc-link:hover{border-color:var(--cs-primary);color:var(--cs-primary);background:var(--cs-primary-tint)}

.cs-assets{display:flex;flex-wrap:wrap;gap:6px}
.cs-asset{
  display:inline-flex;align-items:center;gap:6px;padding:3px 8px 3px 3px;
  border-radius:4px;border:1px solid var(--cs-border);background:var(--cs-subtle);
  color:var(--cs-ink);font-size:11.5px;text-decoration:none;max-width:100%;
}
.cs-asset:hover{border-color:var(--cs-primary);color:var(--cs-primary)}
.cs-asset img{width:26px;height:26px;object-fit:cover;border-radius:3px;border:1px solid var(--cs-border);flex:none}
.cs-asset span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

.cs-card-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--cs-border-light)}

/* Release Readiness & Conflict Guardrails (Venus badges & audit list) */
.cs-ready-pill{
  display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border-radius:12px;
  font-size:10.5px;font-weight:700;white-space:nowrap;border:1px solid transparent;
}
.cs-ready-pill[data-status="ready"]{background:var(--cs-success-bg);color:var(--cs-success-fg);border-color:var(--cs-success-bd)}
.cs-ready-pill[data-status="warnings"]{background:#FFFBEB;color:#B45309;border-color:#FDE68A}
.cs-ready-pill[data-status="blocked"]{background:var(--cs-danger-bg);color:var(--cs-danger-fg);border-color:#FECACA}

.cs-chip-alert{
  flex:none;display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;border-radius:4px;
  border:1px solid #FECACA;background:var(--cs-danger-bg);color:var(--cs-danger-fg);
  font:700 11.5px "Inter",system-ui,sans-serif;cursor:pointer;white-space:nowrap;
}
.cs-chip-alert:hover{background:#FEE2E2;border-color:#F87171}

.cs-audit-list{display:flex;flex-direction:column;gap:6px}
.cs-audit-item{
  padding:8px 10px;border-radius:4px;border:1px solid var(--cs-border);border-left:3px solid #D97706;
  background:#FFFDF5;display:flex;flex-direction:column;gap:4px;
}
.cs-audit-item[data-sev="fail"]{border-color:#FECACA;border-left-color:var(--cs-danger-fg);background:#FFF8F8}
.cs-audit-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:12px;font-weight:700;color:var(--cs-ink)}
.cs-audit-tags{display:inline-flex;align-items:center;gap:4px}
.cs-audit-cat{
  display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:3px;
  font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;
  background:var(--cs-subtle);color:var(--cs-muted);border:1px solid var(--cs-border);
}
.cs-audit-item[data-sev="fail"] .cs-audit-cat{background:#FEE2E2;color:var(--cs-danger-fg);border-color:#FECACA}
.cs-audit-detail{font-size:11.5px;color:#475569;line-height:1.45}
.cs-audit-fix{
  align-self:flex-start;display:inline-flex;align-items:center;gap:4px;margin-top:2px;
  font-size:11px;font-weight:600;color:var(--cs-primary);text-decoration:none;
}
.cs-audit-fix:hover{text-decoration:underline}
.cs-audit-ok{
  padding:7px 10px;border-radius:4px;border:1px solid var(--cs-success-bd);
  background:var(--cs-success-bg);color:var(--cs-success-fg);font-size:11.5px;font-weight:600;
}
`;

const CATEGORY_LABEL: Record<ReadinessCategory, string> = {
  workflow: "Workflow",
  "brand-check": "Brand Check",
  media: "Media",
  conflict: "Overlap",
};

export function ReleaseCalendar({
  baseData,
  baseDataByBrand,
  brands,
  defaultBrandScope,
  initialShowGuardrails = false,
  releases,
  initialLocale = "en",
  stackKey,
  appHost = "eu-app.contentstack.com",
  environment = "preview",
  fetchedAt,
  cached = false,
  syncError = null,
  onDismissSyncError,
  activeAtMs = null,
  refreshing = false,
  onRefresh,
  onPreviewDate,
  onCompareRelease,
  onOpenRadar,
  onClose,
  storefrontOrigin = "http://localhost:3002",
}: Props) {
  const brandList = useMemo<readonly BrandMeta[]>(
    () => (brands && brands.length > 0 ? brands : DEFAULT_BRANDS),
    [brands],
  );
  const brandById = useMemo(() => {
    const m = new Map<BrandId, BrandMeta>();
    for (const b of brandList) m.set(b.id, b);
    return m;
  }, [brandList]);

  const hasMultiBrand = useMemo(() => {
    if (brandList.length <= 1) return false;
    const seen = new Set(releases.map((r) => r.brand ?? "summit"));
    return seen.size > 1;
  }, [brandList, releases]);

  const [brandScope, setBrandScope] = useState<BrandScope>(() => {
    if (defaultBrandScope) return defaultBrandScope;
    return hasMultiBrand ? "all" : "summit";
  });
  const [ageTickMs, setAgeTickMs] = useState<number | null>(null);
  useEffect(() => {
    setAgeTickMs(Date.now());
    const id = window.setInterval(() => setAgeTickMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [fetchedAt]);

  // If multi-brand data arrives asynchronously (e.g. from TimeTravel modal), default to "all" when requested
  const syncedDefaultRef = useRef(false);
  useEffect(() => {
    if (hasMultiBrand && !syncedDefaultRef.current && defaultBrandScope === "all") {
      syncedDefaultRef.current = true;
      setBrandScope("all");
    }
  }, [hasMultiBrand, defaultBrandScope]);

  const effectiveScope: BrandScope = hasMultiBrand ? brandScope : "summit";
  const showSwimlanes = hasMultiBrand && effectiveScope === "all";

  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showGuardrails, setShowGuardrails] = useState(initialShowGuardrails);
  const [compact, setCompact] = useState(false);
  const [pdfModal, setPdfModal] = useState<{ url: string; title: string; subtitle: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dayRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragState = useRef<{ active: boolean; startX: number; scrollLeft: number }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
  });

  const allSummaries = useMemo(
    () => computeMultiBrandDiffs(baseData, releases, locale, baseDataByBrand),
    [baseData, releases, locale, baseDataByBrand],
  );

  const audits = useMemo(() => auditReleases(releases), [releases]);

  const visibleSummaries = useMemo(() => {
    if (effectiveScope === "all") return allSummaries;
    return allSummaries.filter((s) => (s.release.brand ?? "summit") === effectiveScope);
  }, [allSummaries, effectiveScope]);

  const summitSummaries = useMemo(
    () => allSummaries.filter((s) => (s.release.brand ?? "summit") === "summit"),
    [allSummaries],
  );

  const { days, months, todayKey, activeDayKey } = useMemo(() => {
    const nowStart = utcDayStartMs(Date.now());
    const tKey = utcDayKey(nowStart);
    const aKey = activeAtMs ? utcDayKey(activeAtMs) : null;

    const minRel = visibleSummaries.reduce((m, s) => Math.min(m, utcDayStartMs(s.release.scheduledMs)), nowStart);
    const maxRel = visibleSummaries.reduce(
      (m, s) => Math.max(m, utcDayStartMs(s.release.scheduledMs)),
      nowStart + 14 * 864e5,
    );

    const startMs = Math.min(nowStart, minRel) - 2 * 864e5;
    const endMs = maxRel + 5 * 864e5;

    const byDay = new Map<string, ReleaseDiffSummary[]>();
    for (const s of visibleSummaries) {
      const k = utcDayKey(s.release.scheduledMs);
      const list = byDay.get(k) ?? [];
      list.push(s);
      byDay.set(k, list);
    }

    const wdFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
    const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

    const cells: DayCell[] = [];
    for (let ms = startMs; ms <= endMs; ms += 864e5) {
      const d = new Date(ms);
      const key = utcDayKey(ms);
      const dow = d.getUTCDay();
      cells.push({
        key,
        date: d,
        ms,
        dayNum: d.getUTCDate(),
        weekday: wdFmt.format(d),
        isWeekend: dow === 0 || dow === 6,
        isToday: key === tKey,
        monthKey: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
        monthLabel: monthFmt.format(d),
        releases: byDay.get(key) ?? [],
      });
    }

    const monthList: Array<{ key: string; label: string; dayKeys: string[] }> = [];
    for (const c of cells) {
      const last = monthList[monthList.length - 1];
      if (last && last.key === c.monthKey) last.dayKeys.push(c.key);
      else monthList.push({ key: c.monthKey, label: c.monthLabel, dayKeys: [c.key] });
    }

    return { days: cells, months: monthList, todayKey: tKey, activeDayKey: aKey };
  }, [visibleSummaries, activeAtMs]);

  const widthOfDay = useCallback(
    (c: DayCell) => {
      if (c.releases.length === 0) {
        if (c.isToday) return compact ? 64 : 74;
        if (compact) return showSwimlanes ? 34 : 44;
        return showSwimlanes ? 44 : 54;
      }
      const anyExpanded = c.releases.some((r) => expanded[r.release.uid]);
      return anyExpanded ? 448 : compact ? 246 : 300;
    },
    [expanded, showSwimlanes, compact],
  );

  const scrollToDay = useCallback((dayKey: string) => {
    const el = dayRefs.current[dayKey];
    if (el) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, []);

  useEffect(() => {
    const target = visibleSummaries[0] ? utcDayKey(visibleSummaries[0].release.scheduledMs) : todayKey;
    const id = window.setTimeout(() => scrollToDay(target), 60);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveScope]);

  const toggleRelease = useCallback((uid: string) => {
    setExpanded((prev) => ({ ...prev, [uid]: !prev[uid] }));
  }, []);

  const allExpanded = visibleSummaries.length > 0 && visibleSummaries.every((s) => expanded[s.release.uid]);
  const toggleAll = useCallback(() => {
    const next = !allExpanded;
    const map: Record<string, boolean> = {};
    for (const s of visibleSummaries) map[s.release.uid] = next;
    setExpanded(map);
  }, [allExpanded, visibleSummaries]);

  const totalItems = useMemo(
    () => visibleSummaries.reduce((sum, s) => sum + s.release.itemCount, 0),
    [visibleSummaries],
  );

  const activeBrandCount = useMemo(() => {
    return new Set(visibleSummaries.map((s) => s.release.brand ?? "summit")).size;
  }, [visibleSummaries]);

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest(".cs-card, .cs-lane-rail, button, a")) return;
    const sc = scrollRef.current;
    if (!sc) return;
    dragState.current = { active: true, startX: e.clientX, scrollLeft: sc.scrollLeft };
  };
  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState.current.active || !scrollRef.current) return;
    scrollRef.current.scrollLeft = dragState.current.scrollLeft - (e.clientX - dragState.current.startX);
  };
  const endDrag = () => {
    dragState.current.active = false;
  };

  const openReleasePdf = useCallback(
    (release: TimelineRelease, brandId: BrandId) => {
      const qs = new URLSearchParams({
        brand: brandId,
        locale,
        releaseUid: release.uid,
        afterAt: release.scheduledAt,
      });
      const bLabel = brandById.get(brandId)?.label ?? brandId.toUpperCase();
      setPdfModal({
        url: `${storefrontOrigin}/api/signoff-pdf?${qs.toString()}`,
        title: `${bLabel} · ${release.name}`,
        subtitle: `Today → ${release.name} (${fmtShortDay(release.scheduledMs)} · ${locale.toUpperCase()})`,
      });
    },
    [locale, storefrontOrigin, brandById],
  );

  const renderReleaseCard = (summary: ReleaseDiffSummary) => {
    const { release, changes, entries, previewImageUrl } = summary;
    const brandId: BrandId = release.brand ?? "summit";
    const brandMeta = brandById.get(brandId);
    const isSummit = brandId === "summit";
    const accent = brandMeta?.accent ?? "#6C5CE7";
    const effectiveStackKey = release.stackKey || brandMeta?.stackKey || stackKey;
    const isOpen = Boolean(expanded[release.uid]);
    const audit = audits[release.uid];
    const csReleaseUrl = effectiveStackKey
      ? `https://${appHost}/#!/stack/${effectiveStackKey}/releases/list?branch=main&page=1&page_size=30&release_uid=${release.uid}`
      : null;
    const timeTravelUrl = `${storefrontOrigin}/${locale}?at=${encodeURIComponent(release.scheduledAt)}`;
    const externalStorefrontUrl = brandMeta ? `${brandMeta.storefrontUrl}/${locale}` : null;

    return (
      <article
        key={release.uid}
        className="cs-card"
        data-open={isOpen ? "true" : "false"}
        style={{ "--card-accent": accent } as CSSProperties}
      >
        <div
          className="cs-card-head"
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onClick={() => toggleRelease(release.uid)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleRelease(release.uid);
            }
          }}
        >
          {!compact && previewImageUrl && <img className="cs-thumb" src={previewImageUrl} alt={release.name} />}
          <div className="cs-card-meta">
            <span className="cs-card-meta-left">
              {showSwimlanes && brandMeta && (
                <span className="cs-brand-pill">
                  <span className="cs-brand-dot" style={{ background: accent }} />
                  {brandMeta.label}
                </span>
              )}
              <span className="cs-status-pill">✓ {fmtTimeUtc(release.scheduledAt)}</span>
              {showGuardrails && audit && (
                <span
                  className="cs-ready-pill"
                  data-status={audit.status}
                  title={
                    audit.status === "blocked"
                      ? `${audit.blockers} release blocker(s) and ${audit.warnings} warning(s)`
                      : audit.status === "warnings"
                        ? `${audit.warnings} advisory warning(s)`
                        : "All deterministic release guardrails passed"
                  }
                >
                  {audit.status === "blocked"
                    ? `⛔ ${audit.blockers} Blocker${audit.blockers === 1 ? "" : "s"}`
                    : audit.status === "warnings"
                      ? `⚠ ${audit.warnings} Warn`
                      : "✓ Ready"}
                </span>
              )}
            </span>
            <span>{release.itemCount} items</span>
          </div>
          <div className="cs-card-title-row">
            <h2 className="cs-card-title">{release.name}</h2>
            <span className="cs-toggle">{isOpen ? "▾ Hide" : "▸ Inspect"}</span>
          </div>
          {!compact && release.description && <p className="cs-card-desc">{release.description}</p>}
          <div className="cs-pills">
            {changes.map((c, idx) => (
              <span key={`${c.area}-${idx}`} className="cs-tag" data-kind={c.kind}>
                {c.kind === "added" ? "+ " : ""}
                {c.area}
              </span>
            ))}
            {(release.assets?.length ?? 0) > 0 && (
              <span className="cs-tag">
                {release.assets!.length} Asset{release.assets!.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>

        {isOpen && (
          <div className="cs-expand">
            {showGuardrails && audit && (
              <div>
                <div className="cs-sec-head">
                  Readiness &amp; Conflict Guardrails (
                  {audit.status === "blocked"
                    ? `${audit.blockers} Blocker${audit.blockers === 1 ? "" : "s"}${audit.warnings ? ` · ${audit.warnings} Warn` : ""}`
                    : audit.status === "warnings"
                      ? `${audit.warnings} Advisory Warning${audit.warnings === 1 ? "" : "s"}`
                      : "All Checks Passed"}
                  )
                </div>
                {audit.findings.length > 0 ? (
                  <div className="cs-audit-list">
                    {audit.findings.map((f) => {
                      const fixHref =
                        effectiveStackKey && f.entryUid && f.contentType && f.locale
                          ? `https://${appHost}/#!/stack/${effectiveStackKey}/content-type/${f.contentType}/${f.locale}/entry/${f.entryUid}/edit?branch=main`
                          : null;
                      return (
                        <div key={f.id} className="cs-audit-item" data-sev={f.severity}>
                          <div className="cs-audit-head">
                            <span>
                              {f.severity === "fail" ? "⛔ " : "⚠ "}
                              {f.title}
                            </span>
                            <span className="cs-audit-tags">
                              <span className="cs-audit-cat">{CATEGORY_LABEL[f.category]}</span>
                              {f.locale && <span className="cs-audit-cat">{f.locale.slice(0, 2).toUpperCase()}</span>}
                            </span>
                          </div>
                          <div className="cs-audit-detail">{f.detail}</div>
                          {fixHref && f.category !== "conflict" && (
                            <a
                              href={fixHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="cs-audit-fix"
                            >
                              Fix in Contentstack ({f.locale?.slice(0, 2).toUpperCase()}) ↗
                            </a>
                          )}
                        </div>
                      );
                    })}
                    {audit.passed > 0 && (
                      <div className="cs-audit-ok">
                        ✓ {audit.passed} other deterministic check{audit.passed === 1 ? "" : "s"} passed (0 AI credits)
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="cs-audit-ok">
                    ✓ Ready for publish — workflow, brand voice, media &amp; overlap checks passed
                  </div>
                )}
              </div>
            )}

            {changes.length > 0 && (
              <div>
                <div className="cs-sec-head">Changes ({locale.toUpperCase()})</div>
                <div className="cs-diff-list">
                  {changes.map((c, idx) => (
                    <div key={`${c.area}-${c.uid ?? idx}-${idx}`} className="cs-diff-row">
                      <div className="cs-diff-head">
                        <span>{c.label}</span>
                        <span className="cs-tag" data-kind={c.kind}>
                          {c.area}
                        </span>
                      </div>
                      <div className="cs-diff-vals">
                        {c.before && <span className="cs-before">{c.before}</span>}
                        {c.after && <span className="cs-after">→ {c.after}</span>}
                      </div>
                      {c.imageUrl && <img className="cs-mini-img" src={c.imageUrl} alt={c.label} />}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="cs-sec-head">Release Items ({entries.length})</div>
              <table className="cs-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Versions</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((ent) => (
                    <tr key={`${ent.contentType}:${ent.uid}`}>
                      <td className="cs-td-title" title={ent.title}>
                        {ent.title}
                      </td>
                      <td className="cs-td-ct">{ent.contentType}</td>
                      <td>
                        <span className="cs-locs">
                          {ent.locales.map((l) => {
                            const editHref = effectiveStackKey
                              ? `https://${appHost}/#!/stack/${effectiveStackKey}/content-type/${ent.contentType}/${l.locale}/entry/${ent.uid}/edit?branch=main`
                              : undefined;
                            const label = `${l.locale.slice(0, 2).toUpperCase()} v${l.version}`;
                            return editHref ? (
                              <a
                                key={l.locale}
                                href={editHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cs-loc-link"
                                title={`Edit ${ent.title} (${l.locale}) in Contentstack`}
                              >
                                {label}
                              </a>
                            ) : (
                              <span key={l.locale} className="cs-loc-link">
                                {label}
                              </span>
                            );
                          })}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(release.assets?.length ?? 0) > 0 && (
              <div>
                <div className="cs-sec-head">Assets ({release.assets!.length})</div>
                <div className="cs-assets">
                  {release.assets!.map((a) => (
                    <a
                      key={a.uid}
                      href={a.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cs-asset"
                      title={a.filename}
                    >
                      {a.url && <img src={a.url} alt={a.filename} />}
                      <span>{a.filename}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="cs-card-foot">
              {isSummit ? (
                onPreviewDate ? (
                  <button
                    type="button"
                    className="cs-btn cs-btn-primary"
                    onClick={() => onPreviewDate(release.scheduledMs)}
                  >
                    Preview Date
                  </button>
                ) : (
                  <a
                    href={timeTravelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cs-btn cs-btn-primary"
                  >
                    Preview in Storefront ↗
                  </a>
                )
              ) : (
                externalStorefrontUrl && (
                  <a
                    href={externalStorefrontUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cs-btn cs-btn-primary"
                  >
                    Open {brandMeta?.label} Storefront ↗
                  </a>
                )
              )}
              {onCompareRelease && (
                <button
                  type="button"
                  className="cs-btn cs-btn-secondary"
                  onClick={() => onCompareRelease(release.scheduledMs, brandId)}
                >
                  Compare vs Today
                </button>
              )}
              <button
                type="button"
                className="cs-btn"
                onClick={() => openReleasePdf(release, brandId)}
                title="Preview and download executive A4 Campaign Sign-Off Pack PDF"
              >
                Sign-Off PDF
              </button>
              {csReleaseUrl && (
                <a
                  href={csReleaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cs-btn cs-btn-secondary"
                >
                  Open Release ↗
                </a>
              )}
            </div>
          </div>
        )}
      </article>
    );
  };

  const crumbStackLabel =
    showSwimlanes
      ? `Launchpad EMEA (${brandList.length} stacks)`
      : (brandById.get(effectiveScope as BrandId)?.stackName ?? "summit-experience");

  const blockedCount = useMemo(
    () => visibleSummaries.filter((s) => audits[s.release.uid]?.status === "blocked").length,
    [visibleSummaries, audits],
  );

  return (
    <div className="cs-cal" data-compact={compact ? "true" : "false"}>
      <style>{CSS}</style>

      <header className="cs-top">
        <div className="cs-title-group">
          <h1 className="cs-h1">Release Calendar</h1>
          <span className="cs-crumb">
            <span>{crumbStackLabel}</span>
            <span>›</span>
            <span>main</span>
            <span className="cs-env-tag">{environment}</span>
          </span>
        </div>

        <div className="cs-toolbar">
          {hasMultiBrand && (
            <div className="cs-seg" role="group" aria-label="Brand scope">
              <button
                type="button"
                data-active={effectiveScope === "all" ? "true" : "false"}
                onClick={() => setBrandScope("all")}
              >
                All Brands
              </button>
              {brandList.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  data-active={effectiveScope === b.id ? "true" : "false"}
                  onClick={() => setBrandScope(b.id)}
                >
                  <span className="cs-brand-dot" style={{ background: b.accent }} />
                  {b.label}
                </button>
              ))}
            </div>
          )}

          <div className="cs-seg" data-upper="true" role="group" aria-label="Language">
            {LOCALES.map((loc) => (
              <button
                key={loc}
                type="button"
                data-active={locale === loc ? "true" : "false"}
                onClick={() => setLocale(loc)}
              >
                {loc}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="cs-btn"
            aria-pressed={compact}
            data-active={compact ? "true" : "false"}
            onClick={() => setCompact((v) => !v)}
            title="Toggle compact card layout (hides thumbnails and descriptions)"
          >
            {compact ? "Detailed View" : "Compact View"}
          </button>
          <button
            type="button"
            className="cs-btn"
            aria-pressed={showGuardrails}
            data-active={showGuardrails ? "true" : "false"}
            onClick={() => setShowGuardrails((v) => !v)}
            title="Show or hide release readiness blockers, Brand Check findings, and overlap warnings"
          >
            <span>{showGuardrails ? "Hide Guardrails" : "Guardrails"}</span>
            {blockedCount > 0 && <span className="cs-btn-count">{blockedCount}</span>}
          </button>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={toggleAll}>
            {allExpanded ? "Collapse All" : "Expand All"}
          </button>
          {onOpenRadar && (
            <button
              type="button"
              className="cs-btn cs-btn-secondary"
              onClick={() => {
                const targetBrand: BrandId = effectiveScope === "all" ? "summit" : effectiveScope;
                onOpenRadar(targetBrand, locale);
              }}
              title="Open Cross-Brand × Locale Parity & Drift Radar with live thermal site heatmap"
            >
              Parity Heatmap
            </button>
          )}
          {onCompareRelease && (
            <button
              type="button"
              className="cs-btn cs-btn-primary"
              onClick={() => {
                const targetBrand: BrandId = effectiveScope === "all" ? "summit" : effectiveScope;
                const firstForBrand =
                  visibleSummaries.find((s) => (s.release.brand ?? "summit") === targetBrand) ??
                  summitSummaries[0];
                onCompareRelease(firstForBrand?.release.scheduledMs ?? null, targetBrand);
              }}
            >
              Compare Website
            </button>
          )}
          {onRefresh && (
            <>
              {fetchedAt && (
                <span
                  className="cs-cache-pill"
                  title={ageTickMs ? `Last synced from Contentstack CMA: ${new Date(fetchedAt).toLocaleString()}` : "Loaded from local cache"}
                >
                  <span className="cs-cache-dot" data-syncing={refreshing ? "true" : "false"} />
                  <span>
                    {refreshing
                      ? "Syncing…"
                      : ageTickMs
                        ? `${cached ? "Cached" : "Synced"} · ${fmtRelativeAge(fetchedAt, ageTickMs)}`
                        : cached
                          ? "Cached"
                          : "Synced"}
                  </span>
                </span>
              )}
              <button
                type="button"
                className="cs-btn"
                onClick={onRefresh}
                disabled={refreshing}
                title="Sync latest scheduled releases from Contentstack CMA"
              >
                <span className={refreshing ? "cs-spin" : undefined}>↻</span>
                <span>{refreshing ? "Syncing…" : "Sync"}</span>
              </button>
            </>
          )}
          {onClose && (
            <button type="button" className="cs-btn" onClick={onClose} aria-label="Close Release Calendar">
              ✕ Close
            </button>
          )}
        </div>
      </header>

      {syncError && (
        <div className="cs-sync-err" role="status">
          <span>⚠ {syncError}</span>
          {onDismissSyncError && (
            <button type="button" onClick={onDismissSyncError} aria-label="Dismiss sync notice">
              ×
            </button>
          )}
        </div>
      )}

      <nav className="cs-subbar" aria-label="Scheduled releases">
        <span className="cs-subbar-label">Releases:</span>
        <button type="button" className="cs-chip" data-today="true" onClick={() => scrollToDay(todayKey)}>
          <span className="cs-chip-dot" />
          <span>Today</span>
        </button>
        {visibleSummaries.map((s) => {
          const dk = utcDayKey(s.release.scheduledMs);
          const isSel = Boolean(expanded[s.release.uid]);
          const bMeta = brandById.get(s.release.brand ?? "summit");
          return (
            <button
              key={s.release.uid}
              type="button"
              className="cs-chip"
              data-selected={isSel ? "true" : "false"}
              onClick={() => {
                setExpanded((prev) => ({ ...prev, [s.release.uid]: true }));
                setTimeout(() => scrollToDay(dk), 40);
              }}
            >
              {showSwimlanes && bMeta && (
                <span className="cs-brand-dot" style={{ background: bMeta.accent }} />
              )}
              <span className="cs-chip-date">{fmtShortDay(s.release.scheduledMs)}</span>
              <span>{s.release.name}</span>
            </button>
          );
        })}
        {showGuardrails && (() => {
          const blockedList = visibleSummaries.filter((s) => audits[s.release.uid]?.status === "blocked");
          if (blockedList.length === 0) return null;
          const firstBlocked = blockedList[0];
          return (
            <button
              type="button"
              className="cs-chip-alert"
              title="Jump to blocked release with readiness findings"
              onClick={() => {
                setExpanded((prev) => ({ ...prev, [firstBlocked.release.uid]: true }));
                setTimeout(() => scrollToDay(utcDayKey(firstBlocked.release.scheduledMs)), 40);
              }}
            >
              <span>⛔ {blockedList.length} Blocked</span>
            </button>
          );
        })()}
        <span className="cs-subbar-count">
          {visibleSummaries.length} scheduled
          {showSwimlanes ? ` · ${activeBrandCount} brands` : ""}
          {" · "}
          {totalItems} records
        </span>
      </nav>

      <div
        ref={scrollRef}
        className="cs-scroll"
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
      >
        <div className="cs-canvas">
          <div className="cs-months">
            {showSwimlanes && <div className="cs-rail-corner">Brands</div>}
            {months.map((m) => {
              const w = m.dayKeys.reduce((acc, dk) => {
                const cell = days.find((d) => d.key === dk);
                return acc + (cell ? widthOfDay(cell) : 44);
              }, 0);
              return (
                <div key={m.key} className="cs-month" style={{ width: w }}>
                  {m.label}
                </div>
              );
            })}
          </div>

          {showSwimlanes ? (
            <>
              <div className="cs-swim-head-row">
                <div className="cs-rail-subhead">
                  <span>{brandList.length} stacks</span>
                  <span>main</span>
                </div>
                {days.map((day) => {
                  const colW = widthOfDay(day);
                  return (
                    <div
                      key={day.key}
                      ref={(el) => {
                        dayRefs.current[day.key] = el;
                      }}
                      className="cs-swim-day-head"
                      data-has-rel={day.releases.length > 0 ? "true" : "false"}
                      data-weekend={day.isWeekend ? "true" : "false"}
                      data-today={day.isToday ? "true" : "false"}
                      data-active-at={activeDayKey === day.key ? "true" : "false"}
                      style={{ width: colW }}
                    >
                      <span className="cs-day-num">{day.dayNum}</span>
                      {day.isToday ? (
                        <span className="cs-today-badge">Today</span>
                      ) : (
                        <span className="cs-day-wd">{day.weekday}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="cs-lanes">
                {brandList.map((brand) => {
                  const brandReleaseCount = visibleSummaries.filter(
                    (s) => (s.release.brand ?? "summit") === brand.id,
                  ).length;

                  return (
                    <div
                      key={brand.id}
                      className="cs-lane"
                      style={{ "--lane-accent": brand.accent } as CSSProperties}
                    >
                      <div className="cs-lane-rail">
                        <div>
                          <div className="cs-lane-brand">
                            <span className="cs-brand-dot" style={{ background: brand.accent }} />
                            <span>{brand.label}</span>
                          </div>
                          <div className="cs-lane-stack">{brand.stackName}</div>
                        </div>
                        <div className="cs-lane-meta">
                          <span className="cs-lane-count">
                            {brandReleaseCount} {brandReleaseCount === 1 ? "release" : "releases"}
                          </span>
                          <button
                            type="button"
                            className="cs-lane-focus"
                            onClick={() => setBrandScope(brand.id)}
                          >
                            Focus →
                          </button>
                        </div>
                      </div>

                      {days.map((day) => {
                        const colW = widthOfDay(day);
                        const laneReleases = day.releases.filter(
                          (s) => (s.release.brand ?? "summit") === brand.id,
                        );
                        return (
                          <div
                            key={`${brand.id}-${day.key}`}
                            className="cs-lane-cell"
                            data-col-rel={day.releases.length > 0 ? "true" : "false"}
                            data-weekend={day.isWeekend ? "true" : "false"}
                            data-today={day.isToday ? "true" : "false"}
                            data-active-at={activeDayKey === day.key ? "true" : "false"}
                            style={{ width: colW }}
                          >
                            {laneReleases.map((summary) => renderReleaseCard(summary))}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="cs-days">
              {days.map((day) => {
                const colW = widthOfDay(day);
                return (
                  <div
                    key={day.key}
                    ref={(el) => {
                      dayRefs.current[day.key] = el;
                    }}
                    className="cs-day"
                    data-has-rel={day.releases.length > 0 ? "true" : "false"}
                    data-weekend={day.isWeekend ? "true" : "false"}
                    data-today={day.isToday ? "true" : "false"}
                    data-active-at={activeDayKey === day.key ? "true" : "false"}
                    style={{ width: colW }}
                  >
                    <div className="cs-day-head">
                      <span className="cs-day-num">{day.dayNum}</span>
                      {day.isToday ? (
                        <span className="cs-today-badge">Today</span>
                      ) : (
                        <span className="cs-day-wd">{day.weekday}</span>
                      )}
                    </div>

                    <div className="cs-day-body">
                      {day.releases.map((summary) => renderReleaseCard(summary))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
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
