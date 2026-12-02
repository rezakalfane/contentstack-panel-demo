"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { CS_LOCALE, isLocale, type Locale, type StorefrontData } from "@storefront/core";
import { ReleaseCalendar } from "@/components/ReleaseCalendar";
import { ReleaseCompare } from "@/components/ReleaseCompare";
import {
  applyTimelineReleases,
  collectReleaseImageUrls,
  type BrandId,
  type BucketType,
  type EntryChangeMeta,
  type TimelineApiResponse,
  type TimelineRelease,
} from "@/lib/timeline-types";

const STORAGE_KEY = "summit-time-travel-at-ms";
const PLAY_DURATION_MS = 4500;

type TimeTravelContextValue = {
  enabled: boolean;
  loading: boolean;
  releases: TimelineRelease[];
  /** Selected timestamp in ms, or null when viewing Live Now. */
  atMs: number | null;
  isFuture: boolean;
  showDiff: boolean;
  data: StorefrontData;
  activeReleases: TimelineRelease[];
  changeOf: (locale: Locale, ct: BucketType, slugOrUid?: string) => EntryChangeMeta | undefined;
  jumpTo: (ms: number | null) => void;
};

const TimeTravelContext = createContext<TimeTravelContextValue | null>(null);

export function useTimeTravel(fallbackData?: StorefrontData): TimeTravelContextValue {
  const ctx = useContext(TimeTravelContext);
  if (ctx) return ctx;
  return {
    enabled: false,
    loading: false,
    releases: [],
    atMs: null,
    isFuture: false,
    showDiff: false,
    data: fallbackData!,
    activeReleases: [],
    changeOf: () => undefined,
    jumpTo: () => {},
  };
}

function fmtDateShort(ms: number) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
  }).format(new Date(ms));
}

function fmtDateFull(ms: number) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

