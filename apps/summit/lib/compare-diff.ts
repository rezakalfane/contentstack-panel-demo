// Client-side same-origin visual DOM diff engine for Compare Website.
// Mirrors Contentstack's native "Highlight Differences" styling:
//   - Left pane (Before / removed or replaced): red-tinted strikethrough text + red outlines on removed cards / changed media
//   - Right pane (After / added or updated): green-tinted underlined text + green outlines on added cards / changed media
//
// React-safe: preserves every replaced Text node reference in a WeakMap per Document and restores the exact original
// Text nodes before any release/audience/toggle update so React fiber text updates never detach or desync.

export type DiffSegment = {
  text: string;
  changed: boolean;
};

export type TokenDiffResult = {
  changed: boolean;
  left: DiffSegment[];
  right: DiffSegment[];
};

const STYLE_ID = "cs-compare-diff-style";
const DIFF_CSS = `
.cs-diff-wrap{display:inline !important}
.cs-diff-del{
  background:rgba(214,36,0,.18);
  text-decoration:line-through;
  text-decoration-color:#D62400;
  text-decoration-thickness:max(1.5px,0.075em);
  border-radius:2px;
  box-decoration-break:clone;
  -webkit-box-decoration-break:clone;
}
.cs-diff-del[data-cs-diff-dark="1"]{
  background:rgba(214,36,0,.34);
  text-decoration-color:#EF4444;
}
.cs-diff-ins{
  background:rgba(0,122,82,.16);
  border-bottom:2px solid #007A52;
  border-radius:2px 2px 0 0;
  box-decoration-break:clone;
  -webkit-box-decoration-break:clone;
}
.cs-diff-ins[data-cs-diff-dark="1"]{
  background:rgba(0,148,96,.30);
  border-bottom-color:#22C55E;
}
.cs-diff-box-del{
  outline:2px solid #D62400 !important;
  outline-offset:-2px !important;
  box-shadow:inset 0 0 0 2px rgba(214,36,0,.12) !important;
}
.cs-diff-box-ins{
  outline:2px solid #007A52 !important;
  outline-offset:-2px !important;
  box-shadow:inset 0 0 0 2px rgba(0,122,82,.12) !important;
}
.cs-diff-media-del{
  outline:2.5px solid #D62400 !important;
  outline-offset:-2.5px !important;
}
.cs-diff-media-ins{
  outline:2.5px solid #007A52 !important;
  outline-offset:-2.5px !important;
}
`;

type SavedTextSwap = {
  wrap: HTMLElement;
  origText: Text;
};

type DocDiffState = {
  swaps: SavedTextSwap[];
  outlined: Array<{ el: HTMLElement; cls: string }>;
};

const docStateMap = new WeakMap<Document, DocDiffState>();

function normalizeSpace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function mergeSegments(parts: DiffSegment[]): DiffSegment[] {
  const out: DiffSegment[] = [];
  for (const p of parts) {
    if (!p.text) continue;
    const prev = out[out.length - 1];
    if (prev && prev.changed === p.changed) {
      prev.text += p.text;
    } else {
      out.push({ text: p.text, changed: p.changed });
    }
  }
  // Bridge whitespace sitting between two changed runs so highlights & strikethrough stay continuous across phrases.
  const bridged: DiffSegment[] = [];
  for (let i = 0; i < out.length; i++) {
    const cur = out[i];
    const prev = bridged[bridged.length - 1];
    const next = out[i + 1];
    if (!cur.changed && /^\s+$/.test(cur.text) && prev?.changed && next?.changed) {
      prev.text += cur.text;
    } else if (prev && prev.changed === cur.changed) {
      prev.text += cur.text;
    } else {
      bridged.push({ ...cur });
    }
  }
  return bridged;
}

/**
 * Pure word-level LCS diff preserving original whitespace.
 * Shared words stay unhighlighted (e.g. "for" in "selected for your interests" vs "equipped for winter tours").
 */
