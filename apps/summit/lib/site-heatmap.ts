// True 2-pass thermal heatmap renderer projected directly onto a same-origin storefront iframe Document.
// Inspired by classic eye-tracking thermal heatmaps (cool green -> yellow -> amber -> fiery red)
// plus an optional full Cold -> Warm thermal spectrum (cool blue/cyan healthy zones -> warm/hot issue zones).
//
// Also performs live DOM layout & accessibility checks inside the rendered iframe (button wrapping,
// horizontal overflow, missing img alt, upscaled low-res images) and merges them with CMS/Release issues.

import type { BrandId } from "./timeline-types";
import type { HotspotTarget, IssueSeverity, RadarIssue } from "./parity-radar";
import type { Locale } from "@storefront/core";

export type HeatmapPaletteMode = "issues" | "spectrum";

export type PositionedHotspot = {
  issue: RadarIssue;
  index: number; // 1-based pin index
  x: number; // document-relative center X (px)
  y: number; // document-relative center Y (px)
  rect: { left: number; top: number; width: number; height: number };
};

export type HeatmapRenderResult = {
  hotspots: PositionedHotspot[];
  domIssues: RadarIssue[];
};

const CANVAS_ID = "cs-thermal-heatmap-canvas";
const PINS_ID = "cs-thermal-heatmap-pins";
const FOCUS_ID = "cs-thermal-heatmap-focus";
const STYLE_ID = "cs-thermal-heatmap-style";

const OVERLAY_CSS = `
#${CANVAS_ID}{
  position:absolute;top:0;left:0;pointer-events:none;z-index:2147482000;
  transition:opacity .18s ease;
}
#${PINS_ID}{
  position:absolute;top:0;left:0;width:100%;pointer-events:none;z-index:2147482010;
}
.cs-hm-pin{
  position:absolute;transform:translate(-50%,-50%);
  min-width:24px;height:24px;padding:0 6px;border-radius:999px;
  border:2px solid #FFFFFF;color:#FFFFFF;
  font:800 11px/1 "Inter",system-ui,sans-serif;
  display:inline-flex;align-items:center;justify-content:center;
  cursor:pointer;pointer-events:auto;
  box-shadow:0 3px 10px rgba(15,23,42,.38);
  transition:transform .12s ease,box-shadow .12s ease;
}
.cs-hm-pin:hover{transform:translate(-50%,-50%) scale(1.18);z-index:5}
.cs-hm-pin[data-sev="blocker"]{background:#DC2626}
.cs-hm-pin[data-sev="warning"]{background:#EA580C}
.cs-hm-pin[data-sev="advisory"]{background:#CA8A04}
.cs-hm-pin[data-selected="true"]{
  transform:translate(-50%,-50%) scale(1.24);
  box-shadow:0 0 0 4px rgba(108,92,231,.45),0 4px 14px rgba(15,23,42,.45);
  z-index:10;
}
#${FOCUS_ID}{
  position:absolute;pointer-events:none;z-index:2147482005;
  border:3px solid #6C5CE7;border-radius:8px;
  box-shadow:0 0 0 4px rgba(108,92,231,.25),0 10px 28px rgba(15,23,42,.22);
  transition:all .22s ease;
}
`;

// Build a smooth 256-entry RGBA Lookup Table matching the reference thermal heatmap gradient
// ("issues": transparent -> emerald green -> lime -> yellow -> orange -> crimson red)
let cachedIssuesLut: Uint8ClampedArray | null = null;
let cachedCoolLut: Uint8ClampedArray | null = null;

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function buildLut(stops: Array<[number, number, number, number, number]>): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const p = i / 255;
    let s0 = stops[0];
    let s1 = stops[stops.length - 1];
    for (let k = 0; k < stops.length - 1; k++) {
      if (p >= stops[k][0] && p <= stops[k + 1][0]) {
        s0 = stops[k];
        s1 = stops[k + 1];
        break;
      }
    }
    const span = Math.max(0.0001, s1[0] - s0[0]);
    const t = Math.max(0, Math.min(1, (p - s0[0]) / span));
    lut[i * 4] = lerp(s0[1], s1[1], t);
    lut[i * 4 + 1] = lerp(s0[2], s1[2], t);
    lut[i * 4 + 2] = lerp(s0[3], s1[3], t);
    lut[i * 4 + 3] = lerp(s0[4], s1[4], t);
  }
  return lut;
}

