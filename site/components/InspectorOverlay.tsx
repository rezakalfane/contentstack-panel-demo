"use client";
import { useEffect, useState, type CSSProperties } from "react";

export interface OverlayZone {
  slot: string;
  name: string;
  kind: "persona" | "behavioral" | "unknown";
  personalized: boolean; // the Delivery API applied the resolved variant to the content rendered here
  unverified?: boolean; // no Delivery API response observed for this slot's content type (in its scope)
  variant: string; // variant name or "default"
  alias?: string;
}
export interface OverlaySettings { enabled: boolean; labels: boolean; details: boolean; filter: "all" | "persona" | "behavioral"; mode: "all" | "active" }

type Placement = "top-left" | "top-right" | "compact-tr" | "compact-br" | "compact-tl" | "compact-bl";
interface Box { zone: OverlayZone; top: number; left: number; width: number; height: number; placement: Placement; pad: number }

// Badge inset from the outline and minimum clearance from page content (tighter on small screens, where padding is small).
const inset = (small: boolean) => ({ pad: small ? 3 : 6, clear: small ? 3 : 6 });
interface Rect { l: number; t: number; r: number; b: number }
const hit = (a: Rect, b: Rect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Rects of what a badge must not cover inside a zone: text, links, buttons, form controls, images. */
function contentRects(el: Element, CLEAR: number): Rect[] {
  const out: Rect[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
  const range = document.createRange();
  for (let n = walker.nextNode(), i = 0; n && i < 150; n = walker.nextNode(), i++) {
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) out.push({ l: r.left - CLEAR, t: r.top - CLEAR, r: r.right + CLEAR, b: r.bottom + CLEAR });
  }
  el.querySelectorAll("a, button, input, select, img, svg, [role=button]").forEach((c) => {
    const r = c.getBoundingClientRect();
    if (r.width && r.height) out.push({ l: r.left - CLEAR, t: r.top - CLEAR, r: r.right + CLEAR, b: r.bottom + CLEAR });
  });
  return out;
}

/** Pointer-safe overlay: a fixed layer with pointer-events:none draws outlines over existing [data-pz-slot] regions;
 * only the badges are clickable. Badges are placed where they cover no content (top-left, else top-right, else a
 * compact dot). No content is moved, duplicated or changed (no layout shift). */
export function InspectorOverlay({ zones, settings, selected, onSelect, labels, presentation = false }: {
  zones: OverlayZone[]; settings: OverlaySettings; selected: string | null; onSelect: (slot: string) => void;
  labels: { personalized: string; personalizable: string; unverified: string }; presentation?: boolean;
}) {
  const [boxes, setBoxes] = useState<Box[]>([]);
  useEffect(() => {
    if (!settings.enabled) { const id = requestAnimationFrame(() => setBoxes([])); return () => cancelAnimationFrame(id); }
    let frame = 0;
    const visible = zones.filter((z) => (settings.filter === "all" || z.kind === settings.filter) && (settings.mode === "all" || z.personalized));
    const measure = () => {
      frame = 0;
      const small = window.innerWidth < 640;
      const fs = presentation && !small ? 13 : 11; // badge font size
      const { pad: PAD, clear } = inset(small);
      setBoxes(visible.flatMap((zone) => {
        const el = document.querySelector(`[data-pz-slot="${zone.slot}"]`);
        if (!el) return [];
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return [];
        // Estimated badge size (no extra render pass): text length × average glyph width + padding; 2 lines with details.
        const text = settings.labels ? `${zone.name} · ${status(zone, labels)}` : "●";
        const w = Math.min(r.width - 2 * PAD, text.length * fs * 0.6 + 20);
        const line = Math.ceil(fs * 1.25);
        const h = line + 10 + (settings.labels && settings.details ? line : 0); // py-1 + shadow, + alias line
        const rects = contentRects(el, clear);
        const tl: Rect = { l: r.left + PAD, t: r.top + PAD, r: r.left + PAD + w, b: r.top + PAD + h };
        const tr: Rect = { l: r.right - PAD - w, t: r.top + PAD, r: r.right - PAD, b: r.top + PAD + h };
        const free = (x: Rect) => !rects.some((c) => hit(x, c));
        // Full badge: top-left, then top-right. Otherwise a 20px dot in the first free corner (top-right if none is free).
        const D = 20, I = 4;
        const corners: [Placement, Rect][] = [
          ["compact-tr", { l: r.right - I - D, t: r.top + I, r: r.right - I, b: r.top + I + D }],
          ["compact-br", { l: r.right - I - D, t: r.bottom - I - D, r: r.right - I, b: r.bottom - I }],
          ["compact-tl", { l: r.left + I, t: r.top + I, r: r.left + I + D, b: r.top + I + D }],
          ["compact-bl", { l: r.left + I, t: r.bottom - I - D, r: r.left + I + D, b: r.bottom - I }],
        ];
        const placement: Placement = free(tl) ? "top-left" : free(tr) ? "top-right" : (corners.find(([, c]) => free(c))?.[0] ?? "compact-tr");
        // Document coordinates: the layer scrolls natively with the page, so scrolling needs no re-measure (no lag).
        return [{ zone, top: r.top + window.scrollY, left: r.left + window.scrollX, width: r.width, height: r.height, placement, pad: PAD }];
      }));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    schedule();
    window.addEventListener("resize", schedule);
    const ro = new ResizeObserver(schedule);
    for (const z of visible) { const el = document.querySelector(`[data-pz-slot="${z.slot}"]`); if (el) ro.observe(el); }
    ro.observe(document.body);
    return () => { if (frame) cancelAnimationFrame(frame); window.removeEventListener("resize", schedule); ro.disconnect(); };
  }, [zones, settings, labels, presentation]);

  if (!settings.enabled || !boxes.length) return null;
  return (
    // Absolute at the document origin (no positioned ancestor): boxes use page coordinates and move with the content.
    <div className="pointer-events-none absolute left-0 top-0 z-40 h-0 w-0" data-inspector-overlay data-presentation={presentation ? "on" : undefined}>
      {boxes.map(({ zone, top, left, width, height, placement, pad }) => {
        const behavioral = zone.kind === "behavioral";
        // Personalized: solid, saturated; presentation adds weight and a faint tint. Default: dashed, muted, no tint.
        const outline = !zone.personalized ? "border-dashed border-cement/70" : behavioral ? "border-emerald-500" : "border-ameth";
        const tint = presentation && zone.personalized ? (behavioral ? "bg-emerald-500/[0.07]" : "bg-ameth/[0.09]") : "";
        const badge = !zone.personalized ? "bg-white text-ink ring-1 ring-ink/25" : behavioral ? "bg-emerald-500 text-ink" : "bg-ameth text-ink";
        const label = `${zone.name} · ${status(zone, labels)}${zone.alias ? ` · ${zone.alias}` : ""}`;
        const compact = placement.startsWith("compact");
        // Offsets match the hit-test geometry: full badges at `pad`, compact dots at 4px.
        const pos: Record<Placement, CSSProperties> = { "top-left": { left: pad, top: pad }, "top-right": { right: pad, top: pad },
          "compact-tr": { right: 4, top: 4 }, "compact-br": { right: 4, bottom: 4 }, "compact-tl": { left: 4, top: 4 }, "compact-bl": { left: 4, bottom: 4 } };
        return (
          <div key={zone.slot} data-zone={zone.slot} data-placement={placement}
            className={`absolute rounded-md ${presentation ? "border-[3px]" : "border-2"} ${outline} ${tint} ${selected === zone.slot ? "ring-4 ring-ink/40" : ""}`}
            style={{ top, left, width, height }}>
            <button type="button" onClick={() => onSelect(zone.slot)} aria-label={`Inspect ${label}`} title={label} style={pos[placement]}
              className={`pointer-events-auto absolute rounded-md text-left font-semibold leading-tight shadow-md ${badge} ${
                compact ? "flex h-5 w-5 items-center justify-center p-0 text-[11px]"
                : `max-w-[calc(100%-12px)] whitespace-normal break-words px-2 py-1 ${presentation ? "text-[11px] sm:text-[13px]" : "text-[11px]"}`}`}>
              {compact || !settings.labels ? <span aria-hidden>●</span> : (
                <>
                  <span className="block">{zone.name} · {status(zone, labels)}</span>
                  {settings.details && <span className="block break-all font-mono text-[10px] font-normal opacity-80">{zone.alias ?? "default"}</span>}
                </>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function status(z: OverlayZone, l: { personalized: string; personalizable: string; unverified: string }) {
  return z.personalized ? l.personalized : z.unverified ? l.unverified : l.personalizable;
}