export function diffTokens(before: string, after: string): TokenDiffResult {
  if (normalizeSpace(before) === normalizeSpace(after)) {
    return {
      changed: false,
      left: [{ text: before, changed: false }],
      right: [{ text: after, changed: false }],
    };
  }

  const aToks = before.match(/\S+|\s+/g) ?? [];
  const bToks = after.match(/\S+|\s+/g) ?? [];

  // Extract indices of non-whitespace word tokens for LCS matching
  const aWordIdx: number[] = [];
  const bWordIdx: number[] = [];
  for (let i = 0; i < aToks.length; i++) if (!/^\s+$/.test(aToks[i])) aWordIdx.push(i);
  for (let j = 0; j < bToks.length; j++) if (!/^\s+$/.test(bToks[j])) bWordIdx.push(j);

  const m = aWordIdx.length;
  const n = bWordIdx.length;

  // Guard against extreme paragraph lengths
  if (m === 0 || n === 0 || m * n > 25_000) {
    return {
      changed: true,
      left: before ? [{ text: before, changed: true }] : [],
      right: after ? [{ text: after, changed: true }] : [],
    };
  }

  const dp = new Uint16Array((m + 1) * (n + 1));
  const cols = n + 1;
  for (let i = m - 1; i >= 0; i--) {
    const aWord = aToks[aWordIdx[i]];
    for (let j = n - 1; j >= 0; j--) {
      if (aWord === bToks[bWordIdx[j]]) {
        dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
      } else {
        const down = dp[(i + 1) * cols + j];
        const right = dp[i * cols + (j + 1)];
        dp[i * cols + j] = down >= right ? down : right;
      }
    }
  }

  const matchedA = new Set<number>();
  const matchedB = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (aToks[aWordIdx[i]] === bToks[bWordIdx[j]]) {
      matchedA.add(aWordIdx[i]);
      matchedB.add(bWordIdx[j]);
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
      i++;
    } else {
      j++;
    }
  }

  const leftRaw: DiffSegment[] = aToks.map((t, idx) => ({
    text: t,
    changed: !/^\s+$/.test(t) && !matchedA.has(idx),
  }));
  const rightRaw: DiffSegment[] = bToks.map((t, idx) => ({
    text: t,
    changed: !/^\s+$/.test(t) && !matchedB.has(idx),
  }));

  return {
    changed: true,
    left: mergeSegments(leftRaw),
    right: mergeSegments(rightRaw),
  };
}

function isLightTextColor(el: HTMLElement): boolean {
  try {
    const win = el.ownerDocument.defaultView;
    if (!win) return false;
    const color = win.getComputedStyle(el).color;
    const m = color.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/);
    if (!m) return false;
    const r = Number(m[1]) / 255;
    const g = Number(m[2]) / 255;
    const b = Number(m[3]) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.6;
  } catch {
    return false;
  }
}

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = DIFF_CSS;
  (doc.head ?? doc.documentElement).appendChild(style);
}

function getState(doc: Document): DocDiffState {
  let st = docStateMap.get(doc);
  if (!st) {
    st = { swaps: [], outlined: [] };
    docStateMap.set(doc, st);
  }
  return st;
}

/**
 * Restores all wrapped Text nodes (exact original Text node references!) and removes diff outlines.
 * Safe to call repeatedly or on partially unloaded iframes.
 */
export function clearCompareDiff(doc: Document | null | undefined): void {
  if (!doc) return;
  const st = docStateMap.get(doc);
  if (st) {
    for (let i = st.swaps.length - 1; i >= 0; i--) {
      const { wrap, origText } = st.swaps[i];
      try {
        if (wrap.parentNode) {
          wrap.parentNode.replaceChild(origText, wrap);
        }
      } catch {
        /* ignore detached */
      }
    }
    for (const { el, cls } of st.outlined) {
      try {
        el.classList.remove(cls);
      } catch {
        /* ignore */
      }
    }
    st.swaps = [];
    st.outlined = [];
  }
}

function addOutline(doc: Document, el: HTMLElement, cls: string): void {
  if (el.classList.contains(cls)) return;
  el.classList.add(cls);
  getState(doc).outlined.push({ el, cls });
}

function wrapTextNode(doc: Document, textNode: Text, segments: DiffSegment[], side: "left" | "right"): void {
  const parent = textNode.parentElement;
  if (!parent) return;
  if (parent.closest("[data-cs-diff-wrap='1']")) return;
  if (!segments.some((s) => s.changed)) return;

  const dark = isLightTextColor(parent);
  const cls = side === "left" ? "cs-diff-del" : "cs-diff-ins";

  const wrap = doc.createElement("span");
  wrap.className = "cs-diff-wrap";
  wrap.setAttribute("data-cs-diff-wrap", "1");

  for (const seg of segments) {
    if (!seg.text) continue;
    if (seg.changed) {
      const mark = doc.createElement("span");
      mark.className = cls;
      if (dark) mark.setAttribute("data-cs-diff-dark", "1");
      mark.textContent = seg.text;
      wrap.appendChild(mark);
    } else {
      wrap.appendChild(doc.createTextNode(seg.text));
    }
  }

  parent.replaceChild(wrap, textNode);
  getState(doc).swaps.push({ wrap, origText: textNode });
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "PATH", "IFRAME", "CANVAS", "VIDEO", "AUDIO"]);

