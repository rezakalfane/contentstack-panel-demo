"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { INSPECTOR_ACTIVITY_EVENT, INSPECTOR_BUFFER_MAX, newActivityId, type InspectorActivity } from "@/lib/inspector/instrumentation";
import type { InspectorServerState } from "@/lib/inspector/state";
import { readConsent, setConsent } from "./LyticsTracker";
import { InspectorOverlay, type OverlaySettings, type OverlayZone } from "./InspectorOverlay";
import { inspectorT } from "@/lib/inspector/i18n";
import { slotMeta } from "@/lib/inspector/slots";
import catalog from "@/lib/inspector/catalog.json";

// Experience Inspector (demo mode). Read-only: it renders what the app already resolved and holds.
// No SDK init, no network requests, no analytics events, no identity or variant changes.

const OPEN_KEY = "lp-inspector-open"; // sessionStorage: open/closed
const PRESENT_KEY = "lp-inspector-presentation"; // sessionStorage: presentation mode on/off
const HINTS_KEY = "lp-inspector-edit-hints"; // sessionStorage: Contentstack edit hints shown (1) / hidden (0)
type Ev = { aliases: string[]; at: string };
type ActivityScope = "current" | "layout" | "earlier";
type ScopedActivity = InspectorActivity & { scopeKey?: string };