function getIssuesLut(): Uint8ClampedArray {
  if (!cachedIssuesLut) {
    // Classic eye-tracking thermal heatmap: transparent -> green -> yellow -> orange -> crimson red
    cachedIssuesLut = buildLut([
      [0.0, 34, 197, 94, 0],
      [0.08, 34, 197, 94, 0],
      [0.2, 74, 200, 72, 118],
      [0.38, 163, 218, 42, 165],
      [0.56, 250, 214, 21, 195],
      [0.74, 249, 115, 22, 215],
      [0.9, 220, 38, 38, 232],
      [1.0, 185, 28, 28, 242],
    ]);
  }
  return cachedIssuesLut;
}

function getCoolLut(): Uint8ClampedArray {
  if (!cachedCoolLut) {
    // Cool side of the color wheel (cobalt blue -> cyan -> cool teal) for healthy sections in "spectrum" mode
    cachedCoolLut = buildLut([
      [0.0, 59, 130, 246, 0],
      [0.12, 59, 130, 246, 0],
      [0.45, 56, 189, 248, 82],
      [0.8, 34, 211, 238, 118],
      [1.0, 45, 212, 191, 138],
    ]);
  }
  return cachedCoolLut;
}

function ensureOverlayStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const st = doc.createElement("style");
  st.id = STYLE_ID;
  st.textContent = OVERLAY_CSS;
  (doc.head ?? doc.documentElement).appendChild(st);
}

export function clearSiteHeatmap(doc: Document | null | undefined): void {
  if (!doc) return;
  doc.getElementById(CANVAS_ID)?.remove();
  doc.getElementById(PINS_ID)?.remove();
  doc.getElementById(FOCUS_ID)?.remove();
}

function docRectOf(doc: Document, el: Element): { left: number; top: number; width: number; height: number } | null {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const win = doc.defaultView;
  const sx = win?.scrollX ?? 0;
  const sy = win?.scrollY ?? 0;
  return {
    left: r.left + sx,
    top: r.top + sy,
    width: r.width,
    height: r.height,
  };
}

function findElementForTarget(doc: Document, target: HotspotTarget): Element | null {
  const main = doc.querySelector("main") ?? doc.body;
  if (!main) return null;

  if (target.imgSrc) {
    const tail = target.imgSrc.split("/").pop() ?? "";
    if (tail) {
      const img = Array.from(main.querySelectorAll("img")).find((i) =>
        (i.getAttribute("src") || i.currentSrc || "").includes(tail),
      );
      if (img) return img;
    }
  }

  if (target.slug) {
    const pathPrefix =
      target.section === "products"
        ? "/products/"
        : target.section === "collections"
          ? "/collections/"
          : target.section === "story"
            ? "/stories/"
            : "/";
    const link = main.querySelector(`a[href*="${pathPrefix}${target.slug}"]`);
    if (link) {
      if (target.section === "story") {
        return link.closest("section, article, .feature, [class*='story']") ?? link;
      }
      return link.closest(".card, .tile, article") ?? link;
    }
  }

  if (target.matchText && target.matchText.length >= 4) {
    const needle = target.matchText.toLowerCase().slice(0, 32);
    const candidates = Array.from(main.querySelectorAll("h1,h2,h3,a,strong,p,.eyebrow"));
    const hit = candidates.find((el) => (el.textContent ?? "").toLowerCase().includes(needle));
    if (hit) return hit;
  }

  switch (target.section) {
    case "hero":
      return main.querySelector("section.hero, .m-hero, .v-hero, h1") ?? main.firstElementChild;
    case "affinity":
      return main.querySelector(".band") ?? main.children[1] ?? main.firstElementChild;
    case "collections":
      return main.querySelector(".tiles")?.closest("section") ?? main.querySelector(".tiles");
    case "products":
      return main.querySelector(".cards")?.closest("section") ?? main.querySelector(".cards");
    case "story": {
      const stories = main.querySelectorAll("section.feature, [class*='story']");
      return stories[stories.length - 1] ?? null;
    }
    case "showcase":
      return main.querySelector(".features")?.closest("section") ?? null;
    default:
      return main.firstElementChild;
  }
}