// Cross-realm safe (iframe elements have their own window.HTMLElement prototype, so `instanceof HTMLElement` is false!)
function isElement(node: Node | null | undefined): node is HTMLElement {
  return Boolean(node && node.nodeType === 1);
}

function isSkippedElement(el: HTMLElement): boolean {
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.hasAttribute("data-cs-diff-wrap")) return true;
  const cls = typeof el.className === "string" ? el.className : "";
  if (/\b(xi-|tt-|nextjs-)/.test(cls)) return true;
  return false;
}

function collectTextNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      let cur: HTMLElement | null = parent;
      while (cur && cur !== root.parentElement) {
        if (isSkippedElement(cur)) return NodeFilter.FILTER_REJECT;
        cur = cur.parentElement;
      }
      const val = node.nodeValue ?? "";
      return val.trim().length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  let cur = walker.nextNode();
  while (cur) {
    nodes.push(cur as Text);
    cur = walker.nextNode();
  }
  return nodes;
}

function markAllText(doc: Document, root: HTMLElement, side: "left" | "right"): number {
  const nodes = collectTextNodes(root);
  let count = 0;
  for (const tn of nodes) {
    const val = tn.nodeValue ?? "";
    if (!val.trim()) continue;
    wrapTextNode(doc, tn, [{ text: val, changed: true }], side);
    count++;
  }
  return count;
}

function normalizedUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw.trim().replace(/^url\(["']?/, "").replace(/["']?\)$/, "");
  if (!cleaned || cleaned === "none") return "";
  try {
    const u = new URL(cleaned, "http://localhost");
    // Ignore transient query parameters (like Next.js image optimization timestamps) while keeping actual image path/url
    const inner = u.searchParams.get("url");
    if (inner) return decodeURIComponent(inner).split("?")[0];
    return u.pathname;
  } catch {
    return cleaned.split("?")[0];
  }
}

type MediaRef = { el: HTMLElement; src: string };

function collectMedia(root: HTMLElement): MediaRef[] {
  const out: MediaRef[] = [];
  const imgs = Array.from(root.querySelectorAll("img"));
  for (const img of imgs) {
    if (isSkippedElement(img)) continue;
    const src = normalizedUrl(img.currentSrc || img.getAttribute("src"));
    if (src) out.push({ el: img, src });
  }
  // Also catch CSS background-image heroes (e.g., .hero-bg, .m-hero, .v-hero)
  const bgCandidates = Array.from(root.querySelectorAll<HTMLElement>("[style*='background'], [class*='hero']"));
  const seen = new Set<HTMLElement>();
  for (const el of bgCandidates) {
    if (seen.has(el) || isSkippedElement(el)) continue;
    seen.add(el);
    try {
      const bg = el.ownerDocument.defaultView?.getComputedStyle(el).backgroundImage;
      if (bg && bg.includes("url(")) {
        const m = bg.match(/url\(([^)]+)\)/);
        const src = normalizedUrl(m?.[1]);
        if (src) out.push({ el, src });
      }
    } catch {
      /* ignore */
    }
  }
  return out;
}

function getCardIdentity(el: HTMLElement): string {
  const link = el.tagName === "A" ? el : el.querySelector<HTMLAnchorElement>("a[href]");
  if (link) {
    const href = link.getAttribute("href")?.split("?")[0] ?? "";
    if (href && href !== "#" && href !== "/") return `href:${href}`;
  }
  const heading = el.querySelector("h1,h2,h3,h4,strong");
  if (heading?.textContent?.trim()) return `h:${normalizeSpace(heading.textContent).toLowerCase()}`;
  const img = el.querySelector("img");
  const src = normalizedUrl(img?.getAttribute("src"));
  if (src) return `img:${src}`;
  return "";
}

function isCardGrid(el: HTMLElement): boolean {
  const kids = Array.from(el.children).filter((c): c is HTMLElement => isElement(c) && !isSkippedElement(c));
  if (kids.length < 2) return false;
  // Require at least 2 kids that look like distinct link/product/story/collection cards
  let withIdentity = 0;
  const tag0 = kids[0].tagName;
  let sameTag = 0;
  for (const k of kids) {
    if (k.tagName === tag0) sameTag++;
    if (getCardIdentity(k)) withIdentity++;
  }
  if (sameTag < kids.length || withIdentity < 2) return false;
  // Verify container actually looks like a grid/list rather than a whole <main>
  const tag = el.tagName;
  if (tag === "MAIN" || tag === "BODY") return false;
  const cls = typeof el.className === "string" ? el.className : "";
  if (/(grid|cards|tiles|list|row|products|collections|stories)/i.test(cls)) return true;
  try {
    const display = el.ownerDocument.defaultView?.getComputedStyle(el).display ?? "";
    return display === "grid" || display === "flex";
  } catch {
    return false;
  }
}

function diffTextElementPair(
  leftDoc: Document,
  rightDoc: Document,
  leftNodes: Text[],
  rightNodes: Text[],
): number {
  let diffs = 0;
  // Align text nodes by parent tag + class signature using LCS so inserted badges/tags don't shift everything
  const sig = (tn: Text) => {
    const p = tn.parentElement;
    if (!p) return "";
    const cls = typeof p.className === "string" ? p.className.split(/\s+/).slice(0, 2).join(".") : "";
    return `${p.tagName}:${cls}`;
  };

  const m = leftNodes.length;
  const n = rightNodes.length;

  // Fast path: identical count and matching signatures
  const paired: Array<[Text | null, Text | null]> = [];
  if (m === n && leftNodes.every((ln, idx) => sig(ln) === sig(rightNodes[idx]))) {
    for (let i = 0; i < m; i++) paired.push([leftNodes[i], rightNodes[i]]);
  } else if (m * n <= 12_000) {
    const dp = new Uint16Array((m + 1) * (n + 1));
    const cols = n + 1;
    for (let i = m - 1; i >= 0; i--) {
      const sa = sig(leftNodes[i]);
      const ta = normalizeSpace(leftNodes[i].nodeValue ?? "");
      for (let j = n - 1; j >= 0; j--) {
        const sb = sig(rightNodes[j]);
        const tb = normalizeSpace(rightNodes[j].nodeValue ?? "");
        const score = ta === tb ? 3 : sa === sb ? 1 : 0;
        if (score > 0) {
          const diag = dp[(i + 1) * cols + (j + 1)] + score;
          const down = dp[(i + 1) * cols + j];
          const right = dp[i * cols + (j + 1)];
          dp[i * cols + j] = Math.max(diag, down, right);
        } else {
          dp[i * cols + j] = Math.max(dp[(i + 1) * cols + j], dp[i * cols + (j + 1)]);
        }
      }
    }
    let i = 0;
    let j = 0;
    while (i < m || j < n) {
      if (i < m && j < n) {
        const sa = sig(leftNodes[i]);
        const sb = sig(rightNodes[j]);
        const ta = normalizeSpace(leftNodes[i].nodeValue ?? "");
        const tb = normalizeSpace(rightNodes[j].nodeValue ?? "");
        const score = ta === tb ? 3 : sa === sb ? 1 : 0;
        if (score > 0 && dp[i * cols + j] === dp[(i + 1) * cols + (j + 1)] + score) {
          paired.push([leftNodes[i], rightNodes[j]]);
          i++;
          j++;
          continue;
        }
      }
      if (i < m && (j >= n || dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)])) {
        paired.push([leftNodes[i], null]);
        i++;
      } else if (j < n) {
        paired.push([null, rightNodes[j]]);
        j++;
      }
    }
  } else {
    const max = Math.max(m, n);
    for (let i = 0; i < max; i++) paired.push([leftNodes[i] ?? null, rightNodes[i] ?? null]);
  }

  for (const [ln, rn] of paired) {
    if (ln && rn) {
      const a = ln.nodeValue ?? "";
      const b = rn.nodeValue ?? "";
      if (normalizeSpace(a) !== normalizeSpace(b)) {
        const res = diffTokens(a, b);
        if (res.changed) {
          wrapTextNode(leftDoc, ln, res.left, "left");
          wrapTextNode(rightDoc, rn, res.right, "right");
          diffs++;
        }
      }
    } else if (ln) {
      wrapTextNode(leftDoc, ln, [{ text: ln.nodeValue ?? "", changed: true }], "left");
      diffs++;
    } else if (rn) {
      wrapTextNode(rightDoc, rn, [{ text: rn.nodeValue ?? "", changed: true }], "right");
      diffs++;
    }
  }
  return diffs;
}