type Evidence = "observed" | "inferred" | "unavailable";
function Tag({ e }: { e: Evidence }) {
  const cls =
    e === "observed"
      ? "border border-venus-success-bd bg-venus-success-bg text-venus-success-fg"
      : e === "inferred"
        ? "border border-venus-tint-border bg-venus-tint text-venus-primary"
        : "border border-venus-border bg-venus-subtle text-venus-muted";
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}>{e}</span>;
}
function Dot({ on }: { on: boolean | null }) {
  return <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${on === null ? "bg-venus-muted/50" : on ? "bg-venus-success-fg" : "bg-venus-ink/25"}`} />;
}
function Row({ k, v, e, mono = false }: { k: string; v: ReactNode; e: Evidence; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-venus-border/60 py-1.5 last:border-b-0">
      <dt className="shrink-0 text-xs text-venus-muted">{k}</dt>
      <dd className={`flex min-w-0 items-center gap-2 text-right text-xs text-venus-ink ${mono ? "font-mono" : ""}`}>
        <span className="min-w-0 break-words">{v}</span><Tag e={e} />
      </dd>
    </div>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-venus-border bg-white px-4 py-3.5">
      <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-venus-muted">{title}</h3>
      {children}
    </section>
  );
}

function readState(): InspectorServerState | null {
  const nodes = document.querySelectorAll<HTMLScriptElement>("script[data-inspector-state]");
  const el = nodes[nodes.length - 1];
  try { return el ? (JSON.parse(el.textContent ?? "") as InspectorServerState) : null; } catch { return null; }
}
function readLyticsAudiences(): string[] | null {
  const m = document.cookie.match(/(?:^|; )cs-lytics-audiences=([^;]*)/);
  return m ? decodeURIComponent(m[1]).split("|").filter(Boolean) : null;
}
function slotText(slot: string): string | null {
  const el = document.querySelector(`[data-pz-slot="${slot}"]`);
  if (!el) return null;
  const h = el.querySelector("h1, h2") ?? el;
  return (h.textContent ?? "").trim().slice(0, 90) || null;
}

const subscribeConsent = (cb: () => void) => {
  window.addEventListener("launchpad:consent", cb);
  return () => window.removeEventListener("launchpad:consent", cb);
};

export function ExperienceInspector() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<InspectorServerState | null>(null);
  const [lyticsLoaded, setLyticsLoaded] = useState(false);
  const [audiences, setAudiences] = useState<string[] | null>(null);
  const [slots, setSlots] = useState<Record<string, string | null>>({});
  const [activity, setActivity] = useState<InspectorActivity[]>([]); // newest first, max 50, this tab only
  const [paused, setPaused] = useState(false);
  const [queued, setQueued] = useState(0);
  const seen = useRef(new Map<string, string>()); // id → fingerprint of records already ingested (kept across Clear, so replays stay out)
  const queue = useRef<InspectorActivity[]>([]); // records received while paused
  const pausedRef = useRef(false);
  const prevSlots = useRef<Record<string, string | null>>({});
  const prevMember = useRef<boolean | null>(null);
  const [overlay, setOverlay] = useState<OverlaySettings>({ enabled: false, labels: true, details: false, filter: "all", mode: "all" });
  const [selected, setSelected] = useState<string | null>(null);
  const [related, setRelated] = useState(false);
  // Delivery evidence per content type, replaced (never merged) on each refresh (P3D.4):
  // page = this request's page-rendered responses only; layout = the responses of the layout that is still mounted.
  // A previous page's response can therefore never classify newly rendered page content.
  const [evidence, setEvidence] = useState<{ page: Record<string, Ev>; layout: Record<string, Ev> }>({ page: {}, layout: {} });
  const [presentation, setPresentation] = useState(false);
  // Contentstack edit hints on the visitor site (Live Preview SDK: hover "Edit" tooltip + outline, Start Editing link).
  // Shown by default; Presentation Mode turns them off; the presenter can turn them back on either way.
  const [editHints, setEditHints] = useState(true);
  const pageKey = useRef(""); // current page request (path + resolvedAt); records ingested now belong to it
  const [currentKey, setCurrentKey] = useState(""); // same value as pageKey, for rendering
  const consent = useSyncExternalStore(subscribeConsent, readConsent, () => null);
  const lastState = useRef("");
  const restored = useRef(false); // don't overwrite the saved state before it is restored

  // Ingestion is the single dedupe point: a record replayed by several sources (page + layout state scripts, the
  // pre-mount buffer + the live event) or several times within one batch is kept once. Ids are unique per record
  // (newActivityId), so the same id means the same record; a different payload under a seen id is reported, not hidden.
  const add = useCallback((recs: InspectorActivity[], scope?: "layout") => {
    const fresh: InspectorActivity[] = [];
    for (const r of recs) {
      const fp = `${r.kind}|${r.service}|${r.operation}|${r.at}`;
      const prev = seen.current.get(r.id);
      // scopeKey: the page request the record belongs to (at ingestion), or "layout" (still-mounted layout content).
      if (prev === undefined) { seen.current.set(r.id, fp); fresh.push({ ...r, scopeKey: scope ?? pageKey.current } as ScopedActivity); }
      else if (prev !== fp) console.warn("[inspector] distinct activity records share an id", r.id);
    }
    if (!fresh.length) return;
    if (pausedRef.current) { queue.current.push(...fresh); setQueued(queue.current.length); return; }
    setActivity((cur) => [...fresh.reverse(), ...cur].slice(0, INSPECTOR_BUFFER_MAX));
  }, []);

  const refresh = useCallback(() => {
    const s = readState();
    setState(s);
    // Layout Delivery records (full loads only; the layout is not re-rendered on soft navigation).
    const layoutRecs: InspectorActivity[] = [];
    document.querySelectorAll<HTMLScriptElement>("script[data-inspector-layout-activity]").forEach((n) => {
      try { layoutRecs.push(...(JSON.parse(n.textContent ?? "[]") as InspectorActivity[])); } catch { /* ignore */ }
    });
    const latest = (recs: InspectorActivity[]) => {
      const out: Record<string, Ev> = {};
      for (const r of [...recs].sort((x, y) => x.at.localeCompare(y.at)))
        if (r.kind === "http" && r.service === "contentstack.delivery" && typeof r.status === "number" && r.correlation?.contentType)
          out[r.correlation.contentType] = { aliases: r.correlation.aliases ?? [], at: r.at };
      return out;
    };
    setEvidence({ page: latest(s?.activity ?? []), layout: latest(layoutRecs) });
    if (s) { pageKey.current = `${s.path}|${s.resolvedAt}`; setCurrentKey(pageKey.current); }
    // Layout records first (tagged "layout"); the same records can also be in the page script, add() dedupes.
    if (layoutRecs.length) add(layoutRecs.sort((x, y) => x.at.localeCompare(y.at)), "layout");
    if (s?.activity?.length) add([...s.activity].sort((x, y) => x.at.localeCompare(y.at)));
    setLyticsLoaded(!!(window as unknown as { __lpLyticsLoaded?: boolean }).__lpLyticsLoaded);
    setAudiences(readLyticsAudiences());
    const next: Record<string, string | null> = {};
    const renders: InspectorActivity[] = [];
    for (const e of s?.experiences ?? []) for (const slot of e.slots) {
      next[slot] = slotText(slot);
      if (next[slot] && next[slot] !== prevSlots.current[slot])
        renders.push({ id: newActivityId(), at: new Date().toISOString(), kind: "render", service: "launchpad.render", origin: "browser",
          operation: `slot ${slot}`, status: "observed", sensitive: e.kind === "behavioral" && !!e.activeVariant,
          request: { experience: e.name }, response: { variant: e.activeVariant?.name ?? "default", text: next[slot]! },
          correlation: { slot, experienceShortUid: e.shortUid, aliases: e.activeVariant ? [e.activeVariant.alias] : [] } });
    }
    prevSlots.current = { ...prevSlots.current, ...next };
    setSlots(next);
    add(renders);
  }, [add]);

  // Restore open state; re-read on navigation, DOM swaps (new template state) and Lytics load.
  useEffect(() => {
    // Deferred to the next frame: restoring from sessionStorage after hydration (no server/client mismatch).
    const id = requestAnimationFrame(() => {
      try {
        setOpen(sessionStorage.getItem(OPEN_KEY) === "1");
        if (sessionStorage.getItem(PRESENT_KEY) === "1") { setPresentation(true); setOverlay((o) => ({ ...o, enabled: true, labels: true })); }
        const h = sessionStorage.getItem(HINTS_KEY);
        if (h !== null) setEditHints(h === "1"); else if (sessionStorage.getItem(PRESENT_KEY) === "1") setEditHints(false);
      } catch { /* ignore */ }
      restored.current = true;
    });
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    const first = requestAnimationFrame(refresh);
    // Only react when a new server-state script appears (navigation), not to our own re-renders.
    const mo = new MutationObserver(() => {
      const nodes = document.querySelectorAll("script[data-inspector-state]");
      const txt = nodes[nodes.length - 1]?.textContent ?? "";
      if (txt !== lastState.current) { lastState.current = txt; refresh(); }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("launchpad:lytics-loaded", refresh);
    const t = window.setInterval(() => setAudiences(readLyticsAudiences()), 3000); // cookie can be rewritten by the tag
    return () => { cancelAnimationFrame(first); mo.disconnect(); window.removeEventListener("launchpad:lytics-loaded", refresh); window.clearInterval(t); };
  }, [pathname, refresh]);
  useEffect(() => {
    document.documentElement.dataset.inspector = open ? "open" : "closed";
    // The open drawer covers the page (overlay): it never changes the page width.
    if (restored.current) { try { sessionStorage.setItem(OPEN_KEY, open ? "1" : "0"); } catch { /* ignore */ } }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && open) setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => () => { delete document.documentElement.dataset.inspector; }, []);
  // Browser records: buffered ones (emitted before mount) + live events.
  useEffect(() => {
    const buf = (window as unknown as { __lpInspectorBuffer?: InspectorActivity[] }).__lpInspectorBuffer ?? [];
    const id = requestAnimationFrame(() => add(buf));
    const on = (e: Event) => add([(e as CustomEvent<InspectorActivity>).detail]);
    window.addEventListener(INSPECTOR_ACTIVITY_EVENT, on);
    return () => { cancelAnimationFrame(id); window.removeEventListener(INSPECTOR_ACTIVITY_EVENT, on); };
  }, [add]);
  // Audience observation (consent only): record changes of developer_interest_demo membership; never the cookie value.
  useEffect(() => {
    if (consent !== "granted" || audiences === null) { prevMember.current = null; return; }
    const member = audiences.includes("developer_interest_demo");
    if (prevMember.current === member) return;
    prevMember.current = member;
    add([{ id: newActivityId(), at: new Date().toISOString(), kind: "audience", service: "lytics.profile", origin: "browser",
      operation: "cs-lytics-audiences", status: "observed", sensitive: true, correlation: { lyticsSlug: "developer_interest_demo" },
      response: { audience: "Developer Interest — Demo", member } }]);
  }, [consent, audiences, add]);
  // Consent withdrawn: drop behavioral records from the visible timeline (technical records stay).
  useEffect(() => {
    if (consent === "granted") return;
    const id = requestAnimationFrame(() => {
      setActivity((cur) => cur.filter((r) => !r.sensitive));
      queue.current = queue.current.filter((r) => !r.sensitive);
    });
    return () => cancelAnimationFrame(id);
  }, [consent]);
  // Presentation mode: turning it on also turns the overlay on (labels on); turning it off leaves the overlay as is.
  const togglePresentation = (on: boolean) => {
    setPresentation(on);
    if (on) setOverlay((o) => ({ ...o, enabled: true, labels: true }));
    changeEditHints(!on); // presentation hides the edit hints; leaving it shows them again
    try { sessionStorage.setItem(PRESENT_KEY, on ? "1" : "0"); } catch { /* ignore */ }
  };
  const changeEditHints = (on: boolean) => {
    setEditHints(on);
    try { sessionStorage.setItem(HINTS_KEY, on ? "1" : "0"); } catch { /* ignore */ }
  };
  // Markers for globals.css: presentation mode, and hidden Contentstack edit hints (independent toggle).
  useEffect(() => {
    if (presentation) document.documentElement.dataset.inspectorPresentation = "on";
    else delete document.documentElement.dataset.inspectorPresentation;
    return () => { delete document.documentElement.dataset.inspectorPresentation; };
  }, [presentation]);
  useEffect(() => {
    if (!editHints) document.documentElement.dataset.inspectorEditHints = "off";
    else delete document.documentElement.dataset.inspectorEditHints;
    return () => { delete document.documentElement.dataset.inspectorEditHints; };
  }, [editHints]);
  const togglePause = () => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    if (!pausedRef.current && queue.current.length) {
      const q = queue.current; queue.current = []; setQueued(0);
      setActivity((cur) => [...q.reverse(), ...cur].slice(0, INSPECTOR_BUFFER_MAX));
    }
  };

  const granted = consent === "granted";
  const persona = state?.experiences.find((e) => e.kind === "persona");
  const behavioral = state?.experiences.find((e) => e.kind === "behavioral");
  const visitorMode = state?.persona.id === "anonymous" ? "Anonymous" : state?.persona.id === "new-partner-developer" ? "Developer"
    : state?.persona.id === "partner-seller" ? "Seller" : state?.persona.id === "elite-partner" ? "Elite" : "—";

  const t = inspectorT(state?.locale);
  const LY_SLUG = "developer_interest_demo";
  const member = granted && !!audiences?.includes(LY_SLUG);
  const lyStatus = !granted ? t.unknown : audiences === null ? t.pending : member ? t.matched : t.notMatched;
  // Personalize evaluation of the behavioral audience for THIS request (never inferred from the Lytics cookie):
  // Matched = variant resolved · Not matched = evaluated, no variant · Pending = no evaluation evidence yet ·
  // Unknown = Personalize not active for this request.
  const pzEval: { state: "matched" | "not-matched" | "pending" | "unknown"; label: string; evidence: "observed" | "unavailable" } =
    !state || state.personalize !== "active" ? { state: "unknown", label: t.unknown, evidence: "unavailable" }
    : !behavioral ? { state: "pending", label: t.pending, evidence: "unavailable" }
    : behavioral.activeVariant?.lyticsSlug === LY_SLUG ? { state: "matched", label: t.matched, evidence: "observed" }
    : { state: "not-matched", evidence: "observed",
        // Lytics says member but Personalize did not receive the membership: show it instead of a vague "Pending".
        label: member && state.lyticsInput !== undefined && !state.lyticsInput?.includes(LY_SLUG) ? `${t.notMatched} · ${t.notInInput}` : t.notMatched };
  // Personalized = the Delivery API applied the resolved variant to the content type rendered in that slot (observed in
  // this tab's Delivery responses). A resolved alias alone is not enough: the entry may have no variant (default content).
  const evidenceFor = (slot: string): { ev?: Ev; scope: "page" | "layout" } => {
    const m = slotMeta(slot);
    return { ev: m.scope === "layout" ? evidence.layout[m.contentType] : evidence.page[m.contentType], scope: m.scope };
  };
  const appliedFor = (slot: string, alias: string) => !!evidenceFor(slot).ev?.aliases.includes(alias);
  const zones: OverlayZone[] = (state?.experiences ?? []).flatMap((e) => e.slots.filter((sl) => slots[sl]).map((sl) => {
    const applied = !!e.activeVariant && appliedFor(sl, e.activeVariant.alias);
    return { slot: sl, unverified: !evidenceFor(sl).ev, name: slotMeta(sl).name, kind: (e.kind === "persona" || e.kind === "behavioral" ? e.kind : "unknown") as OverlayZone["kind"],
      personalized: applied, variant: applied ? e.activeVariant!.name : "default", alias: applied ? e.activeVariant!.alias : undefined };
  }));
  const zoneOf = (sl: string | null) => zones.find((z) => z.slot === sl);
  const selExp = selected ? state?.experiences.find((e) => e.slots.includes(selected)) : undefined;
  const selVariant = selExp?.activeVariant && zoneOf(selected)?.personalized ? selExp.activeVariant : null;
  const relates = (r: InspectorActivity) => {
    if (!selected || !selExp) return false;
    const c = r.correlation;
    if (!c) return false;
    return c.slot === selected || c.contentType === slotMeta(selected).contentType || c.experienceShortUid === selExp.shortUid
      || (!!selVariant && !!c.aliases?.includes(selVariant.alias)) || (!!selVariant?.lyticsSlug && c.lyticsSlug === selVariant.lyticsSlug);
  };
  const shown = related && selected ? activity.filter(relates) : activity;
  const rule = (catalog as { experiences: Record<string, { rule?: { audience: string; allOf: string[]; segmentQL: string } }> }).experiences[behavioral?.shortUid ?? ""]?.rule;
  const behavioralSlotText = slots["behavioral_slot"];
  const stepState: ("confirmed" | "pending" | "unknown")[] = [
    granted ? "confirmed" : "pending",
    member ? "confirmed" : "unknown",
    member ? "confirmed" : granted && lyticsLoaded ? "pending" : "unknown",
    member ? "confirmed" : "unknown",
    member ? "confirmed" : granted ? "pending" : "unknown",
    member ? "confirmed" : granted ? "pending" : "unknown",
    // Step 7 = Personalize evaluated the audience for this request (matched or not).
    pzEval.state === "matched" ? "confirmed" : pzEval.state === "not-matched" ? (member ? "pending" : "unknown") : pzEval.state === "pending" ? "pending" : "unknown",
    // Step 8 = the Delivery API applied the behavioral variant (observed in the response) and the slot rendered.
    behavioral?.activeVariant && behavioralSlotText && appliedFor("behavioral_slot", behavioral.activeVariant.alias) ? "confirmed" : behavioral?.activeVariant ? "pending" : "unknown",
  ];

  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString();
  // Analytics consent, same mechanism as the site's consent control (single source of truth: the consent cookie).
  // Granting loads the Lytics tag (as the site's "Allow" does); withdrawing clears Lytics cookies and reloads.
  const consentAvailable = state?.dataMode === "live" && state.personalize !== "editor";
  const toggleConsent = () => {
    if (granted) { setConsent("denied"); location.reload(); } else setConsent("granted");
  };
  const consentButton = (dark = false) => !consentAvailable ? null : (
    <button type="button" onClick={toggleConsent} aria-pressed={granted} title={granted ? t.consentOffNote : t.consentOnNote}
      className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${dark ? (granted ? "border border-white/30 hover:bg-white/10" : "border border-mint bg-mint text-ink") : (granted ? "border border-venus-border bg-white text-venus-ink hover:bg-venus-subtle" : "border border-venus-primary bg-venus-primary text-white hover:bg-venus-primary-hover")}`}>
      {granted ? t.consentTurnOff : t.consentTurnOn}</button>
  );
  const zoneStatus = (z: OverlayZone) => z.personalized ? t.personalized : z.unverified ? t.unverified : t.personalizable;
  // Presentation summary: who the visitor is, which audiences matched, what each zone actually delivered.
  const summarySec = () => !state ? null : (
    <section className="border-b border-line bg-ink px-4 py-4 text-paper" data-inspector-summary>
      <p className="text-[11px] font-semibold uppercase tracking-widest text-mint">{t.summary}</p>
      <p className="mt-2 text-base"><span className="text-paper/60">{t.nowViewing}:</span> <strong>{state.persona.name}</strong> <span className="text-paper/60">· {state.locale.toUpperCase()}</span></p>
      <ul className="mt-3 space-y-1.5 text-sm">
        <li className="flex items-center justify-between gap-3"><span className="text-paper/70">{t.persona} · Personalize</span>
          <strong className={persona?.activeVariant ? "text-ameth" : "text-paper/80"}>{persona?.activeVariant ? persona.activeVariant.audience : t.notMatched}</strong></li>
        <li className="flex items-center justify-between gap-3"><span className="text-paper/70">{t.analytics}</span>
          <span className="flex items-center gap-2"><strong className={granted ? "text-mint" : "text-paper/80"}>{granted ? t.consentGranted : t.consentNotGranted}</strong>{consentButton(true)}</span></li>
        <li className="flex items-center justify-between gap-3"><span className="text-paper/70">Developer Interest · Lytics</span>
          <strong className={member ? "text-mint" : "text-paper/80"}>{lyStatus}</strong></li>
        <li className="flex items-center justify-between gap-3"><span className="text-paper/70">Developer Interest · Personalize</span>
          <strong className={pzEval.state === "matched" ? "text-mint" : "text-paper/80"}>{pzEval.label}</strong></li>
      </ul>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-widest text-paper/60">{t.delivered2}</p>
      <ul className="mt-1.5 space-y-1.5">
        {zones.map((z) => (
          <li key={z.slot}>
            <button type="button" onClick={() => { setSelected(z.slot); setRelated(false); }} aria-pressed={selected === z.slot}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm ring-1 ${selected === z.slot ? "bg-paper text-ink ring-paper" : "ring-white/15 hover:bg-white/5"}`}>
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${!z.personalized ? "border border-dashed border-current opacity-60" : z.kind === "behavioral" ? "bg-emerald-400" : "bg-ameth"}`} />
                <span className="truncate font-semibold">{z.name}</span>
              </span>
              <span className="min-w-0 truncate text-right text-xs">{z.personalized ? z.variant : zoneStatus(z)}</span>
            </button>
          </li>
        ))}
        {zones.length === 0 && <li className="text-xs text-paper/60">{t.noZones}</li>}
      </ul>
    </section>
  );
  // Panel sections as render functions (only called once state exists), ordered per mode below.
  const overlaySec = () => !state ? null : (
          <>
            <Section title={t.overlay}>
              <div className="space-y-2 py-1 text-xs">
                <label className="flex items-center justify-between gap-2"><span><span className="font-semibold">{t.editHints}</span> <span className="text-cement">{t.editHintsNote}</span></span>
                  <input type="checkbox" checked={editHints} onChange={(e) => changeEditHints(e.target.checked)} className="h-4 w-4 accent-[var(--color-ameth,#a78bfa)]" /></label>
                <label className="flex items-center justify-between gap-2"><span className="font-semibold">{t.enableOverlay}</span>
                  <input type="checkbox" checked={overlay.enabled} onChange={(e) => setOverlay({ ...overlay, enabled: e.target.checked })} className="h-4 w-4 accent-[var(--color-ameth,#a78bfa)]" /></label>
                <div className={`grid grid-cols-2 gap-2 ${overlay.enabled ? "" : "opacity-50"}`}>
                  <label className="flex items-center gap-2"><input type="checkbox" disabled={!overlay.enabled} checked={overlay.labels} onChange={(e) => setOverlay({ ...overlay, labels: e.target.checked })} />{t.showLabels}</label>
                  <label className="flex items-center gap-2"><input type="checkbox" disabled={!overlay.enabled || !overlay.labels} checked={overlay.details} onChange={(e) => setOverlay({ ...overlay, details: e.target.checked })} />{t.showDetails}</label>
                  <label className="flex flex-col gap-0.5"><span className="text-cement">{t.filter}</span>
                    <select disabled={!overlay.enabled} value={overlay.filter} onChange={(e) => setOverlay({ ...overlay, filter: e.target.value as OverlaySettings["filter"] })} className="rounded border border-line bg-white px-1 py-0.5">
                      <option value="all">{t.all}</option><option value="persona">{t.persona}</option><option value="behavioral">{t.behavioral}</option></select></label>
                  <label className="flex flex-col gap-0.5"><span className="text-cement">{t.mode}</span>
                    <select disabled={!overlay.enabled} value={overlay.mode} onChange={(e) => setOverlay({ ...overlay, mode: e.target.value as OverlaySettings["mode"] })} className="rounded border border-line bg-white px-1 py-0.5">
                      <option value="all">{t.allZones}</option><option value="active">{t.activeOnly}</option></select></label>
                </div>
                <p className="text-[11px] text-cement">{t.legend}</p>
                {zones.length === 0 ? <p className="text-[11px] text-cement">{t.noZones}</p> : (
                  <ul className="flex flex-wrap gap-1.5">
                    {zones.map((z) => (
                      <li key={z.slot}><button type="button" onClick={() => { setSelected(z.slot); setRelated(false); }} aria-pressed={selected === z.slot}
                        className={`rounded-full px-2 py-0.5 text-[11px] ring-1 ${selected === z.slot ? "bg-ink text-paper ring-ink" : z.personalized ? (z.kind === "behavioral" ? "ring-emerald-500" : "ring-ameth") : "ring-line"}`}>
                        {z.name} · {z.personalized ? t.personalized : t.personalizable}</button></li>
                    ))}
                  </ul>
                )}
              </div>
            </Section>

          </>
  );
  const elementSec = () => !state || !selected ? null : (
              <Section title={t.element}>
                <dl>
                  <Row k={t.elementName} v={slotMeta(selected).name} e="observed" />
                  <Row k={t.contentType} v={slotMeta(selected).contentType} e="observed" mono />
                  <Row k={t.experience} v={selExp?.name ?? t.unknown} e={selExp ? "observed" : "unavailable"} />
                  <Row k={t.audience} v={selVariant ? selVariant.audience : t.notMatched} e={selVariant ? "observed" : "observed"} />
                  <Row k={t.source} v={selVariant?.audienceSource ?? (selExp?.kind === "behavioral" ? "Lytics" : selExp?.kind === "persona" ? "Personalize" : t.unknown)} e={selVariant ? "observed" : "inferred"} />
                  <Row k={t.variant} v={selVariant ? selVariant.name : "default"} e="observed" />
                  <Row k={t.alias} v={selVariant?.alias ?? "—"} e="observed" mono />
                  <Row k={t.locale} v={state.locale.toUpperCase()} e="observed" />
                  {(() => { const { ev, scope } = evidenceFor(selected); return (
                    <Row k={t.evDelivery} v={ev ? `${scope === "layout" ? t.evLayout : t.evPage} · ${fmtTime(ev.at)}${ev.aliases.length ? ` · ${ev.aliases.join(", ")}` : " · default"}` : t.evNone} e={ev ? "observed" : "unavailable"} />); })()}
                  <Row k={t.rendered} v={slots[selected] ? `“${slots[selected]}”` : t.unknown} e={slots[selected] ? "observed" : "unavailable"} />
                </dl>
                <div className="mt-2.5 flex gap-2">
                  <button type="button" onClick={() => setRelated(true)} className="rounded border border-venus-primary bg-venus-primary px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-venus-primary-hover">{t.related}</button>
                  <button type="button" onClick={() => { setSelected(null); setRelated(false); }} className="rounded border border-venus-border bg-white px-2.5 py-1 text-[11px] font-semibold text-venus-ink hover:bg-venus-subtle">{t.clear}</button>
                </div>
              </Section>
            );
  const visitorSec = () => !state ? null : (
            <Section title={t.visitor}>
              <dl>
                <Row k="Visitor mode" v={<>{visitorMode} <span className="text-cement">(demo attribute, not a login)</span></>} e="observed" />
                <Row k="Locale" v={state.locale.toUpperCase()} e="observed" />
                <Row k="Analytics consent" v={<span className="flex items-center gap-2"><Dot on={granted} /> {granted ? "Granted" : "Not granted"} {consentButton()}</span>} e="observed" />
                <Row k="Content source" v={state.dataMode === "live" ? "Live Contentstack" : "Local fixtures"} e="observed" />
                <Row k="Personalize SDK" v={<><Dot on={state.personalize === "active"} /> {state.personalize === "active" ? "Active" : `Inactive (${state.personalize})`}</>} e="observed" />
                <Row k="Lytics tracking" v={<><Dot on={granted && lyticsLoaded} /> {granted && lyticsLoaded ? "Active" : granted ? "Inactive (tag not loaded)" : "Inactive (no consent)"}</>} e="observed" />
              </dl>
            </Section>
  );
  const audiencesSec = () => !state ? null : (
            <Section title={t.audiences}>
              <ul className="space-y-2 py-1">
                {persona && Object.values((persona.activeVariant ? [persona.activeVariant] : [])).map((v) => (
                  <li key={v.alias} className="flex items-center justify-between text-xs"><span>{v.audience} <span className="text-cement">· Personalize</span></span><span className="flex items-center gap-2">Matched <Tag e="observed" /></span></li>
                ))}
                {persona && !persona.activeVariant && (
                  <li className="flex items-center justify-between text-xs"><span>Persona audiences <span className="text-cement">· Personalize</span></span><span className="flex items-center gap-2">Not matched <Tag e="observed" /></span></li>
                )}
                {(() => {
                  const slug = "developer_interest_demo";
                  const inCookie = granted && !!audiences?.includes(slug);
                  const lyStatus = !granted ? "Unknown" : audiences === null ? "Pending" : inCookie ? "Matched" : "Not matched";
                  return (
                    <>
                      <li className="flex items-center justify-between text-xs">
                        <span>Developer Interest — Demo <span className="text-cement">· Lytics</span></span>
                        <span className="flex items-center gap-2">{lyStatus} <Tag e={granted ? "observed" : "unavailable"} /></span>
                      </li>
                      <li className="flex items-center justify-between text-xs">
                        <span>Developer Interest — Demo <span className="text-cement">· Personalize evaluation</span></span>
                        <span className="flex items-center gap-2">{pzEval.label} <Tag e={pzEval.evidence} /></span>
                      </li>
                    </>
                  );
                })()}
                {granted && audiences && (
                  <li className="pt-1">
                    <details>
                      <summary className="cursor-pointer text-[11px] text-cement">All Lytics memberships ({audiences.length})</summary>
                      <p className="mt-1 break-words font-mono text-[11px]">{audiences.join(", ")}</p>
                    </details>
                  </li>
                )}
              </ul>
            </Section>
  );
  const experiencesSec = () => !state ? null : (
            <Section title={t.experiences}>
              <div className="space-y-3 py-1">
                {state.experiences.length === 0 && <p className="text-xs text-cement">No experiences evaluated (Personalize {state.personalize}).</p>}
                {state.experiences.map((e) => (
                  <div key={e.shortUid} className="rounded-md border border-venus-border bg-venus-bg p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-venus-ink">{e.kind === "persona" ? "Persona experience" : e.kind === "behavioral" ? "Behavioral experience" : "Experience"}</p>
                      <span className="rounded border border-venus-border bg-white px-1.5 py-0.5 font-mono text-[10px] text-venus-muted">exp {e.shortUid}</span>
                    </div>
                    <p className="text-[11px] text-cement">{e.name}</p>
                    <dl className="mt-1">
                      <Row k="Variant" v={e.activeVariant ? e.activeVariant.name : "Default (no variant)"} e="observed" />
                      <Row k="Alias" v={e.activeVariant?.alias ?? "—"} e="observed" mono />
                      {e.slots.map((slot) => (
                        <Row key={slot} k={`Slot ${slot}`} v={slots[slot] ? `“${slots[slot]}”` : "not on this page"} e={slots[slot] ? "observed" : "unavailable"} />
                      ))}
                    </dl>
                  </div>
                ))}
                <Row k="Delivery API aliases" v={state.aliases.join(", ") || "none"} e="observed" mono />
              </div>
            </Section>
  );
  const testingSec = () => !state ? null : (
            <Section title={t.testing}>
              <div className="space-y-3 py-1 text-xs">
                <dl>
                  <Row k={t.browserIdentity} v={state.visitor === "existing" ? t.existing : state.visitor === "fresh" ? t.fresh : t.unknown} e={state.visitor && state.visitor !== "unknown" ? "observed" : "unavailable"} />
                  <Row k={`${t.lytics} · ${t.consent}`} v={granted ? t.active : t.inactive} e="observed" />
                  <Row k={`${t.lytics} · ${t.tracking}`} v={granted && lyticsLoaded ? t.active : t.inactive} e="observed" />
                  <Row k={`${t.lytics} · ${t.membership}`} v={lyStatus} e={granted ? "observed" : "unavailable"} />
                  <Row k={`${t.personalize} · ${t.behavioralExp}`} v={behavioral ? t.active : t.unknown} e={behavioral ? "observed" : "unavailable"} />
                  <Row k={`${t.personalize} · ${t.evalInput}`} v={!granted || state.lyticsInput === undefined ? t.unknown : state.lyticsInput === null ? t.noCookie : state.lyticsInput.includes(LY_SLUG) ? t.inInput : t.notInInput} e={!granted || state.lyticsInput === undefined ? "unavailable" : "observed"} />
                  <Row k={`${t.personalize} · ${t.resolvedVariant}`} v={behavioral?.activeVariant?.alias ?? "default"} e="observed" mono />
                  <Row k={`${t.personalize} · ${t.delivered}`} v={behavioralSlotText ? `“${behavioralSlotText}”` : t.unknown} e={behavioralSlotText ? "observed" : "unavailable"} />
                </dl>
                {rule && (
                  <div className="rounded-lg bg-ink/[0.03] p-2 ring-1 ring-line">
                    <p className="font-semibold">{t.rule}: {rule.audience}</p>
                    <ul className="ml-4 list-disc">{rule.allOf.map((r) => <li key={r} className="font-mono text-[11px]">{r}</li>)}</ul>
                    <p className="mt-1 text-[11px] text-cement">{t.ruleNote}</p>
                    <p className="mt-1 break-words font-mono text-[10px] text-cement">{rule.segmentQL}</p>
                  </div>
                )}
                <div>
                  <p className="mb-1 font-semibold">{t.lifecycle}</p>
                  <ol className="space-y-1">
                    {t.steps.map((step, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span><span className="font-mono text-cement">{i + 1}.</span> {step}</span>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${stepState[i] === "confirmed" ? "border-venus-success-bd bg-venus-success-bg text-venus-success-fg" : stepState[i] === "pending" ? "border-venus-tint-border bg-venus-tint text-venus-primary" : "border-venus-border bg-venus-subtle text-venus-muted"}`}>
                          {stepState[i] === "confirmed" ? t.confirmed : stepState[i] === "pending" ? t.pending : t.stepUnknown}</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => window.location.reload()} className="rounded border border-venus-primary bg-venus-primary px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-venus-primary-hover">{t.reload}</button>
                  {state.persona.id !== "anonymous" && (
                    <a href={`${state.path}?persona=anonymous`} className="rounded border border-venus-border bg-white px-2.5 py-1 text-[11px] font-semibold text-venus-ink hover:bg-venus-subtle">{t.resetPersona}</a>
                  )}
                </div>
                <p className="text-[11px] text-cement">{t.reloadNote}</p>
                <details>
                  <summary className="cursor-pointer font-semibold">{t.freshGuide}</summary>
                  <ol className="ml-4 mt-1 list-decimal space-y-0.5">{t.guide.map((g) => <li key={g}>{g}</li>)}</ol>
                </details>
                <details>
                  <summary className="cursor-pointer font-semibold">{t.resetTitle}</summary>
                  <dl className="mt-1 space-y-1">{t.resets.map(([k, v]) => <div key={k}><dt className="font-semibold">{k}</dt><dd className="text-cement">{v}</dd></div>)}</dl>
                </details>
              </div>
            </Section>
  );
  const detailSecs = () => <>{visitorSec()}{audiencesSec()}{experiencesSec()}{testingSec()}</>;
  const activitySec = () => !state ? null : (
          <>
            <Section title={t.activity}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] text-venus-muted">{activity.length} records{paused ? ` · paused (${queued} waiting)` : ""} · this tab</p>
                <div className="flex gap-1.5">
                  <button type="button" onClick={togglePause} className="rounded border border-venus-border bg-white px-2 py-0.5 text-[11px] font-semibold text-venus-ink hover:bg-venus-subtle">{paused ? "Resume" : "Pause"}</button>
                  <button type="button" onClick={() => { setActivity([]); queue.current = []; setQueued(0); }} className="rounded border border-venus-border bg-white px-2 py-0.5 text-[11px] font-semibold text-venus-ink hover:bg-venus-subtle">Clear</button>
                </div>
              </div>
              {related && selected && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-ink/[0.04] px-2 py-1 text-[11px]">
                  <span>{t.filteredBy}: <strong>{slotMeta(selected).name}</strong> ({shown.length})</span>
                  <button type="button" onClick={() => setRelated(false)} className="underline">{t.allActivity}</button>
                </div>
              )}
              {related && selected && shown.length === 0 ? <p className="py-2 text-xs text-cement">{t.noCorrelation}</p>
                : activity.length === 0 ? <p className="py-2 text-xs text-cement">Live API activity will appear here.</p> : (
                <ol className="space-y-1.5">
                  {shown.map((r) => {
                    const sc = (r as ScopedActivity).scopeKey;
                    const scope: ActivityScope = sc === "layout" ? "layout" : sc === currentKey ? "current" : "earlier";
                    return <ActivityItem key={r.id} r={r} scope={scope} label={scope === "current" ? t.scopeCurrent : scope === "layout" ? t.scopeLayout : t.scopeEarlier} />;
                  })}
                </ol>
              )}
            </Section>
          </>
  );

  type TabId = "overlay" | "element" | "visitor" | "audiences" | "experiences" | "testing" | "activity";
  const [tab, setTab] = useState<TabId>("overlay");
  useEffect(() => { if (selected) setTab("element"); else setTab((c) => (c === "element" ? "overlay" : c)); }, [selected]);
  const tabs: { id: TabId; label: string; render: () => ReactNode }[] = [
    { id: "overlay", label: t.overlay, render: overlaySec },
    ...(selected ? [{ id: "element" as const, label: t.element, render: elementSec }] : []),
    { id: "visitor", label: t.visitor, render: visitorSec },
    { id: "audiences", label: t.audiences, render: audiencesSec },
    { id: "experiences", label: t.experiences, render: experiencesSec },
    { id: "testing", label: t.testing, render: testingSec },
    { id: "activity", label: t.activity, render: activitySec },
  ];
  const activeTab = tabs.find((x) => x.id === tab) ?? tabs[0];
  const panel = (
    <div className="flex h-full flex-col bg-venus-bg">
      <div className="flex items-center justify-between border-b border-venus-border bg-white px-4 py-3">
        <div className="min-w-0">
          <p className="text-[14px] font-bold text-venus-ink">{t.title}</p>
          <p className="truncate font-mono text-[11px] text-venus-muted">{state?.path ?? pathname} · resolved {state ? new Date(state.resolvedAt).toLocaleTimeString() : "—"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => togglePresentation(!presentation)} aria-pressed={presentation} title={t.presentation}
            className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${presentation ? "border-venus-primary bg-venus-primary text-white hover:bg-venus-primary-hover" : "border-venus-border bg-white text-venus-ink hover:bg-venus-subtle"}`}>
            {presentation ? t.presentationOn : t.detailed}</button>
          <button type="button" onClick={() => setOpen(false)} className="rounded border border-venus-border bg-white px-2 py-1 text-xs font-semibold text-venus-muted hover:bg-venus-subtle hover:text-venus-ink" aria-label="Close inspector">✕</button>
        </div>
      </div>
      {state && !presentation && (
        <div role="tablist" aria-label={t.title} className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-venus-border bg-white px-2">
          {tabs.map((x) => (
            <button key={x.id} type="button" role="tab" id={`inspector-tab-${x.id}`} aria-selected={activeTab.id === x.id} aria-controls="inspector-tabpanel"
              onClick={() => setTab(x.id)}
              className={`shrink-0 whitespace-nowrap border-b-2 px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wide transition-colors ${activeTab.id === x.id ? "border-venus-primary bg-venus-tint/50 text-venus-primary" : "border-transparent text-venus-muted hover:text-venus-ink"}`}>
              {x.label}</button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!state ? (
          <p className="p-4 text-xs text-cement">No resolved state for this page (Live Preview, or demo mode off on the server).</p>
        ) : presentation ? (
          <>
            {summarySec()}
            {selected && elementSec()}
            {activitySec()}
            <details className="border-b border-line" data-inspector-technical>
              <summary className="cursor-pointer px-4 py-3 text-[11px] font-semibold uppercase tracking-widest text-cement hover:text-ink">{t.technical}</summary>
              {overlaySec()}
              {detailSecs()}
            </details>
          </>
        ) : (
          <div role="tabpanel" id="inspector-tabpanel" aria-labelledby={`inspector-tab-${activeTab.id}`}>{activeTab.render()}</div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="experience-inspector"
        className={`fixed z-50 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-paper shadow-lg ring-1 ring-white/20 ${open ? "hidden" : "right-4"} top-40`}>
        {open ? "Hide inspector" : "Inspector"}
      </button>
      <InspectorOverlay zones={zones} settings={overlay} selected={selected} presentation={presentation}
        onSelect={(sl) => { setSelected(sl); setRelated(false); setOpen(true); }}
        labels={{ personalized: t.personalized, personalizable: t.personalizable, unverified: t.unverified }} />
      <aside id="experience-inspector" role="complementary" aria-label="Experience Inspector" aria-hidden={!open}
        className={`fixed inset-y-0 right-0 z-50 w-[min(420px,100vw)] border-l border-venus-border bg-venus-bg text-venus-ink shadow-2xl transition-[transform,visibility] duration-200 ease-out motion-reduce:transition-none ${open ? "translate-x-0" : "invisible translate-x-full"}`}>
        {panel}
      </aside>
    </>
  );
}

const KIND: Record<InspectorActivity["kind"], { label: string; cls: string }> = {
  "http": { label: "HTTP", cls: "bg-venus-ink text-white" },
  "sdk-decision": { label: "SDK decision", cls: "bg-venus-primary text-white" },
  "browser-event": { label: "Browser event", cls: "border border-venus-tint-border bg-venus-tint text-venus-primary" },
  "audience": { label: "Audience", cls: "border border-venus-success-bd bg-venus-success-bg text-venus-success-fg" },
  "render": { label: "Render", cls: "border border-venus-border bg-venus-subtle text-venus-muted" },
};
function kv(o?: Record<string, unknown>) {
  return o ? Object.entries(o).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join("\n") : "";
}
function ActivityItem({ r, scope, label }: { r: InspectorActivity; scope: ActivityScope; label: string }) {
  const k = KIND[r.kind];
  const statusText = typeof r.status === "number" ? String(r.status) : r.status;
  const ok = typeof r.status === "number" ? r.status < 400 : r.status !== "failed" && r.status !== "network-error";
  return (
    <li className={`rounded-md border border-venus-border bg-white ${scope === "earlier" ? "opacity-60" : ""}`} data-activity-scope={scope}>
      <details>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-1.5 text-[11px]">
          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${k.cls}`}>{k.label}</span>
          <span className="min-w-0 flex-1 truncate"><span className="text-venus-muted">{r.service}</span> · {r.method ? <span className="font-mono">{r.method} </span> : null}{r.operation}</span>
          <span className={`shrink-0 font-mono font-semibold ${ok ? "text-venus-success-fg" : "text-red-600"}`}>{statusText}</span>
          <span className="w-12 shrink-0 text-right font-mono text-venus-muted">{r.durationMs != null ? `${r.durationMs}ms` : "—"}</span>
          <span className={`shrink-0 rounded border px-1 text-[9px] font-semibold uppercase tracking-wide ${scope === "current" ? "border-venus-success-bd bg-venus-success-bg text-venus-success-fg" : scope === "layout" ? "border-venus-tint-border bg-venus-tint text-venus-primary" : "border-venus-border bg-venus-subtle text-venus-muted"}`}>{label}</span>
        </summary>
        <div className="space-y-1 border-t border-venus-border bg-venus-bg px-2.5 py-2 font-mono text-[10px] leading-relaxed text-venus-ink/85">
          <p>{new Date(r.at).toLocaleTimeString()} · {r.origin}{r.timing ? ` · timing: ${r.timing}` : ""}</p>
          {r.endpoint && <p className="break-all">{r.endpoint}</p>}
          {r.note && <p className="font-sans text-cement">{r.note}</p>}
          {r.request && <pre className="whitespace-pre-wrap">req → {kv(r.request)}</pre>}
          {r.response && <pre className="whitespace-pre-wrap">res ← {kv(r.response)}</pre>}
        </div>
      </details>
    </li>
  );
}
