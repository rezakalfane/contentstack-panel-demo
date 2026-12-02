"use client";
// Shared Inspector drawer (SUMMIT, MAISON, VOLT; a "launchpad" theme exists for parity). Read-only: it renders data the
// layout already loaded. No fetch, no analytics, no credentials. Element inspection reads links already in the DOM.
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { INSPECTOR_THEMES, type Capability, type InspectorAsset, type InspectorData, type InspectorItem } from "./model";

type Tab = "overview" | "content" | "assets" | "locale" | "personalization" | "capabilities";
const TABS: Tab[] = ["overview", "content", "assets", "locale", "personalization", "capabilities"];

const L: Record<"en" | "fr" | "de", Record<string, string>> = {
  en: { open: "Inspector", close: "Close inspector", overview: "Overview", content: "Content", assets: "Assets", locale: "Localization", personalization: "Personalization", capabilities: "Capabilities", brand: "Brand", route: "Current route", activeLocale: "Active locale", stack: "Contentstack stack", env: "Delivery environment", inspecting: "Inspecting", onPage: "On this page", pageLevel: "Whole page", none: "No single entry for this route (listing page).", ct: "Content type", uid: "Entry UID", title: "Entry title", noAssets: "No image on this item.", src: "Image source", assetUid: "Asset UID", dims: "Dimensions", dam: "DAM reference", cms: "Delivered by", cmsYes: "Contentstack (CMS-delivered)", cmsNo: "Presentation fallback (not a CMS image)", supported: "Supported locales", avail: "Available in", missing: "Missing in", notAvail: "unknown for this route", pNone: "Not connected. This storefront resolves no experience or variant, so nothing personalised is shown.", live: "Live integration", demo: "Demonstration", planned: "Planned capability", unavailable: "not available", hero: "Hero", collection: "Collection", product: "Product", story: "Editorial story", page: "Page", noDam: "none (no DAM file linked)", inspect: "Inspect", inspectOn: "Exit inspect", inspectHint: "Inspect mode: click an element · Esc to exit", edit: "Edit in Contentstack", visualEdit: "Open in Visual Editor", editNote: "Opens the Contentstack entry editor in a new tab (sign-in and permissions required).", noEdit: "No editable entry for this element.", pzProject: "Personalize project", pzExperience: "Experience", pzAudience: "Active audience", pzVariant: "Selected variant", pzEntry: "Content entry used", pzMode: "Rendering", pzSource: "Audience source", pzDefault: "Default (control)", pzPersonalized: "Personalized variant", pzManual: "Manually selected (demo control, not behavioral targeting)", pzNone: "None selected", pzStatus: "Personalize status", pzSelect: "Demo audience", pzReset: "Reset to default", pzNote: "Demonstration control: the audience is chosen manually and sent to Contentstack Personalize as an attribute; Personalize decides the variant.", pzOff: "Not connected", pzIdle: "Connected, no audience selected", pzActive: "Evaluated by Personalize", pzEditor: "Skipped in the Visual Editor", pzError: "Evaluation failed (default shown)", pzTime: "Edge evaluation", pzNoVariant: "none" },
  fr: { open: "Inspecteur", close: "Fermer l’inspecteur", overview: "Aperçu", content: "Contenu", assets: "Médias", locale: "Localisation", personalization: "Personnalisation", capabilities: "Capacités", brand: "Marque", route: "Route actuelle", activeLocale: "Langue active", stack: "Stack Contentstack", env: "Environnement de diffusion", inspecting: "Inspection", onPage: "Sur cette page", pageLevel: "Page entière", none: "Pas d’entrée unique pour cette route (page de liste).", ct: "Type de contenu", uid: "UID de l’entrée", title: "Titre de l’entrée", noAssets: "Aucune image sur cet élément.", src: "Source de l’image", assetUid: "UID du média", dims: "Dimensions", dam: "Référence DAM", cms: "Fournie par", cmsYes: "Contentstack (via le CMS)", cmsNo: "Image de substitution (pas une image CMS)", supported: "Langues prises en charge", avail: "Disponible en", missing: "Absent en", notAvail: "inconnu pour cette route", pNone: "Non connecté. Cette vitrine ne résout aucune expérience ni variante : rien de personnalisé n’est affiché.", live: "Intégration réelle", demo: "Démonstration", planned: "Capacité prévue", unavailable: "indisponible", hero: "Bannière", collection: "Collection", product: "Produit", story: "Article éditorial", page: "Page", noDam: "aucune (aucun fichier DAM lié)", inspect: "Inspecter", inspectOn: "Quitter l’inspection", inspectHint: "Mode inspection : cliquez sur un élément · Échap pour quitter", edit: "Modifier dans Contentstack", visualEdit: "Ouvrir dans l’éditeur visuel", editNote: "Ouvre l’éditeur d’entrées Contentstack dans un nouvel onglet (connexion et droits requis).", noEdit: "Aucune entrée modifiable pour cet élément.", pzProject: "Projet Personalize", pzExperience: "Expérience", pzAudience: "Audience active", pzVariant: "Variante sélectionnée", pzEntry: "Entrée de contenu utilisée", pzMode: "Rendu", pzSource: "Origine de l’audience", pzDefault: "Par défaut (contrôle)", pzPersonalized: "Variante personnalisée", pzManual: "Choisie manuellement (démo, pas de ciblage comportemental)", pzNone: "Aucune sélection", pzStatus: "État de Personalize", pzSelect: "Audience de démo", pzReset: "Revenir au défaut", pzNote: "Contrôle de démonstration : l’audience est choisie manuellement et envoyée à Contentstack Personalize comme attribut ; Personalize décide de la variante.", pzOff: "Non connecté", pzIdle: "Connecté, aucune audience sélectionnée", pzActive: "Évalué par Personalize", pzEditor: "Ignoré dans l’éditeur visuel", pzError: "Échec de l’évaluation (défaut affiché)", pzTime: "Évaluation Edge", pzNoVariant: "aucune" },
  de: { open: "Inspektor", close: "Inspektor schließen", overview: "Übersicht", content: "Inhalt", assets: "Medien", locale: "Lokalisierung", personalization: "Personalisierung", capabilities: "Funktionen", brand: "Marke", route: "Aktuelle Route", activeLocale: "Aktive Sprache", stack: "Contentstack-Stack", env: "Auslieferungsumgebung", inspecting: "Inspektion", onPage: "Auf dieser Seite", pageLevel: "Gesamte Seite", none: "Kein einzelner Eintrag für diese Route (Listenseite).", ct: "Inhaltstyp", uid: "Eintrags-UID", title: "Eintragstitel", noAssets: "Kein Bild an diesem Element.", src: "Bildquelle", assetUid: "Asset-UID", dims: "Abmessungen", dam: "DAM-Referenz", cms: "Geliefert von", cmsYes: "Contentstack (CMS-geliefert)", cmsNo: "Platzhalterbild (kein CMS-Bild)", supported: "Unterstützte Sprachen", avail: "Verfügbar in", missing: "Fehlt in", notAvail: "für diese Route unbekannt", pNone: "Nicht verbunden. Dieser Shop löst keine Experience oder Variante auf, daher wird nichts personalisiert.", live: "Live-Integration", demo: "Demonstration", planned: "Geplante Funktion", unavailable: "nicht verfügbar", hero: "Hero", collection: "Kollektion", product: "Produkt", story: "Redaktionelle Story", page: "Seite", noDam: "keine (keine DAM-Datei verknüpft)", inspect: "Inspizieren", inspectOn: "Inspektion beenden", inspectHint: "Inspektionsmodus: Element anklicken · Esc zum Beenden", edit: "In Contentstack bearbeiten", visualEdit: "Im Visual Editor öffnen", editNote: "Öffnet den Contentstack-Eintragseditor in einem neuen Tab (Anmeldung und Rechte erforderlich).", noEdit: "Kein bearbeitbarer Eintrag für dieses Element.", pzProject: "Personalize-Projekt", pzExperience: "Experience", pzAudience: "Aktive Zielgruppe", pzVariant: "Gewählte Variante", pzEntry: "Verwendeter Inhaltseintrag", pzMode: "Darstellung", pzSource: "Quelle der Zielgruppe", pzDefault: "Standard (Kontrolle)", pzPersonalized: "Personalisierte Variante", pzManual: "Manuell gewählt (Demo, kein Verhaltens-Targeting)", pzNone: "Keine ausgewählt", pzStatus: "Personalize-Status", pzSelect: "Demo-Zielgruppe", pzReset: "Auf Standard zurücksetzen", pzNote: "Demo-Steuerung: Die Zielgruppe wird manuell gewählt und als Attribut an Contentstack Personalize gesendet; Personalize entscheidet über die Variante.", pzOff: "Nicht verbunden", pzIdle: "Verbunden, keine Zielgruppe gewählt", pzActive: "Von Personalize ausgewertet", pzEditor: "Im Visual Editor übersprungen", pzError: "Auswertung fehlgeschlagen (Standard angezeigt)", pzTime: "Edge-Auswertung", pzNoVariant: "keine" },
};