const CSS = `
.tt-pill{position:fixed;left:204px;bottom:14px;z-index:2147483000;display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border:1px solid #27386b;background:#0e1a3d;color:#eef1fb;border-radius:12px;font:600 12px system-ui,-apple-system,sans-serif;cursor:pointer;opacity:.92;box-shadow:0 2px 10px rgba(0,0,0,.25);transition:opacity .15s,border-color .15s}
.xi-bar .tt-pill{position:static}
.tt-pill:hover,.tt-pill:focus-visible{opacity:1;border-color:#ac75ff;outline:2px solid #8b5cf6;outline-offset:2px}
.tt-pill[data-future="true"]{opacity:1;border-color:#ac75ff;background:linear-gradient(135deg,#241554 0%,#0e1a3d 100%)}
.tt-dot{width:8px;height:8px;border-radius:50%;background:#ac75ff;box-shadow:0 0 8px #ac75ff}
.tt-dock{position:fixed;left:50%;bottom:58px;transform:translateX(-50%);z-index:2147482999;width:min(820px,calc(100vw - 28px));background:rgba(14,22,52,.94);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(172,117,255,.42);border-radius:14px;padding:10px 14px;color:#eef1fb;box-shadow:0 16px 48px rgba(7,11,28,.55);font:12px/1.35 system-ui,-apple-system,sans-serif}
.tt-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
.tt-title{display:inline-flex;align-items:center;gap:6px;font-weight:800;font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#d2b7f9}
.tt-date{font-weight:800;font-size:13px;color:#fff;font-variant-numeric:tabular-nums}
.tt-badge{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:rgba(172,117,255,.2);color:#e6d6ff;border:1px solid rgba(172,117,255,.45)}
.tt-badge[data-live="true"]{background:rgba(16,185,129,.16);color:#a7f3d0;border-color:rgba(16,185,129,.4)}
.tt-actions{margin-left:auto;display:inline-flex;align-items:center;gap:5px}
.tt-btn{display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 8px;border-radius:7px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#eef1fb;font:600 11px system-ui,sans-serif;cursor:pointer}
.tt-btn:hover{background:rgba(255,255,255,.13);border-color:rgba(172,117,255,.6)}
.tt-btn[data-active="true"]{background:rgba(172,117,255,.28);border-color:#ac75ff;color:#fff}
.tt-track-row{display:flex;align-items:center;gap:8px}
.tt-slider-wrap{position:relative;flex:1;height:24px;display:flex;align-items:center}
.tt-range{width:100%;margin:0;appearance:none;-webkit-appearance:none;height:4px;border-radius:999px;background:rgba(255,255,255,.18);outline:none;cursor:pointer;position:relative;z-index:2}
.tt-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:14px;height:14px;border-radius:50%;background:#ac75ff;border:2px solid #fff;box-shadow:0 0 0 3px rgba(172,117,255,.35);cursor:grab}
.tt-range::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#ac75ff;border:2px solid #fff;box-shadow:0 0 0 3px rgba(172,117,255,.35);cursor:grab}
.tt-pin{position:absolute;top:50%;transform:translate(-50%,-50%);width:9px;height:9px;border-radius:50%;background:#d2b7f9;border:2px solid #0e1634;pointer-events:none;z-index:1;transition:transform .12s,background .12s}
.tt-pin[data-passed="true"]{background:#ac75ff;box-shadow:0 0 10px #ac75ff;transform:translate(-50%,-50%) scale(1.2)}
.tt-stops{display:flex;align-items:center;gap:4px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-top:6px;padding-bottom:1px}
.tt-stops::-webkit-scrollbar{display:none}
.tt-stop{flex:none;display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:6px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#cbd5f5;font:600 10.5px/1.35 system-ui,sans-serif;cursor:pointer;white-space:nowrap;transition:all .12s}
.tt-stop:hover{border-color:#ac75ff;color:#fff}
.tt-stop[data-passed="true"]{border-color:rgba(172,117,255,.45);color:#e9ddff;background:rgba(172,117,255,.12)}
.tt-stop[data-active="true"]{background:#7135bf;border-color:#ac75ff;color:#fff}
.tt-stop-date{color:#d2b7f9;font-weight:700}
.tt-stop[data-active="true"] .tt-stop-date{color:#fff}
.tt-stop-name{max-width:136px;overflow:hidden;text-overflow:ellipsis}
.tt-meta{margin-left:auto;padding-left:6px;font-size:10px;color:#8996be;white-space:nowrap}
.tt-diff-ring{position:relative;outline:2px solid #ac75ff;outline-offset:-2px}
.tt-diff-tag{position:absolute;top:16px;right:16px;z-index:4;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;background:rgba(21,16,52,.92);border:1px solid #ac75ff;color:#f3eaff;font:700 11px system-ui,sans-serif;letter-spacing:.03em;box-shadow:0 6px 20px rgba(0,0,0,.35)}
.tt-diff-tag::before{content:"";width:7px;height:7px;border-radius:50%;background:#ac75ff}
.tt-modal-back{position:fixed;inset:0;z-index:2147483010;background:rgba(15,23,42,.52);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:grid;place-items:center;padding:20px}
.tt-modal{width:min(1260px,95vw);height:min(820px,88vh);border-radius:8px;overflow:hidden;border:1px solid #DDE3EE;box-shadow:0 20px 60px rgba(15,23,42,.28);background:#FFFFFF;display:flex;flex-direction:column}
@media (max-width: 720px){.tt-meta{display:none}}
`;