/**
 * Inspects live rendered DOM geometry inside the iframe for real layout/accessibility defects:
 *   - Wrapped CTA buttons (common in DE/FR text expansion)
 *   - Horizontal text overflow / clipping
 *   - Upscaled / soft hero or card images (naturalWidth significantly smaller than display width)
 *   - Rendered <img> tags with missing alt attribute
 */
export function scanDomLayoutIssues(
  doc: Document,
  brand: BrandId,
  locale: Locale,
  existingIssues: readonly RadarIssue[],
): Array<{ issue: RadarIssue; el: Element }> {
  const main = doc.querySelector("main") ?? doc.body;
  if (!main) return [];
  const win = doc.defaultView;
  const out: Array<{ issue: RadarIssue; el: Element }> = [];

  // 1. Wrapped CTA buttons (multi-line buttons often caused by German/French expansion)
  const buttons = Array.from(main.querySelectorAll("a.btn, button.btn, a[class*='cta'], a[class*='btn']"));
  buttons.forEach((btn, idx) => {
    const r = btn.getBoundingClientRect();
    if (r.height > 56 && r.width > 60) {
      const label = (btn.textContent ?? "").replace(/\s+/g, " ").trim();
      out.push({
        el: btn,
        issue: {
          id: `dom:wrap-btn:${brand}:${locale}:${idx}`,
          brand,
          locale,
          severity: "warning",
          weight: 0.68,
          category: "layout",
          title: `Wrapped CTA button (${Math.round(r.height)}px tall)`,
          detail: `"${label.slice(0, 44)}" wraps onto multiple lines at this viewport width (${locale.toUpperCase()}).`,
          target: { section: "hero", matchText: label },
          fromDom: true,
        },
      });
    }
  });

  // 2. Horizontal text overflow on headings / cards
  const textEls = Array.from(main.querySelectorAll("h1,h2,h3,a.btn,.eyebrow"));
  textEls.forEach((el, idx) => {
    if (el.scrollWidth > el.clientWidth + 6 && el.clientWidth > 40) {
      const cs = win?.getComputedStyle(el);
      if (cs?.overflowX === "visible" && el.scrollWidth > (win?.innerWidth ?? 1200)) {
        const txt = (el.textContent ?? "").replace(/\s+/g, " ").trim();
        out.push({
          el,
          issue: {
            id: `dom:overflow:${brand}:${locale}:${idx}`,
            brand,
            locale,
            severity: "warning",
            weight: 0.72,
            category: "layout",
            title: `Horizontal overflow detected`,
            detail: `"${txt.slice(0, 40)}" overflows its container (${el.scrollWidth}px > ${el.clientWidth}px).`,
            target: { section: "page", matchText: txt },
            fromDom: true,
          },
        });
      }
    }
  });

  // 3. Rendered images: soft/upscaled images or missing alt attribute
  const existingImgKeys = new Set(existingIssues.map((i) => i.target.imgSrc).filter(Boolean));
  const imgs = Array.from(main.querySelectorAll("img"));
  imgs.forEach((img, idx) => {
    const r = img.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return;
    const src = img.getAttribute("src") || img.currentSrc || "";
    const alt = (img.getAttribute("alt") ?? "").trim();

    if (!alt && !existingImgKeys.has(src)) {
      out.push({
        el: img,
        issue: {
          id: `dom:img-alt:${brand}:${locale}:${idx}`,
          brand,
          locale,
          severity: "warning",
          weight: 0.52,
          category: "media",
          title: `Image missing alt attribute`,
          detail: `Rendered image (${Math.round(r.width)}×${Math.round(r.height)}px) has no descriptive alt text.`,
          target: { section: "page", imgSrc: src },
          fromDom: true,
        },
      });
    }

    if (img.complete && img.naturalWidth > 0 && img.naturalWidth < r.width * 0.82 && r.width > 320) {
      out.push({
        el: img,
        issue: {
          id: `dom:img-soft:${brand}:${locale}:${idx}`,
          brand,
          locale,
          severity: "advisory",
          weight: 0.45,
          category: "media",
          title: `Soft / upscaled image (${img.naturalWidth}px → ${Math.round(r.width)}px)`,
          detail: `Natural width (${img.naturalWidth}px) is smaller than rendered width (${Math.round(r.width)}px) — may look soft on Retina screens.`,
          target: { section: "page", imgSrc: src },
          fromDom: true,
        },
      });
    }
  });

  return out;
}

function stampBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  intensity: number,
): void {
  const clamped = Math.max(0.12, Math.min(1, intensity));
  const g = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
  g.addColorStop(0, `rgba(0,0,0,${clamped})`);
  g.addColorStop(0.45, `rgba(0,0,0,${clamped * 0.58})`);
  g.addColorStop(0.78, `rgba(0,0,0,${clamped * 0.2})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function stampRegionBlobs(
  ctx: CanvasRenderingContext2D,
  rect: { left: number; top: number; width: number; height: number },
  scale: number,
  weight: number,
): void {
  const x = rect.left * scale;
  const y = rect.top * scale;
  const w = rect.width * scale;
  const h = rect.height * scale;

  // Wide regions (hero headlines, full-width story cards) get 2-3 organic overlapping Gaussian splats
  // so the thermal cloud conforms naturally to the component shape like eye-tracking heatmaps.
  const baseRadius = Math.max(46 * scale, Math.min(185 * scale, Math.max(h * 0.92, Math.min(w, 340 * scale) * 0.58)));
  if (w > h * 2.2 && w > 180 * scale) {
    const count = Math.min(4, Math.max(2, Math.round(w / (baseRadius * 1.15))));
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0.5 : 0.16 + (0.68 * i) / (count - 1);
      // Slight organic vertical wave so the thermal cloud looks fluid, not robotic
      const cy = y + h * (0.46 + (i % 2 === 0 ? -0.05 : 0.05));
      stampBlob(ctx, x + w * frac, cy, baseRadius, weight * (i === 0 ? 0.92 : 0.78));
    }
  } else {
    stampBlob(ctx, x + w * 0.5, y + h * 0.5, baseRadius, weight);
    // Secondary soft halo slightly offset for realistic thermal bloom
    if (h > 140 * scale) {
      stampBlob(ctx, x + w * 0.34, y + h * 0.32, baseRadius * 0.75, weight * 0.52);
    }
  }
}

/**
 * Projects a live 2-pass Gaussian thermal heatmap + clickable numbered pins directly onto the storefront iframe.
 */
export function renderSiteHeatmap(
  doc: Document | null | undefined,
  opts: {
    brand: BrandId;
    locale: Locale;
    issues: readonly RadarIssue[];
    enabled: boolean;
    paletteMode: HeatmapPaletteMode;
    opacity: number; // 0.2 .. 0.95
    showPins: boolean;
    selectedIssueId: string | null;
    onSelectIssue?: (issueId: string) => void;
  },
): HeatmapRenderResult {
  if (!doc || !doc.body) return { hotspots: [], domIssues: [] };
  clearSiteHeatmap(doc);

  const domScanned = scanDomLayoutIssues(doc, opts.brand, opts.locale, opts.issues);
  const domIssues = domScanned.map((d) => d.issue);

  if (!opts.enabled) {
    return { hotspots: [], domIssues };
  }

  ensureOverlayStyle(doc);

  const docEl = doc.documentElement;
  const pageW = Math.max(docEl.scrollWidth, docEl.clientWidth, 320);
  const pageH = Math.max(docEl.scrollHeight, doc.body.scrollHeight, 600);

  // Resolve DOM positions for CMS issues + DOM layout issues
  const positioned: PositionedHotspot[] = [];
  const usedPinCoords: Array<{ x: number; y: number }> = [];

  const pushHotspot = (issue: RadarIssue, el: Element | null) => {
    if (!el) return;
    const rect = docRectOf(doc, el);
    if (!rect) return;
    // Place pin near top-left/center of element, nudging slightly if multiple issues share one element
    let px = Math.min(pageW - 22, Math.max(22, rect.left + Math.min(rect.width * 0.25, 96)));
    let py = Math.min(pageH - 22, Math.max(22, rect.top + Math.min(rect.height * 0.3, 46)));
    for (const prev of usedPinCoords) {
      if (Math.hypot(prev.x - px, prev.y - py) < 28) {
        px = Math.min(pageW - 22, px + 30);
      }
    }
    usedPinCoords.push({ x: px, y: py });
    positioned.push({
      issue,
      index: positioned.length + 1,
      x: px,
      y: py,
      rect,
    });
  };

  for (const issue of opts.issues) {
    pushHotspot(issue, findElementForTarget(doc, issue.target));
  }
  for (const { issue, el } of domScanned) {
    pushHotspot(issue, el);
  }

  // Render 2-pass thermal heatmap on a 0.5x canvas for silky Gaussian softness & <15ms render time
  const scale = 0.5;
  const cw = Math.max(1, Math.round(pageW * scale));
  const ch = Math.max(1, Math.min(4096, Math.round(pageH * scale)));
  const effScaleY = ch / pageH;

  const canvas = doc.createElement("canvas");
  canvas.id = CANVAS_ID;
  canvas.width = cw;
  canvas.height = ch;
  canvas.style.width = `${pageW}px`;
  canvas.style.height = `${pageH}px`;
  canvas.style.opacity = String(opts.opacity);

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx) {
    // Pass 1a: Optional Cold (healthy) background halos in "spectrum" mode
    const coolBuf = opts.paletteMode === "spectrum" ? doc.createElement("canvas") : null;
    if (coolBuf) {
      coolBuf.width = cw;
      coolBuf.height = ch;
      const cctx = coolBuf.getContext("2d", { willReadFrequently: true });
      if (cctx) {
        const main = doc.querySelector("main") ?? doc.body;
        const sections = Array.from(main.children);
        const hotBoxes = positioned.map((h) => h.rect);
        for (const sec of sections) {
          const r = docRectOf(doc, sec);
          if (!r || r.height < 60) continue;
          const overlapsHot = hotBoxes.some(
            (hb) =>
              hb.top < r.top + r.height &&
              hb.top + hb.height > r.top &&
              hb.left < r.left + r.width &&
              hb.left + hb.width > r.left,
          );
          if (!overlapsHot) {
            stampRegionBlobs(
              cctx,
              { left: r.left, top: r.top * (effScaleY / scale), width: r.width, height: r.height * (effScaleY / scale) },
              scale,
              0.55,
            );
          }
        }
        const cImg = cctx.getImageData(0, 0, cw, ch);
        const cData = cImg.data;
        const cLut = getCoolLut();
        for (let i = 0; i < cData.length; i += 4) {
          const a = cData[i + 3];
          if (a === 0) continue;
          const li = a * 4;
          cData[i] = cLut[li];
          cData[i + 1] = cLut[li + 1];
          cData[i + 2] = cLut[li + 2];
          cData[i + 3] = cLut[li + 3];
        }
        cctx.putImageData(cImg, 0, 0);
        ctx.drawImage(coolBuf, 0, 0);
      }
    }

    // Pass 1b: Accumulate grayscale heat intensity for all spotted issues
    const hotBuf = doc.createElement("canvas");
    hotBuf.width = cw;
    hotBuf.height = ch;
    const hctx = hotBuf.getContext("2d", { willReadFrequently: true });
    if (hctx) {
      for (const h of positioned) {
        stampRegionBlobs(
          hctx,
          {
            left: h.rect.left,
            top: h.rect.top * (effScaleY / scale),
            width: h.rect.width,
            height: h.rect.height * (effScaleY / scale),
          },
          scale,
          h.issue.weight,
        );
      }
      // Pass 2: Colorize grayscale intensity through the Green -> Yellow -> Orange -> Red LUT
      const imgData = hctx.getImageData(0, 0, cw, ch);
      const data = imgData.data;
      const lut = getIssuesLut();
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a === 0) continue;
        const li = a * 4;
        data[i] = lut[li];
        data[i + 1] = lut[li + 1];
        data[i + 2] = lut[li + 2];
        data[i + 3] = lut[li + 3];
      }
      hctx.putImageData(imgData, 0, 0);
      ctx.drawImage(hotBuf, 0, 0);
    }
  }

  doc.body.appendChild(canvas);

  // Numbered clickable pins overlay
  if (opts.showPins && positioned.length > 0) {
    const pinsLayer = doc.createElement("div");
    pinsLayer.id = PINS_ID;
    pinsLayer.style.height = `${pageH}px`;
    for (const h of positioned) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "cs-hm-pin";
      btn.setAttribute("data-sev", h.issue.severity as IssueSeverity);
      btn.setAttribute("data-selected", h.issue.id === opts.selectedIssueId ? "true" : "false");
      btn.style.left = `${h.x}px`;
      btn.style.top = `${h.y}px`;
      btn.title = `${h.issue.title} — ${h.issue.detail}`;
      btn.textContent = String(h.index);
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        opts.onSelectIssue?.(h.issue.id);
      });
      pinsLayer.appendChild(btn);
    }
    doc.body.appendChild(pinsLayer);
  }

  // Focus ring around the currently selected issue
  if (opts.selectedIssueId) {
    const active = positioned.find((h) => h.issue.id === opts.selectedIssueId);
    if (active) {
      const box = doc.createElement("div");
      box.id = FOCUS_ID;
      box.style.left = `${Math.max(0, active.rect.left - 4)}px`;
      box.style.top = `${Math.max(0, active.rect.top - 4)}px`;
      box.style.width = `${active.rect.width + 8}px`;
      box.style.height = `${active.rect.height + 8}px`;
      doc.body.appendChild(box);
    }
  }

  return { hotspots: positioned, domIssues };
}

/** Smoothly scrolls the storefront iframe to a spotted hotspot and highlights its focus ring. */
export function focusHotspotInDoc(
  doc: Document | null | undefined,
  hotspot: PositionedHotspot | undefined,
): void {
  if (!doc || !hotspot) return;
  const win = doc.defaultView;
  if (win) {
    const targetY = Math.max(0, hotspot.rect.top - Math.round(win.innerHeight * 0.28));
    win.scrollTo({ top: targetY, behavior: "smooth" });
  }
  const existing = doc.getElementById(FOCUS_ID) ?? doc.createElement("div");
  existing.id = FOCUS_ID;
  existing.style.left = `${Math.max(0, hotspot.rect.left - 4)}px`;
  existing.style.top = `${Math.max(0, hotspot.rect.top - 4)}px`;
  existing.style.width = `${hotspot.rect.width + 8}px`;
  existing.style.height = `${hotspot.rect.height + 8}px`;
  if (!existing.parentNode) doc.body.appendChild(existing);

  const pins = doc.querySelectorAll(`#${PINS_ID} .cs-hm-pin`);
  pins.forEach((p, idx) => {
    p.setAttribute("data-selected", idx + 1 === hotspot.index ? "true" : "false");
  });
}