const ROUTE_KIND: Record<string, "product" | "collection" | "story"> = { products: "product", collections: "collection", stories: "story" };
type El = { item: InspectorItem; node: Element };

const CSS = `
.xi-root{font-family:var(--xi-font);color:var(--xi-fg)}
.xi-trigger{position:fixed;left:14px;bottom:14px;z-index:2147483000;display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border:1px solid var(--xi-line);background:var(--xi-bg);color:var(--xi-fg);border-radius:var(--xi-radius,999px);font:600 12px var(--xi-font);cursor:pointer;opacity:.82;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.xi-trigger:hover,.xi-trigger:focus-visible{opacity:1;outline:2px solid var(--xi-accent);outline-offset:2px}
.xi-dot{width:8px;height:8px;border-radius:50%;background:var(--xi-accent)}
.xi-back{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.45)}
.xi-drawer{position:fixed;top:0;right:0;bottom:0;z-index:2147483002;width:min(420px,100vw);display:flex;flex-direction:column;background:var(--xi-bg);color:var(--xi-fg);border-left:1px solid var(--xi-line);box-shadow:-8px 0 30px rgba(0,0,0,.35);font:14px/1.45 var(--xi-font);transform:translateX(100%);transition:transform .22s ease}
.xi-drawer[data-open=true]{transform:none}
.xi-drawer:not([data-open=true]){visibility:hidden;transition:transform .22s ease,visibility 0s .22s}
.xi-trigger[hidden]{display:none}
@media (prefers-reduced-motion:reduce){.xi-drawer{transition:none}}
.xi-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--xi-line)}
.xi-head strong{flex:1;font-size:15px}
.xi-x{border:1px solid var(--xi-line);background:transparent;color:var(--xi-fg);border-radius:var(--xi-radius,8px);width:32px;height:32px;cursor:pointer;font-size:16px}
.xi-x:focus-visible,.xi-tab:focus-visible,.xi-el:focus-visible{outline:2px solid var(--xi-accent);outline-offset:1px}
.xi-tabs{display:flex;gap:2px;overflow-x:auto;border-bottom:1px solid var(--xi-line);padding:0 8px;flex:none}
.xi-tab{flex:none;padding:10px 10px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--xi-muted);font:600 12px var(--xi-font);cursor:pointer;white-space:nowrap}
.xi-tab[aria-selected=true]{color:var(--xi-fg);border-bottom-color:var(--xi-accent)}
.xi-body{flex:1;overflow-y:auto;padding:14px;overscroll-behavior:contain}
.xi-sel{margin-bottom:12px;padding:8px 10px;border:1px solid var(--xi-line);border-radius:var(--xi-radius,8px);font-size:12px;color:var(--xi-muted)}
.xi-sel b{color:var(--xi-fg)}
.xi-row{display:grid;grid-template-columns:120px 1fr;gap:8px;padding:6px 0;border-bottom:1px solid var(--xi-line);font-size:13px}
.xi-row dt{color:var(--xi-muted)}.xi-row dd{margin:0;word-break:break-word}
.xi-mono{font-family:ui-monospace,Menlo,monospace;font-size:12px}
.xi-h{margin:16px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--xi-muted)}
.xi-els{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}
.xi-el{width:100%;text-align:left;padding:7px 9px;border:1px solid var(--xi-line);background:transparent;color:var(--xi-fg);border-radius:var(--xi-radius,8px);cursor:pointer;font:13px var(--xi-font)}
.xi-el[aria-pressed=true]{border-color:var(--xi-accent);box-shadow:inset 3px 0 0 var(--xi-accent)}
.xi-el small{color:var(--xi-muted);margin-right:6px;text-transform:uppercase;letter-spacing:.06em;font-size:10px}
.xi-badge{display:inline-block;padding:1px 8px;border-radius:99px;font:700 10px var(--xi-font);text-transform:uppercase;letter-spacing:.05em;background:var(--xi-accent);color:var(--xi-accentFg)}
.xi-badge[data-s=demo]{background:transparent;color:var(--xi-fg);border:1px dashed var(--xi-muted)}
.xi-badge[data-s=planned]{background:transparent;color:var(--xi-muted);border:1px solid var(--xi-line)}
.xi-cap{padding:10px 0;border-bottom:1px solid var(--xi-line)}.xi-cap p{margin:6px 0 0;color:var(--xi-muted);font-size:13px}
.xi-thumb{width:100%;max-height:150px;object-fit:cover;border-radius:var(--xi-radius,8px);border:1px solid var(--xi-line);margin-bottom:6px}
html[data-xi-inspect] main,html[data-xi-inspect] main *{cursor:crosshair!important}
.xi-hover{position:fixed;z-index:2147482990;pointer-events:none;border:2px solid var(--xi-accent);background:color-mix(in srgb,var(--xi-accent) 10%,transparent);border-radius:var(--xi-radius,4px)}
.xi-hover span{position:absolute;left:-2px;top:-24px;max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 8px;background:var(--xi-accent);color:var(--xi-accentFg);font:700 11px var(--xi-font);border-radius:var(--xi-radius,4px)}
.xi-hover[data-top=in] span{top:2px;left:2px}
.xi-bar{position:fixed;left:14px;bottom:14px;z-index:2147483000;display:flex;gap:6px}
.xi-bar .xi-trigger{position:static}
.xi-bar[hidden]{display:none}
.xi-trigger[aria-pressed=true]{background:var(--xi-accent);color:var(--xi-accentFg);opacity:1}
.xi-hint{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483000;padding:6px 12px;background:var(--xi-accent);color:var(--xi-accentFg);font:700 12px var(--xi-font);border-radius:var(--xi-radius,999px);box-shadow:0 2px 10px rgba(0,0,0,.3);max-width:calc(100vw - 24px)}
.xi-edit{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;background:var(--xi-accent);color:var(--xi-accentFg)!important;text-decoration:none;font:700 12px var(--xi-font);border-radius:var(--xi-radius,8px);margin-right:6px}
.xi-edit.alt{background:transparent;color:var(--xi-fg)!important;border:1px solid var(--xi-line)}
.xi-edit:focus-visible{outline:2px solid var(--xi-fg);outline-offset:2px}
.xi-aud{display:flex;flex-wrap:wrap;gap:6px}.xi-chip{padding:6px 11px;border:1px solid var(--xi-line);border-radius:var(--xi-radius,999px);color:var(--xi-fg);text-decoration:none;font:600 12px var(--xi-font)}.xi-chip[aria-current=true]{background:var(--xi-accent);color:var(--xi-accentFg);border-color:var(--xi-accent)}.xi-chip:focus-visible{outline:2px solid var(--xi-accent);outline-offset:2px}.xi-note{margin:10px 0 0;color:var(--xi-muted);font-size:12px}
.xi-actions{margin-bottom:12px}.xi-actions small{display:block;margin-top:6px;color:var(--xi-muted);font-size:11px}
[data-xi-highlight]{outline:3px solid var(--xi-hl,#8b5cf6)!important;outline-offset:-3px}
@media (max-width:520px){.xi-row{grid-template-columns:96px 1fr}.xi-bar{bottom:84px;left:10px}}
`;