function diffContainerPair(
  leftDoc: Document,
  rightDoc: Document,
  leftEl: HTMLElement,
  rightEl: HTMLElement,
): number {
  let diffs = 0;

  // Check if both contain a recognizable card grid (e.g., product cards / collection tiles / story cards)
  const leftGrids = Array.from(leftEl.querySelectorAll<HTMLElement>("*")).filter(
    (el) => !isSkippedElement(el) && isCardGrid(el),
  );
  const rightGrids = Array.from(rightEl.querySelectorAll<HTMLElement>("*")).filter(
    (el) => !isSkippedElement(el) && isCardGrid(el),
  );

  // Track elements already diffed inside card grids so we don't double-diff them
  const handledLeft = new Set<HTMLElement>();
  const handledRight = new Set<HTMLElement>();

  const gridPairs = Math.min(leftGrids.length, rightGrids.length);
  for (let g = 0; g < gridPairs; g++) {
    const lg = leftGrids[g];
    const rg = rightGrids[g];
    // Skip nested grids already covered by an ancestor grid
    if (Array.from(handledLeft).some((h) => h.contains(lg))) continue;
    handledLeft.add(lg);
    handledRight.add(rg);

    const lCards = Array.from(lg.children).filter((c): c is HTMLElement => isElement(c) && !isSkippedElement(c));
    const rCards = Array.from(rg.children).filter((c): c is HTMLElement => isElement(c) && !isSkippedElement(c));

    const rById = new Map<string, HTMLElement[]>();
    for (const rc of rCards) {
      const id = getCardIdentity(rc);
      if (!id) continue;
      const list = rById.get(id) ?? [];
      list.push(rc);
      rById.set(id, list);
    }

    const matchedRight = new Set<HTMLElement>();
    const unmatchedLeft: HTMLElement[] = [];

    for (const lc of lCards) {
      const id = getCardIdentity(lc);
      const list = id ? rById.get(id) : undefined;
      const match = list?.find((c) => !matchedRight.has(c));
      if (match) {
        matchedRight.add(match);
        diffs += diffTextElementPair(leftDoc, rightDoc, collectTextNodes(lc), collectTextNodes(match));
        const lm = collectMedia(lc);
        const rm = collectMedia(match);
        for (let k = 0; k < Math.max(lm.length, rm.length); k++) {
          if (lm[k]?.src !== rm[k]?.src) {
            if (lm[k]) addOutline(leftDoc, lm[k].el, "cs-diff-media-del");
            if (rm[k]) addOutline(rightDoc, rm[k].el, "cs-diff-media-ins");
            diffs++;
          }
        }
      } else {
        unmatchedLeft.push(lc);
      }
    }

    for (const lc of unmatchedLeft) {
      addOutline(leftDoc, lc, "cs-diff-box-del");
      diffs += markAllText(leftDoc, lc, "left");
    }
    for (const rc of rCards) {
      if (!matchedRight.has(rc)) {
        addOutline(rightDoc, rc, "cs-diff-box-ins");
        diffs += markAllText(rightDoc, rc, "right");
      }
    }
  }

  // Diff all remaining text nodes outside handled grids
  const filterUnhandled = (nodes: Text[], handled: Set<HTMLElement>) =>
    nodes.filter((tn) => {
      const p = tn.parentElement;
      if (!p) return false;
      for (const h of handled) if (h.contains(p)) return false;
      return true;
    });

  const remLeft = filterUnhandled(collectTextNodes(leftEl), handledLeft);
  const remRight = filterUnhandled(collectTextNodes(rightEl), handledRight);
  diffs += diffTextElementPair(leftDoc, rightDoc, remLeft, remRight);

  // Diff remaining media (e.g., hero background images / standalone banners) outside handled grids
  const filterMedia = (items: MediaRef[], handled: Set<HTMLElement>) =>
    items.filter((m) => {
      for (const h of handled) if (h.contains(m.el)) return false;
      return true;
    });
  const lMedia = filterMedia(collectMedia(leftEl), handledLeft);
  const rMedia = filterMedia(collectMedia(rightEl), handledRight);
  for (let k = 0; k < Math.max(lMedia.length, rMedia.length); k++) {
    if (lMedia[k]?.src !== rMedia[k]?.src) {
      if (lMedia[k]) addOutline(leftDoc, lMedia[k].el, "cs-diff-media-del");
      if (rMedia[k]) addOutline(rightDoc, rMedia[k].el, "cs-diff-media-ins");
      diffs++;
    }
  }

  return diffs;
}