export function TimeTravelProvider({
  baseData,
  children,
}: {
  baseData: StorefrontData;
  children: ReactNode;
}) {
  const [payload, setPayload] = useState<TimelineApiResponse | null>(null);
  const [allBrandsPayload, setAllBrandsPayload] = useState<TimelineApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareAfterMs, setCompareAfterMs] = useState<number | null>(null);
  const [compareBrand, setCompareBrand] = useState<BrandId>("summit");
  const [showDiff, setShowDiff] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [atMs, setAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [inspectorBar, setInspectorBar] = useState<Element | null>(null);
  const [inPreviewFrame, setInPreviewFrame] = useState(false);
  const [inCompareEmbed, setInCompareEmbed] = useState(false);
  const rafRef = useRef<number | null>(null);
  const pathname = usePathname();
  const routeLocale: Locale = (() => {
    const seg = pathname?.split("/")[1] ?? "";
    return isLocale(seg) ? seg : "en";
  })();

  useEffect(() => {
    if (!calendarOpen && !compareOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCalendarOpen(false);
        setCompareOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [calendarOpen, compareOpen]);

  useEffect(() => {
    const find = () => setInspectorBar(document.querySelector(".xi-bar"));
    find();
    const obs = new MutationObserver(find);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  const fetchTimeline = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch(refresh ? "/api/timeline?refresh=1" : "/api/timeline", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as TimelineApiResponse;
      setPayload(json);
      if (json.enabled && json.releases.length > 0) {
        // Preload future release images immediately so first drag swaps at 60fps
        for (const url of collectReleaseImageUrls(json.releases)) {
          const img = new window.Image();
          img.src = url;
        }
      }
    } catch {
      // Ignore network errors cleanly
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
    try {
      const sp = new URLSearchParams(window.location.search);
      const isCompareEmbed = sp.get("embed") === "compare";
      if (isCompareEmbed) {
        setInCompareEmbed(true);
        setInPreviewFrame(true);
        setShowDiff(sp.get("diff") === "1");
        const fromUrl = sp.get("at");
        if (fromUrl) {
          const parsed = Date.parse(fromUrl);
          if (!Number.isNaN(parsed)) setAtMs(parsed);
        } else {
          setAtMs(null);
        }
        // Let ReleaseCompare push pre-loaded releases immediately; still fetch as fallback.
        window.parent?.postMessage({ type: "summit:compare-hello", side: sp.get("side") || "" }, window.location.origin);
        fetchTimeline(false);
        return;
      }
      // Hide the Time Travel dock inside Contentstack's native Visual Editor / Timeline iframe
      if (window.self !== window.top || sp.has("live_preview") || sp.has("preview_timestamp")) {
        setInPreviewFrame(true);
        setLoading(false);
        return;
      }
      const fromUrl = sp.get("at");
      if (fromUrl) {
        const parsed = Date.parse(fromUrl);
        if (!Number.isNaN(parsed)) {
          setAtMs(parsed);
          setOpen(true);
        }
      } else {
        const saved = window.sessionStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = Number(saved);
          if (!Number.isNaN(parsed) && parsed > 0) {
            setAtMs(parsed);
            setOpen(true);
          }
        }
      }
    } catch {
      /* ignore */
    }
    fetchTimeline(false);
  }, [fetchTimeline]);

  // Instant 0ms date switching when controlled by ReleaseCompare via same-origin postMessage
  useEffect(() => {
    if (!inCompareEmbed) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (msg && msg.type === "summit:set-at") {
        if (Array.isArray(msg.releases) && msg.releases.length > 0) {
          setPayload((prev) =>
            prev?.releases?.length
              ? prev
              : {
                  enabled: true,
                  source: "cma-live",
                  environment: "preview",
                  fetchedAt: new Date().toISOString(),
                  releases: msg.releases,
                },
          );
          setLoading(false);
        }
        setAtMs(typeof msg.atMs === "number" ? msg.atMs : null);
        if (typeof msg.showDiff === "boolean") setShowDiff(msg.showDiff);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [inCompareEmbed]);

  // Notify ReleaseCompare once releases are applied and rendered in the iframe
  useEffect(() => {
    if (!inCompareEmbed || loading) return;
    const side = new URLSearchParams(window.location.search).get("side") || "";
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.dataset.compareReady = "true";
        window.parent?.postMessage({ type: "summit:compare-ready", side }, window.location.origin);
      });
    });
    return () => cancelAnimationFrame(id);
  }, [inCompareEmbed, loading, atMs, payload]);

  const fetchAllBrands = useCallback(async (refresh = false) => {
    try {
      const url = refresh ? "/api/timeline?scope=all&refresh=1" : "/api/timeline?scope=all";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as TimelineApiResponse;
      if (json.enabled) setAllBrandsPayload(json);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (calendarOpen && !allBrandsPayload) {
      fetchAllBrands(false);
    }
  }, [calendarOpen, allBrandsPayload, fetchAllBrands]);

  const releases = useMemo(() => payload?.releases ?? [], [payload]);
  const enabled = Boolean(!inPreviewFrame && payload?.enabled && releases.length > 0);

  const range = useMemo(() => {
    const start = nowMs;
    const latest = releases.reduce((max, r) => Math.max(max, r.scheduledMs), start);
    const pad = 3 * 24 * 60 * 60 * 1000; // +3 days after last release
    const end = Math.max(latest + pad, start + 14 * 24 * 60 * 60 * 1000);
    return { start, end };
  }, [nowMs, releases]);

  const syncTime = useCallback((nextMs: number | null) => {
    setAtMs(nextMs);
    try {
      const url = new URL(window.location.href);
      if (nextMs === null) {
        window.sessionStorage.removeItem(STORAGE_KEY);
        url.searchParams.delete("at");
      } else {
        window.sessionStorage.setItem(STORAGE_KEY, String(nextMs));
        url.searchParams.set("at", new Date(nextMs).toISOString());
      }
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* ignore */
    }
  }, []);

  const jumpTo = useCallback(
    (ms: number | null) => {
      setPlaying(false);
      syncTime(ms);
    },
    [syncTime],
  );

  // Smooth rAF auto-scrub playback
  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    const { start, end } = range;
    const initial = atMs !== null && atMs >= start && atMs < end ? atMs : start;
    const startOffset = (initial - start) / (end - start);
    const t0 = performance.now() - startOffset * PLAY_DURATION_MS;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / PLAY_DURATION_MS);
      const val = Math.round(start + progress * (end - start));
      setAtMs(val);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setPlaying(false);
        syncTime(val);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, range.start, range.end]);

  const resolved = useMemo(
    () => applyTimelineReleases(baseData, releases, atMs),
    [baseData, releases, atMs],
  );

  const changeOf = useCallback(
    (locale: Locale, ct: BucketType, slugOrUid?: string): EntryChangeMeta | undefined => {
      if (!slugOrUid) return undefined;
      return resolved.changes[`${CS_LOCALE[locale]}:${ct}:${slugOrUid}`];
    },
    [resolved.changes],
  );

  const isFuture = atMs !== null && atMs > range.start;
  const sliderValue = atMs === null ? range.start : Math.min(range.end, Math.max(range.start, atMs));

  const ctxValue = useMemo<TimeTravelContextValue>(
    () => ({
      enabled,
      loading,
      releases,
      atMs,
      isFuture,
      showDiff: showDiff && (isFuture || inCompareEmbed),
      data: resolved.data,
      activeReleases: resolved.activeReleases,
      changeOf,
      jumpTo,
    }),
    [enabled, loading, releases, atMs, isFuture, showDiff, resolved.data, resolved.activeReleases, changeOf, jumpTo],
  );

  const pillButton = enabled && !open ? (
    <button
      type="button"
      className="tt-pill"
      data-future={isFuture ? "true" : "false"}
      onClick={() => setOpen(true)}
      title="Preview scheduled Contentstack releases instantly"
    >
      <span className="tt-dot" />
      {isFuture ? (
        <>
          <span>Time Travel · {fmtDateShort(sliderValue)}</span>
          {resolved.activeReleases.length > 0 && (
            <span className="tt-badge">{resolved.activeReleases.length} active</span>
          )}
        </>
      ) : (
        <span>Time Travel · {releases.length} scheduled</span>
      )}
    </button>
  ) : null;

  return (
    <TimeTravelContext.Provider value={ctxValue}>
      <style>{CSS}</style>
      {inCompareEmbed && (
        <style>{`html,body{overscroll-behavior:contain}.xi-bar,.xi-trigger,.xi-drawer,.tt-pill,.tt-dock,[class*="cslp-edit"],[id*="cslp"]{display:none!important}`}</style>
      )}
      {children}

      {pillButton && (inspectorBar ? createPortal(pillButton, inspectorBar) : pillButton)}

      {enabled && open && (
        <aside className="tt-dock" aria-label="Time Travel Preview">
          <div className="tt-head">
            <span className="tt-title">
              <span className="tt-dot" />
              Time Travel
            </span>
            <span className="tt-date">{isFuture ? fmtDateFull(sliderValue) : "Live Now"}</span>
            {resolved.activeReleases.length === 0 ? (
              <span className="tt-badge" data-live="true">Published</span>
            ) : (
              <span
                className="tt-badge"
                title={resolved.activeReleases.map((r) => `${r.name} (${fmtDateShort(r.scheduledMs)})`).join(" → ")}
              >
                {resolved.activeReleases.length}/{releases.length} active · {resolved.activeReleases[resolved.activeReleases.length - 1].name}
              </span>
            )}
            <div className="tt-actions">
              <button
                type="button"
                className="tt-btn"
                data-active={calendarOpen ? "true" : "false"}
                onClick={() => {
                  setPlaying(false);
                  setCompareOpen(false);
                  setCalendarOpen(true);
                }}
                title="Open horizontal Release Calendar"
              >
                Calendar
              </button>
              <button
                type="button"
                className="tt-btn"
                data-active={compareOpen ? "true" : "false"}
                onClick={() => {
                  setPlaying(false);
                  setCalendarOpen(false);
                  setCompareBrand("summit");
                  setCompareAfterMs(isFuture ? atMs : releases[0]?.scheduledMs ?? null);
                  setCompareOpen(true);
                }}
                title="Compare Before / After with interactive slider or device frames"
              >
                Compare
              </button>
              <button
                type="button"
                className="tt-btn"
                data-active={playing ? "true" : "false"}
                onClick={() => {
                  if (playing) setPlaying(false);
                  else {
                    if (sliderValue >= range.end - 1000) setAtMs(range.start);
                    setPlaying(true);
                  }
                }}
              >
                {playing ? "Pause" : "▶ Play"}
              </button>
              <button
                type="button"
                className="tt-btn"
                data-active={showDiff ? "true" : "false"}
                onClick={() => setShowDiff((v) => !v)}
                title="Highlight entries added or updated by scheduled releases"
              >
                Diff {showDiff ? "on" : "off"}
              </button>
              <button
                type="button"
                className="tt-btn"
                onClick={() => fetchTimeline(true)}
                disabled={refreshing}
                title="Re-read scheduled releases from Contentstack CMA"
              >
                {refreshing ? "…" : "↻"}
              </button>
              <button
                type="button"
                className="tt-btn"
                onClick={() => {
                  setPlaying(false);
                  setOpen(false);
                }}
                aria-label="Minimize Time Travel bar"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="tt-track-row">
            <span style={{ fontSize: 11, color: "#93a0c7", whiteSpace: "nowrap" }}>Now</span>
            <div className="tt-slider-wrap">
              <input
                type="range"
                className="tt-range"
                aria-label="Time travel date"
                min={range.start}
                max={range.end}
                step={30 * 60 * 1000} // 30-min steps for smooth scrubbing
                value={sliderValue}
                onChange={(e) => {
                  setPlaying(false);
                  const val = Number(e.target.value);
                  syncTime(val <= range.start + 60_000 ? null : val);
                }}
              />
              {releases.map((r) => {
                const pct = ((r.scheduledMs - range.start) / (range.end - range.start)) * 100;
                if (pct < 0 || pct > 100) return null;
                return (
                  <span
                    key={r.uid}
                    className="tt-pin"
                    data-passed={atMs !== null && r.scheduledMs <= atMs ? "true" : "false"}
                    style={{ left: `${pct}%` }}
                    title={`${r.name} · ${fmtDateFull(r.scheduledMs)}`}
                  />
                );
              })}
            </div>
            <span style={{ fontSize: 11, color: "#93a0c7", whiteSpace: "nowrap" }}>
              {fmtDateShort(range.end)}
            </span>
          </div>

          <div className="tt-stops">
            <button
              type="button"
              className="tt-stop"
              data-active={!isFuture ? "true" : "false"}
              onClick={() => jumpTo(null)}
            >
              Now
            </button>
            {releases.map((r) => {
              const active = atMs !== null && Math.abs(atMs - r.scheduledMs) < 3_600_000;
              const passed = atMs !== null && r.scheduledMs <= atMs;
              return (
                <button
                  key={r.uid}
                  type="button"
                  className="tt-stop"
                  data-passed={passed ? "true" : "false"}
                  data-active={active ? "true" : "false"}
                  onClick={() => jumpTo(r.scheduledMs)}
                  title={`${r.name} — ${r.summary} (${fmtDateFull(r.scheduledMs)})`}
                >
                  <span className="tt-stop-date">{fmtDateShort(r.scheduledMs)}</span>
                  <span className="tt-stop-name">{r.name}</span>
                </button>
              );
            })}
            <span className="tt-meta">CMA live</span>
          </div>
        </aside>
      )}

      {enabled && calendarOpen && (
        <div
          className="tt-modal-back"
          role="dialog"
          aria-modal="true"
          aria-label="Release Calendar"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCalendarOpen(false);
          }}
        >
          <div className="tt-modal">
            <ReleaseCalendar
              baseData={baseData}
              baseDataByBrand={allBrandsPayload?.baseDataByBrand}
              brands={allBrandsPayload?.brands ?? payload?.brands}
              defaultBrandScope="all"
              releases={allBrandsPayload?.releases ?? releases}
              initialLocale={routeLocale}
              stackKey={payload?.stackKey}
              appHost={payload?.appHost}
              environment={payload?.environment}
              activeAtMs={atMs}
              refreshing={refreshing}
              onRefresh={() => {
                fetchTimeline(true);
                fetchAllBrands(true);
              }}
              onPreviewDate={(ms) => {
                jumpTo(ms);
                setCalendarOpen(false);
                setOpen(true);
              }}
              onCompareRelease={(ms, brand) => {
                setCalendarOpen(false);
                setCompareBrand(brand ?? "summit");
                setCompareAfterMs(ms);
                setCompareOpen(true);
              }}
              onClose={() => setCalendarOpen(false)}
            />
          </div>
        </div>
      )}

      {enabled && compareOpen && (
        <div
          className="tt-modal-back"
          role="dialog"
          aria-modal="true"
          aria-label="Compare Website"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCompareOpen(false);
          }}
        >
          <div className="tt-modal" style={{ width: "min(1440px, 96vw)", height: "min(900px, 92vh)" }}>
            <ReleaseCompare
              releases={allBrandsPayload?.releases ?? releases}
              brands={allBrandsPayload?.brands ?? payload?.brands}
              initialBrand={compareBrand}
              initialLocale={routeLocale}
              initialBeforeMs={null}
              initialAfterMs={compareAfterMs}
              onBack={() => {
                setCompareOpen(false);
                setCalendarOpen(true);
              }}
              backLabel="← Calendar"
              onClose={() => setCompareOpen(false)}
            />
          </div>
        </div>
      )}
    </TimeTravelContext.Provider>
  );
}