function useCurrent(data: InspectorData, pathname: string) {
  const segs = pathname.split("/").filter(Boolean);
  const kind = ROUTE_KIND[segs[1]];
  const slug = segs[2];
  const page = data.items.find((i) => i.kind === "page");
  const current = !segs[1] ? page : kind && slug ? data.items.find((i) => i.kind === kind && i.slug === slug) : undefined;
  return { route: pathname || "/", current };
}

function scanElements(data: InspectorData, locale: string): El[] {
  const out: El[] = [];
  const seen = new Set<string>();
  const hero = data.items.find((i) => i.kind === "hero");
  const main = document.querySelector("main");
  if (hero && main && location.pathname.replace(/\/+$/, "") === `/${locale}` && main.firstElementChild) out.push({ item: hero, node: main.firstElementChild });
  const kinds: Record<string, "product" | "collection" | "story"> = { products: "product", collections: "collection", stories: "story" };
  document.querySelectorAll<HTMLAnchorElement>(`main a[href^="/${locale}/"]`).forEach((a) => {
    const [, , seg, slug] = new URL(a.href).pathname.split("/");
    const kind = kinds[seg];
    if (!kind || !slug || seen.has(`${kind}:${slug}`)) return;
    const it = data.items.find((i) => i.kind === kind && i.slug === slug);
    if (it) { seen.add(`${kind}:${slug}`); out.push({ item: it, node: a }); }
  });
  return out;
}