function sectionSignature(el: HTMLElement): string {
  const inner = el.querySelector<HTMLElement>("section, article, [class*='hero'], [class*='band'], [class*='grid'], [class*='story'], [class*='feature'], [class*='showcase']");
  const target = inner ?? el;
  const cls = typeof target.className === "string"
    ? target.className
        .split(/\s+/)
        .filter((c) => c && !c.startsWith("tt-") && !c.startsWith("cs-diff-"))
        .slice(0, 3)
        .join(".")
    : "";
  const firstHeading = target.querySelector("h1,h2")?.tagName ?? "";
  // Distinguish multiple story feature sections (e.g., original story vs newly added Wild Vanoise) by story slug
  const storyHref = target.querySelector<HTMLAnchorElement>("a[href*='/stories/']")?.getAttribute("href")?.split("?")[0] ?? "";
  if (storyHref) return `${target.tagName}:${cls}:story:${storyHref}`;
  // Distinguish sections that have a card grid (.cards / .tiles) from plain sections
  const hasTiles = target.querySelector(".tiles") ? ":tiles" : "";
  const hasCards = target.querySelector(".cards") ? ":cards" : "";
  const hasFeatures = target.querySelector(".features") ? ":features" : "";
  return `${target.tagName}:${cls}:${firstHeading}${hasTiles}${hasCards}${hasFeatures}`;
}

/**
 * Computes and paints Contentstack-style visual differences across two same-origin iframe Documents.
 * Returns the number of detected differences.
 */
export function applyCompareDiff(
  leftDoc: Document | null | undefined,
  rightDoc: Document | null | undefined,
): number {
  if (!leftDoc || !rightDoc) return 0;

  clearCompareDiff(leftDoc);
  clearCompareDiff(rightDoc);
  ensureStyle(leftDoc);
  ensureStyle(rightDoc);

  const leftRoot = leftDoc.querySelector<HTMLElement>("main") ?? leftDoc.body;
  const rightRoot = rightDoc.querySelector<HTMLElement>("main") ?? rightDoc.body;
  if (!leftRoot || !rightRoot) return 0;

  const leftSections = Array.from(leftRoot.children).filter(
    (c): c is HTMLElement => isElement(c) && !isSkippedElement(c),
  );
  const rightSections = Array.from(rightRoot.children).filter(
    (c): c is HTMLElement => isElement(c) && !isSkippedElement(c),
  );

  // Align top-level sections with LCS on structural signature so inserted sections (like Wild Vanoise) don't shift neighbors
  const m = leftSections.length;
  const n = rightSections.length;
  const dp = new Uint16Array((m + 1) * (n + 1));
  const cols = n + 1;
  for (let i = m - 1; i >= 0; i--) {
    const sa = sectionSignature(leftSections[i]);
    for (let j = n - 1; j >= 0; j--) {
      if (sa === sectionSignature(rightSections[j])) {
        dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
      } else {
        dp[i * cols + j] = Math.max(dp[(i + 1) * cols + j], dp[i * cols + (j + 1)]);
      }
    }
  }

  let i = 0;
  let j = 0;
  let totalDiffs = 0;
  while (i < m || j < n) {
    if (
      i < m &&
      j < n &&
      sectionSignature(leftSections[i]) === sectionSignature(rightSections[j]) &&
      dp[i * cols + j] === dp[(i + 1) * cols + (j + 1)] + 1
    ) {
      totalDiffs += diffContainerPair(leftDoc, rightDoc, leftSections[i], rightSections[j]);
      i++;
      j++;
    } else if (i < m && (j >= n || dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)])) {
      addOutline(leftDoc, leftSections[i], "cs-diff-box-del");
      totalDiffs += markAllText(leftDoc, leftSections[i], "left");
      i++;
    } else if (j < n) {
      addOutline(rightDoc, rightSections[j], "cs-diff-box-ins");
      totalDiffs += markAllText(rightDoc, rightSections[j], "right");
      j++;
    }
  }

  return totalDiffs;
}