// Inspect Mode: map a DOM node (inside <main>) to the Contentstack item it renders. Uses data already on the page.
function resolveTarget(data: InspectorData, locale: string, node: Element, current?: InspectorItem): El | null {
  const main = document.querySelector("main");
  if (!main || !main.contains(node)) return null;
  const kinds: Record<string, "product" | "collection" | "story"> = { products: "product", collections: "collection", stories: "story" };
  const a = node.closest<HTMLAnchorElement>(`a[href^="/${locale}/"]`);
  if (a && main.contains(a)) {
    const [, , seg, slug] = new URL(a.href).pathname.split("/");
    const kind = kinds[seg];
    const it = kind && slug ? data.items.find((i) => i.kind === kind && i.slug === slug) : undefined;
    if (it) return { item: it, node: a };
  }
  const isHome = location.pathname.replace(/\/+$/, "") === `/${locale}`;
  const top = [...main.children].find((c) => c.contains(node));
  const hero = data.items.find((i) => i.kind === "hero");
  if (isHome && hero && top && top === main.firstElementChild) return { item: hero, node: top };
  if (current) return { item: current, node: isHome && top ? top : main };
  return null;
}

export function Inspector({ data, extraSections }: { data: InspectorData; extraSections?: { id: string; label: string; content: ReactNode }[] }) {
  const pathname = usePathname() ?? "/";
  const locale = (pathname.split("/")[1] as "en" | "fr" | "de") || data.locale;
  const t = L[locale] ?? L.en;
  const theme = INSPECTOR_THEMES[data.theme];
  const id = useId();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>("overview");
  const [els, setEls] = useState<El[]>([]);
  const [selected, setSelected] = useState<InspectorItem | null>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const hlNode = useRef<Element | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [pageUrl, setPageUrl] = useState("");
  const [framed, setFramed] = useState(false); // inside the Contentstack Live Preview / Visual Editor frame the Inspector stays out of the way
  useEffect(() => { try { setFramed(window.self !== window.top); } catch { setFramed(true); } }, []);
  useEffect(() => { setPageUrl(location.href); }, [pathname, open]);
  const [hover, setHover] = useState<{ r: DOMRect; label: string } | null>(null);

  const { route, current } = useCurrent(data, pathname);
  const item = selected ?? current ?? null;

  const clearHl = useCallback(() => { hlNode.current?.removeAttribute("data-xi-highlight"); hlNode.current = null; }, []);
  const close = useCallback(() => { setOpen(false); clearHl(); setSelected(null); }, [clearHl]);

  // Route change: reset element selection, rescan when open.
  useEffect(() => { setSelected(null); clearHl(); }, [pathname, clearHl]);
  useEffect(() => { if (open) setEls(scanElements(data, locale)); }, [open, pathname, data, locale]);


  // Inspect Mode: hover outline + label, click selects and opens the drawer. Only inside <main>; header, footer and the
  // Inspector keep working normally. Esc exits. Nothing is attached while the mode is off.
  const currentRef = useRef(current); currentRef.current = current;
  useEffect(() => {
    if (!inspecting) { setHover(null); document.documentElement.removeAttribute("data-xi-inspect"); return; }
    document.documentElement.setAttribute("data-xi-inspect", "1");
    const kindName = (k: string) => (L[locale] ?? L.en)[k] ?? k;
    let raf = 0;
    const resolve = (e: Event) => { const n = e.target as Element | null; if (!n || !(n instanceof Element) || n.closest(".xi-root")) return null; return resolveTarget(data, locale, n, currentRef.current); };
    const onMove = (e: MouseEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { const r = resolve(e); setHover(r ? { r: r.node.getBoundingClientRect(), label: `${kindName(r.item.kind)} · ${r.item.title}` } : null); });
    };
    const onClick = (e: MouseEvent) => {
      const r = resolve(e);
      if (!r) return;
      e.preventDefault(); e.stopPropagation();
      setInspecting(false);
      setSelected(r.item); setTab("content"); setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setInspecting(false); };
    const onScroll = () => setHover(null);
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("mousemove", onMove, true); document.removeEventListener("click", onClick, true); document.removeEventListener("keydown", onKey); window.removeEventListener("scroll", onScroll, true); document.documentElement.removeAttribute("data-xi-inspect"); setHover(null); };
  }, [inspecting, data, locale]);

  // Scroll lock + Escape + focus trap + focus return.
  useEffect(() => {
    if (!open) return;
    const body = document.body;
    const prevOverflow = body.style.overflow, prevPad = body.style.paddingRight;
    const sbw = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (sbw > 0) body.style.paddingRight = `${sbw}px`;
    const el = drawer.current;
    el?.querySelector<HTMLElement>(".xi-x")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !el) return;
      const f = [...el.querySelectorAll<HTMLElement>("button,a[href],[tabindex]:not([tabindex='-1'])")].filter((n) => !n.hasAttribute("disabled"));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    const trg = trigger.current;
    return () => { document.removeEventListener("keydown", onKey); body.style.overflow = prevOverflow; body.style.paddingRight = prevPad; trg?.focus(); };
  }, [open, close]);

  function pick(e: El | null) {
    clearHl();
    if (!e) { setSelected(null); return; }
    setSelected(e.item);
    e.node.setAttribute("data-xi-highlight", "1");
    hlNode.current = e.node;
    e.node.scrollIntoView({ block: "center", behavior: "auto" });
    setTab("content");
  }

  const vars = useMemo(() => ({ "--xi-bg": theme.bg, "--xi-fg": theme.fg, "--xi-muted": theme.muted, "--xi-line": theme.line, "--xi-accent": theme.accent, "--xi-accentFg": theme.accentFg, "--xi-font": theme.font, "--xi-radius": `${theme.radius}px`, "--xi-hl": theme.accent === "#111111" ? "#b45309" : theme.accent } as React.CSSProperties), [theme]);
  const kindLabel = (k: string) => t[k] ?? k;
  const R = (k: string, v: ReactNode, mono = false) => (<div className="xi-row" key={k}><dt>{k}</dt><dd className={mono ? "xi-mono" : undefined}>{v}</dd></div>);

  function assetBlock(a: InspectorAsset) {
    return (
      <div key={a.path} style={{ marginBottom: 14 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="xi-thumb" src={a.url} alt="" />
        <dl style={{ margin: 0 }}>
          {R(t.src, a.url, true)}
          {R(t.assetUid, a.uid ?? t.unavailable, true)}
          {R(t.dims, a.width && a.height ? `${a.width} × ${a.height}` : t.unavailable)}
          {R(t.dam, a.dam ? `${data.brand}-assets / main · ${a.uid}` : t.noDam, true)}
          {R(t.cms, a.cms ? t.cmsYes : t.cmsNo)}
        </dl>
      </div>
    );
  }

  const visualUrl = (it: InspectorItem) => data.edit?.visualEditor && it.uid && pageUrl
    ? `https://${data.edit.appHost}/#!/stack/${data.edit.stackKey}/visual-editor?${new URLSearchParams({ environment: data.edit.environment, "target-url": pageUrl, locale: data.locales.find((l) => l.code === locale)?.cs ?? "", entry_uid: it.uid, content_type_uid: it.contentType })}`
    : null;
  const actions = item ? (
    <div className="xi-actions">
      {item.editUrl ? (<>
        {visualUrl(item) && <a className="xi-edit" href={visualUrl(item)!} target="_blank" rel="noopener noreferrer">{t.visualEdit} ↗</a>}
        <a className={`xi-edit${visualUrl(item) ? " alt" : ""}`} href={item.editUrl} target="_blank" rel="noopener noreferrer">{t.edit} ↗</a>
        <small>{t.editNote}</small>
      </>) : <small>{t.noEdit}</small>}
    </div>
  ) : null;

  const assetsLive = item ? item.assets.some((a) => a.cms) : false;
  const caps: Capability[] = data.capabilities.map((c) => (c.id === "assets" && item ? { ...c, status: assetsLive ? "live" : item.assets.length ? "demo" : c.status } : c));

  let body: ReactNode = null;
  if (tab === "overview") {
    body = (<>
      <dl style={{ margin: 0 }}>
        {R(t.brand, data.brand.toUpperCase())}
        {R(t.route, route, true)}
        {R(t.activeLocale, `${locale.toUpperCase()} (${data.locales.find((l) => l.code === locale)?.cs})`)}
        {R(t.stack, `${data.stack.label} · ${data.stack.region}`)}
        {R(t.env, data.environment, true)}
      </dl>
      <div className="xi-h">{t.onPage}</div>
      {els.length === 0 ? <div style={{ color: theme.muted, fontSize: 13 }}>—</div> : (
        <ul className="xi-els">
          <li><button className="xi-el" aria-pressed={!selected} onClick={() => pick(null)}><small>{t.pageLevel}</small>{current?.title ?? route}</button></li>
          {els.map((e) => (<li key={`${e.item.kind}:${e.item.slug ?? e.item.uid}`}><button className="xi-el" aria-pressed={selected === e.item} onClick={() => pick(e)}><small>{kindLabel(e.item.kind)}</small>{e.item.title}</button></li>))}
        </ul>
      )}
    </>);
  } else if (tab === "content") {
    body = item ? (<dl style={{ margin: 0 }}>
      {R(t.ct, item.contentType, true)}
      {R(t.uid, item.uid ?? t.unavailable, true)}
      {R(t.title, item.title)}
      {item.fields.map((f) => R(f.k, f.v))}
    </dl>) : <div>{t.none}</div>;
  } else if (tab === "assets") {
    body = item && item.assets.length ? <>{item.assets.map(assetBlock)}</> : <div>{item ? t.noAssets : t.none}</div>;
  } else if (tab === "locale") {
    const avail = item?.locales ?? null;
    body = (<dl style={{ margin: 0 }}>
      {R(t.activeLocale, `${locale.toUpperCase()} (${data.locales.find((l) => l.code === locale)?.cs})`)}
      {R(t.supported, data.locales.map((l) => l.code.toUpperCase()).join(" / "))}
      {R(t.avail, avail ? (avail.length ? avail.join(", ") : t.unavailable) : t.notAvail)}
      {avail && avail.length < data.locales.length ? R(t.missing, data.locales.filter((l) => !avail.includes(l.cs)).map((l) => l.cs).join(", ")) : null}
    </dl>);
  } else if (tab === "personalization") {
    const pz = data.personalization;
    const statusText = (x: string) => ({ off: t.pzOff, idle: t.pzIdle, active: t.pzActive, editor: t.pzEditor, error: t.pzError } as Record<string, string>)[x] ?? x;
    const link = (key: string) => `${pathname}?audience=${key}`;
    body = !pz ? (<div><span className="xi-badge" data-s="planned">{t.planned}</span><p>{t.pNone}</p></div>) : (<div>
      <div className="xi-h" style={{ marginTop: 0 }}>{t.pzSelect}</div>
      <div className="xi-aud" role="group" aria-label={t.pzSelect}>
        <a className="xi-chip" href={link("default")} aria-current={!pz.activeAudience}>Default</a>
        {pz.audiences.map((a) => (<a key={a.key} className="xi-chip" href={link(a.key)} aria-current={pz.activeAudience === a.key}>{a.name}</a>))}
      </div>
      <p className="xi-note">{t.pzNote}</p>
      <dl style={{ margin: "8px 0 0" }}>
        {R(t.pzStatus, statusText(pz.status))}
        {R(t.pzProject, pz.project ?? t.unavailable)}
        {R(t.pzExperience, pz.experience ?? t.unavailable)}
        {R(t.pzAudience, pz.audiences.find((a) => a.key === pz.activeAudience)?.name ?? t.pzNone)}
        {R(t.pzSource, pz.source === "manual" ? t.pzManual : t.pzNone)}
        {R(t.pzVariant, pz.variant ? `${pz.variant.name} · ${pz.variant.alias}` : t.pzNoVariant, true)}
        {R(t.pzEntry, pz.entry ? `${pz.entry.contentType} · ${pz.entry.uid}` : t.unavailable, true)}
        {R(t.pzMode, pz.mode === "personalized" ? t.pzPersonalized : t.pzDefault)}
        {pz.evaluatedMs !== null ? R(t.pzTime, `${pz.evaluatedMs} ms`) : null}
      </dl>
      <p style={{ marginTop: 12 }}><a className="xi-edit alt" href={link("default")}>{t.pzReset}</a></p>
    </div>);
  } else if (tab === "capabilities") {
    body = <div>{caps.map((c) => (<div className="xi-cap" key={c.id}><strong>{c.label}</strong> <span className="xi-badge" data-s={c.status}>{t[c.status]}</span><p>{c.note}</p></div>))}</div>;
  } else {
    body = extraSections?.find((s) => s.id === tab)?.content ?? null;
  }

  if (framed) return null;
  return (
    <div className="xi-root" style={vars}>
      <style>{CSS}</style>
      {(
        <div className="xi-bar" hidden={open}>
          <button type="button" className="xi-trigger" aria-pressed={inspecting} onClick={() => { setInspecting((v) => !v); }} title={t.inspectHint}>
            {inspecting ? t.inspectOn : t.inspect}
          </button>
          <button ref={trigger} type="button" className="xi-trigger" aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => { setInspecting(false); setOpen(true); }}>
            <span className="xi-dot" aria-hidden /> {t.open}
          </button>
        </div>
      )}
      {inspecting && !open && <div className="xi-hint" role="status">{t.inspectHint}</div>}
      {inspecting && hover && <div className="xi-hover" data-top={hover.r.top < 28 ? "in" : undefined} style={{ left: hover.r.left, top: hover.r.top, width: hover.r.width, height: hover.r.height }} aria-hidden><span>{hover.label}</span></div>}
      {open && <div className="xi-back" onClick={close} aria-hidden />}
      <div ref={drawer} id={id} className="xi-drawer" role="dialog" aria-modal="true" aria-label={`${data.brand.toUpperCase()} ${t.open}`} data-open={open} aria-hidden={!open}>
        <div className="xi-head"><strong>{data.brand.toUpperCase()} · {t.open}</strong><button type="button" className="xi-edit alt" style={{ margin: 0 }} onClick={() => { close(); setInspecting(true); }}>{t.inspect}</button><button type="button" className="xi-x" aria-label={t.close} onClick={close}>✕</button></div>
        <div className="xi-tabs" role="tablist">
          {[...TABS.map((k) => ({ id: k as string, label: t[k] })), ...(extraSections ?? []).map((s) => ({ id: s.id, label: s.label }))].map((x) => (
            <button key={x.id} role="tab" type="button" className="xi-tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)}>{x.label}</button>
          ))}
        </div>
        <div className="xi-body" role="tabpanel">
          {tab !== "overview" && tab !== "capabilities" && tab !== "personalization" && item ? <div className="xi-sel">{t.inspecting}: <b>{kindLabel(item.kind)} · {item.title}</b></div> : null}
          {tab !== "overview" && tab !== "capabilities" && tab !== "personalization" ? actions : null}
          {body}
        </div>
      </div>
    </div>
  );
}
