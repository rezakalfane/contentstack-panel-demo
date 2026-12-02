"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ARCHETYPES, type ArchetypeId } from "@/lib/solution-builder/archetypes";
import { blueprint, DEFAULT_INPUT, PLAN, type SolutionInput } from "@/lib/solution-builder/blueprint";
import { encodeInput } from "@/lib/solution-builder/encode";
import { fmtRange } from "@/lib/solution-builder/effort";
import { allLocales, isLocaleCode, localeName, normalizeLocale, SUGGESTED_LOCALES } from "@/lib/solution-builder/locales";
import { parseBrief } from "@/lib/solution-builder/parse";
import { PRESETS } from "@/lib/solution-builder/presets";
import { Icon, type IconName } from "./icons";
import { PdfModal } from "./PdfModal";
import { Report, type SectionId } from "./Report";
import { SolutionHero } from "./SolutionHero";
import { TemplatesModal } from "./TemplatesModal";

const TABS: { id: string; label: string; icon: IconName; sections: SectionId[] }[] = [
  { id: "summary", label: "Summary", icon: "book", sections: ["summary"] },
  { id: "architecture", label: "Architecture", icon: "layers", sections: ["architecture"] },
  { id: "model", label: "Content model", icon: "grid", sections: ["model"] },
  { id: "plan", label: "Build plan", icon: "package", sections: ["plan", "risks"] },
  { id: "dryrun", label: "Dry run", icon: "server", sections: ["dryrun"] },
];

const INDUSTRY_ICON: Record<ArchetypeId, IconName> = { outdoor: "mountain", fashion: "shirt", electronics: "chip", beauty: "drop", home: "sofa", food: "utensils" };
const INDUSTRY_SHORT: Record<ArchetypeId, string> = { outdoor: "Outdoor", fashion: "Fashion", electronics: "Tech", beauty: "Beauty", home: "Home", food: "Food" };

type FeatureKey = keyof SolutionInput["features"];
const FEATURES: { key: FeatureKey; icon: IconName; title: string; text: string; proven: boolean }[] = [
  { key: "personalize", icon: "sparkles", title: "Personalize", text: "3 audiences, hero variants", proven: true },
  { key: "lytics", icon: "chart", title: "Lytics", text: "Behavioural audiences", proven: true },
  { key: "agents", icon: "bot", title: "Agent OS", text: "Drafting agents, human approves", proven: true },
  { key: "brandKit", icon: "palette", title: "Brand Kit", text: "Voice profile per brand", proven: false },
  { key: "dam", icon: "image", title: "Assets", text: "Shared image library", proven: true },
  { key: "governance", icon: "workflow", title: "Workflow", text: "Draft to Approved, checks", proven: true },
];

const inputCls = "w-full rounded border border-venus-border bg-white px-3 py-2 text-sm text-venus-ink focus:border-venus-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-venus-primary/20";

function Step({ n, icon, title, hint, children }: { n: number; icon: IconName; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-md border border-venus-border bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <header className="mb-3 flex items-center gap-2.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-venus-tint-border bg-venus-tint text-venus-primary"><Icon name={icon} className="h-4 w-4" /></span>
        <h3 className="text-sm font-bold text-venus-ink"><span className="mr-1 text-venus-muted">{n}</span>{title}</h3>
        {hint && <span className="ml-auto text-[11px] text-venus-muted">{hint}</span>}
      </header>
      {children}
    </section>
  );
}

function Stepper({ icon, label, value, min, max, onChange }: { icon: IconName; label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="flex flex-col items-center rounded-md border border-venus-border bg-venus-bg p-2 text-center">
      <Icon name={icon} className="h-4 w-4 text-venus-primary" />
      <div className="mt-1 flex items-center gap-1">
        <button type="button" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(clamp(value - 1))} className="grid h-6 w-6 place-items-center rounded border border-venus-border bg-white text-venus-ink hover:border-venus-primary hover:text-venus-primary disabled:opacity-30"><Icon name="minus" className="h-3 w-3" /></button>
        <input aria-label={label} inputMode="numeric" value={value} onChange={(e) => onChange(clamp(Number(e.target.value.replace(/\D/g, "")) || min))} className="w-9 bg-transparent text-center text-base font-bold tabular-nums text-venus-ink focus:outline-none" />
        <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(clamp(value + 1))} className="grid h-6 w-6 place-items-center rounded border border-venus-border bg-white text-venus-ink hover:border-venus-primary hover:text-venus-primary disabled:opacity-30"><Icon name="plus" className="h-3 w-3" /></button>
      </div>
      <span className="mt-0.5 text-[11px] text-venus-muted">{label}</span>
    </div>
  );
}

function ChoiceCard({ selected, onClick, icon, title, text, note }: { selected: boolean; onClick: () => void; icon: IconName; title: string; text: string; note?: string }) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onClick}
      className={`flex flex-1 flex-col items-start gap-1 rounded-md border p-3 text-left transition ${selected ? "border-venus-primary bg-venus-tint ring-1 ring-venus-primary/30" : "border-venus-border bg-white hover:border-venus-primary/50 hover:bg-venus-bg"}`}>
      <span className="flex w-full items-center gap-2"><Icon name={icon} className={`h-4 w-4 ${selected ? "text-venus-primary" : "text-venus-muted"}`} /><span className={`text-sm font-bold ${selected ? "text-venus-primary" : "text-venus-ink"}`}>{title}</span>{selected && <Icon name="check" className="ml-auto h-4 w-4 text-venus-primary" />}</span>
      <span className="text-[11px] leading-snug text-venus-muted">{text}</span>
      {note && <span className="text-[11px] font-semibold text-[#9a6a00]">{note}</span>}
    </button>
  );
}

const RUNNABLE_INDUSTRIES = new Set<ArchetypeId>(["fashion", "outdoor", "electronics", "beauty", "home", "food"]);
const STORAGE_KEY = "launchpad:solution-builder:input:v1";
const DISMISSED_KEY = "launchpad:solution-builder:dismissed:v1";

interface ProvisionJob {
  stack: string;
  brand: string;
  industry: string;
  status: "idle" | "generating" | "provisioning" | "completed" | "failed";
  progress: number;
  step: string;
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  error?: string;
  logs: string[];
  storefrontUrl?: string;
  verified?: boolean;
}

export function SolutionBuilder({ initial, reportHref }: { initial: SolutionInput; reportHref: string }) {
  const [input, setInput] = useState<SolutionInput>(initial);
  const [tab, setTab] = useState("summary");
  const [localeDraft, setLocaleDraft] = useState("");
  const [pdfOpen, setPdfOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [toast, setToast] = useState("");
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiInfo, setAiInfo] = useState<{ ai: boolean; model: string | null }>({ ai: false, model: null });
  const [understood, setUnderstood] = useState<{ source: "ai" | "rules"; model?: string; notes: string[]; matched: boolean; undo: SolutionInput; fallback?: string } | null>(null);
  const [provisionEnabled, setProvisionEnabled] = useState(false);
  const [jobs, setJobs] = useState<Record<string, ProvisionJob>>({});
  const [dismissedStacks, setDismissedStacks] = useState<Record<string, true>>({});
  const [confirmStack, setConfirmStack] = useState<string | null>(null);
  const [openLogsStack, setOpenLogsStack] = useState<string | null>(null);
  const [startingStack, setStartingStack] = useState<string | null>(null);
  const bp = useMemo(() => blueprint(input), [input]);
  const set = (p: Partial<SolutionInput>) => setInput((x) => ({ ...x, ...p }));
  const code = encodeInput(input);
  const locales = useMemo(() => allLocales(), []);
  const f = input.features;
  const firstRender = useRef(true);

  // Restore saved form selections & dismissed provision cards from localStorage
  useEffect(() => {
    try {
      const rawDismissed = window.localStorage.getItem(DISMISSED_KEY);
      if (rawDismissed) {
        const arr = JSON.parse(rawDismissed);
        if (Array.isArray(arr)) setDismissedStacks(Object.fromEntries(arr.map((s: string) => [s, true as const])));
      }
      const qs = new URLSearchParams(window.location.search);
      if (!qs.has("i")) {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SolutionInput;
          if (parsed && typeof parsed.client === "string" && Array.isArray(parsed.brands) && parsed.brands.length > 0) {
            setInput(parsed);
          }
        }
      }
    } catch { /* ignore */ }
  }, []);

  // Keep the address bar & localStorage in step with the form, so leaving and returning keeps every selection.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(input));
        window.history.replaceState(null, "", `${window.location.pathname}?i=${code}`);
      } catch { /* ignore */ }
    }, 300);
    return () => clearTimeout(t);
  }, [code, input]);
  useEffect(() => {
    // Is the server-side AI reader configured? (Local only: hosted copies have no key and use the rules.)
    fetch("/api/solution-parse").then((r) => (r.ok ? r.json() : null)).then((j) => j && setAiInfo({ ai: !!j.ai, model: j.model ?? null })).catch(() => {});
  }, []);

  // Load persisted provisioning jobs on mount, on tab focus, and poll (2s while active, 5s otherwise so background retries show live)
  const hasActiveJob = useMemo(
    () => Object.values(jobs).some((j) => j.status === "generating" || j.status === "provisioning"),
    [jobs],
  );
  useEffect(() => {
    let cancelled = false;
    const loadJobs = () => {
      fetch("/api/solution-provision", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (cancelled || !j) return;
          setProvisionEnabled(Boolean(j.enabled));
          if (j.jobs && typeof j.jobs === "object") setJobs(j.jobs);
        })
        .catch(() => {});
    };
    loadJobs();
    const onFocus = () => loadJobs();
    window.addEventListener("focus", onFocus);
    const id = setInterval(loadJobs, hasActiveJob ? 2000 : 5000);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      clearInterval(id);
    };
  }, [hasActiveJob]);

  const startProvision = async (brandName: string, stack: string, regenerate = false) => {
    setStartingStack(stack);
    setConfirmStack(null);
    setDismissedStacks((prev) => {
      if (!prev[stack]) return prev;
      const next = { ...prev };
      delete next[stack];
      try { window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(Object.keys(next))); } catch { /* ignore */ }
      return next;
    });
    try {
      const res = await fetch("/api/solution-provision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: bp.input, brandName, regenerate }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(data.error || `Failed to start provisioning (${res.status})`);
        return;
      }
      if (data.job) {
        setJobs((prev) => ({ ...prev, [stack]: data.job }));
        setToast(`Provisioning ${stack} in background…`);
      }
    } catch {
      setToast("Could not reach provisioning API");
    } finally {
      setStartingStack(null);
    }
  };

  const clearProvisionSection = (extraStacks: string[] = []) => {
    setConfirmStack(null);
    setOpenLogsStack(null);
    const toDismiss = new Set<string>(Object.keys(dismissedStacks));
    for (const s of [...bp.brands.map((b) => b.stack), ...Object.keys(jobs), ...extraStacks]) {
      const j = jobs[s];
      if (j && (j.status === "generating" || j.status === "provisioning")) continue;
      toDismiss.add(s);
    }
    const nextDismissed = Object.fromEntries([...toDismiss].map((s) => [s, true as const]));
    setDismissedStacks(nextDismissed);
    setJobs((prev) => {
      const kept: Record<string, ProvisionJob> = {};
      for (const [k, j] of Object.entries(prev)) {
        if (j.status === "generating" || j.status === "provisioning") kept[k] = j;
      }
      return kept;
    });
    fetch("/api/solution-provision", { method: "DELETE" }).catch(() => {});
    try { window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...toDismiss])); } catch { /* ignore */ }
  };

  const resetForm = () => {
    const defaultStacks = blueprint(DEFAULT_INPUT).brands.map((b) => b.stack);
    setInput(DEFAULT_INPUT);
    setBrief("");
    setUnderstood(null);
    setTab("summary");
    clearProvisionSection(defaultStacks);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.history.replaceState(null, "", window.location.pathname);
    } catch { /* ignore */ }
    setToast("Form & Provision Stacks reset");
  };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2200); return () => clearTimeout(t); }, [toast]);

  // Focus mode keyboard shortcut (Cmd/Ctrl + . to toggle, Esc to exit when no modal is open) & body scroll lock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        setFocusMode((v) => !v);
      } else if (e.key === "Escape" && focusMode && !pdfOpen && !templatesOpen) {
        setFocusMode(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode, pdfOpen, templatesOpen]);

  useEffect(() => {
    if (!focusMode) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [focusMode]);

  const addLocale = (c: string) => {
    const l = normalizeLocale(c);
    if (!isLocaleCode(l) || l === input.masterLocale || input.locales.includes(l)) return;
    set({ locales: [...input.locales, l] });
    setLocaleDraft("");
  };
  const toggle = (k: FeatureKey) => set({ features: { ...f, [k]: !f[k], ...(k === "personalize" && f.personalize ? { lytics: false } : {}) } });
  const setBrand = (i: number, p: Partial<SolutionInput["brands"][number]>) => set({ brands: input.brands.map((b, j) => (j === i ? { ...b, ...p } : b)) });
  const download = () => {
    const blob = new Blob([JSON.stringify({ input: bp.input, blueprint: { brands: bp.brands.map((b) => ({ ...b, archetype: b.archetype.id })), components: bp.components, totals: bp.totals, calls: bp.calls, risks: bp.risks } }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `blueprint-${input.client.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
  };
  const share = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?i=${code}`); setToast("Link copied"); } catch { setToast("Copy failed: use the address bar"); }
  };
  const fill = async () => {
    const text = brief.trim();
    if (!text || busy) return;
    setBusy(true);
    const before = input;
    let result: { source: "ai" | "rules"; model?: string; changes: Partial<SolutionInput>; notes: string[]; matched: boolean; fallbackReason?: string } | undefined;
    try {
      if (aiInfo.ai) {
        const res = await fetch("/api/solution-parse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, current: before }) });
        if (res.ok) result = await res.json();
      }
    } catch { /* fall through to the local rules */ }
    if (!result) { const p = parseBrief(text, before); result = { source: "rules", changes: p.changes, notes: p.notes, matched: p.matched }; }
    if (result.matched) setInput((x) => ({ ...x, ...result!.changes }));
    setUnderstood({ source: result.source, model: result.model, notes: result.notes, matched: result.matched, undo: before, fallback: result.fallbackReason });
    setBusy(false);
  };
  const launchBlocked = input.hosting === "launch" && bp.hosting !== "launch";

  return (
    <div className={focusMode ? "fixed inset-0 z-40 overflow-y-auto bg-[#f7f7fb] px-5 py-4" : ""}>
      {focusMode && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-md border border-venus-border bg-white px-4 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded bg-venus-primary text-white"><Icon name="wand" className="h-4 w-4" /></span>
            <span className="text-sm font-bold text-venus-ink">Solution Builder</span>
            <span className="text-xs text-venus-muted truncate">· {input.client}</span>
          </div>
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            title="Exit Focus Mode (Esc or ⌘.)"
            className="inline-flex items-center gap-1.5 rounded border border-venus-primary bg-venus-tint px-3 py-1.5 text-xs font-semibold text-venus-primary hover:bg-venus-primary hover:text-white transition"
          >
            <Icon name="x" className="h-3.5 w-3.5" />Exit Focus
          </button>
        </div>
      )}
      <div className={focusMode ? "grid gap-6 lg:grid-cols-[400px_1fr]" : "grid gap-8 lg:grid-cols-[372px_1fr]"}>
        <form className={focusMode ? "flex flex-col gap-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-5.5rem)] lg:self-start [transform:translateZ(0)]" : "flex flex-col gap-3 lg:sticky lg:top-40 lg:max-h-[calc(100vh-11rem)] lg:self-start [transform:translateZ(0)]"} onSubmit={(e) => e.preventDefault()} aria-label="Solution settings">
          <div className="flex flex-col gap-3 lg:overflow-y-auto lg:pr-1">
            <section className="rounded-md border border-venus-tint-border bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
              <h3 className="flex items-center gap-2 text-sm font-bold text-venus-ink"><span className="grid h-7 w-7 place-items-center rounded bg-venus-primary text-white"><Icon name="wand" className="h-4 w-4" /></span>Describe your client</h3>
              <textarea aria-label="Describe your client" value={brief} onChange={(e) => setBrief(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void fill(); } }} rows={3} maxLength={800}
                placeholder="e.g. A fashion retailer with 3 brands in en, fr, it. Classic, strong CMS and workflow." className={inputCls + " mt-3 resize-none"} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["3 fashion brands in en, fr, it. Classic, strong CMS and workflow", "A beauty brand in 4 languages incl. Japanese, with agents and Brand Kit, go live", "Also add German and drop agents"].map((x) => (
                  <button key={x} type="button" onClick={() => setBrief(x)} className="rounded border border-venus-border bg-venus-bg px-2 py-0.5 text-left text-[11px] text-venus-muted hover:border-venus-primary hover:bg-venus-tint hover:text-venus-primary">{x.length > 38 ? x.slice(0, 36) + "…" : x}</button>
                ))}
              </div>
              <button type="button" onClick={() => void fill()} disabled={busy || !brief.trim()} className="mt-3 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded border border-venus-primary bg-venus-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-venus-primary-hover disabled:opacity-40">
                {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> : <Icon name="wand" className="h-4 w-4" />}{busy ? "Reading…" : "Fill the form"}
              </button>
              <p className="mt-2 flex items-center justify-between gap-2 text-[11px] text-venus-muted">
                <span>{aiInfo.ai ? <>Read by <b className="text-venus-ink">{aiInfo.model}</b>, checked by rules</> : "Read by rules, no AI"}</span>
                <span className="flex items-center gap-2">
                  {brief && <button type="button" onClick={() => { setBrief(""); setUnderstood(null); }} className="font-semibold text-venus-primary hover:underline">Clear</button>}
                  <kbd className="rounded border border-venus-border bg-venus-subtle px-1.5 py-0.5 font-sans text-[10px] text-venus-ink">⌘ ↵</kbd>
                </span>
              </p>
              {understood && (
                <div className={`mt-3 rounded-md border p-3 text-xs ${understood.matched ? "border-venus-success-bd bg-venus-success-bg" : "border-amber-200 bg-[#fffaf0]"}`} role="status" aria-live="polite">
                  <p className={`flex items-center gap-1.5 font-bold ${understood.matched ? "text-venus-success-fg" : "text-venus-ink"}`}>
                    <Icon name={understood.matched ? "check" : "info"} className="h-4 w-4" />{understood.matched ? `Understood (${understood.source === "ai" ? understood.model : "rules"})` : "Nothing to change"}
                    {understood.matched && <button type="button" onClick={() => { setInput(understood.undo); setUnderstood(null); }} className="ml-auto rounded border border-venus-success-bd bg-white px-2 py-0.5 text-[11px] font-semibold text-venus-ink hover:bg-venus-subtle">Undo</button>}
                  </p>
                  {understood.matched ? <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-venus-ink/85">{understood.notes.map((n) => <li key={n}>{n}</li>)}</ul> : <p className="mt-1 text-venus-ink/75">I did not find anything to change. Try: brands, industry, languages (en, fr, it), capabilities (workflow, personalization, agents), hosting or go live.</p>}
                  {understood.fallback && <p className="mt-1.5 text-[11px] text-[#9a6a00]">The AI reader was unavailable ({understood.fallback}); the rules read it instead.</p>}
                </div>
              )}
            </section>

            <div className="rounded-md border border-venus-border bg-venus-subtle p-3.5 text-venus-ink">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-venus-muted"><Icon name="wand" className="h-3.5 w-3.5 text-venus-primary" />Start from an example</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button key={p.id} type="button" title={p.hint} onClick={() => { setInput(p.input); setConfirmStack(null); setOpenLogsStack(null); setTab("summary"); }} className="rounded border border-venus-border bg-white px-2.5 py-1 text-xs font-semibold text-venus-ink hover:border-venus-primary hover:bg-venus-tint hover:text-venus-primary">{p.label}</button>
                ))}
              </div>
            </div>

            <Step n={1} icon="building" title="Client">
              <input aria-label="Client name" className={inputCls} value={input.client} onChange={(e) => set({ client: e.target.value })} placeholder="Client name" />
            </Step>

            <Step n={2} icon="tag" title="Brands" hint={`${input.brands.length} of ${PLAN.stacks - PLAN.stacksUsed} · one stack each`}>
              <div className="space-y-3">
                {input.brands.map((b, i) => (
                  <div key={i} className="rounded-xl bg-paper p-2.5">
                    <div className="flex items-center gap-2">
                      <input aria-label={`Brand ${i + 1} name`} className={inputCls} value={b.name} onChange={(e) => setBrand(i, { name: e.target.value })} />
                      {input.brands.length > 1 && <button type="button" aria-label={`Remove ${b.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-cement hover:bg-white hover:text-ink" onClick={() => set({ brands: input.brands.filter((_, j) => j !== i) })}><Icon name="x" className="h-4 w-4" /></button>}
                    </div>
                    <div className="mt-2 grid grid-cols-6 gap-1" role="radiogroup" aria-label={`Industry of ${b.name}`}>
                      {(Object.keys(ARCHETYPES) as ArchetypeId[]).map((id) => {
                        const a = ARCHETYPES[id];
                        const on = b.archetype === id;
                        return (
                          <button key={id} type="button" role="radio" aria-checked={on} aria-label={a.label + (a.status === "proposed" ? " (proposed)" : "")} title={`${a.label}${a.status === "proposed" ? " (proposed: model designed, not built)" : ` (proven: like ${a.example})`}`} onClick={() => setBrand(i, { archetype: id })}
                            className={`relative flex flex-col items-center gap-0.5 rounded border px-1 py-1.5 text-[10px] font-semibold ${on ? "border-venus-primary bg-venus-tint text-venus-primary ring-1 ring-venus-primary/30" : "border-transparent bg-white text-venus-muted hover:border-venus-border hover:text-venus-ink"}`}>
                            <Icon name={INDUSTRY_ICON[id]} className="h-5 w-5" />{INDUSTRY_SHORT[id]}
                            {a.status === "proposed" && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#f2c46d]" aria-hidden />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                {input.brands.length < PLAN.stacks - PLAN.stacksUsed ? (
                  <button type="button" className="flex items-center gap-1.5 text-sm font-semibold text-ameth-shade hover:underline" onClick={() => set({ brands: [...input.brands, { name: `Brand ${input.brands.length + 1}`, archetype: "outdoor" }] })}><Icon name="plus" className="h-4 w-4" />Add a brand</button>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => setTemplatesOpen(true)}
                  className="inline-flex items-center gap-1 rounded border border-venus-border bg-white px-2 py-1 text-[11px] font-semibold text-venus-primary hover:border-venus-primary hover:bg-venus-tint"
                >
                  <Icon name="layers" className="h-3.5 w-3.5" />Compare templates
                </button>
              </div>
              {Object.values(ARCHETYPES).some((a) => a.status === "proposed") && (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-cement"><span className="h-1.5 w-1.5 rounded-full bg-[#f2c46d]" />proposed industry: same model, attributes not built yet</p>
              )}
            </Step>

            <Step n={3} icon="globe" title="Languages" hint={`${bp.locales.length} of ${PLAN.locales}`}>
              <label className="block text-[11px] font-semibold text-cement">Master language
                <select className={inputCls + " mt-1"} value={input.masterLocale} onChange={(e) => set({ masterLocale: e.target.value, locales: input.locales.filter((l) => l !== e.target.value) })}>
                  {locales.map((l) => <option key={l.code} value={l.code}>{l.code} · {l.name}</option>)}
                </select>
              </label>
              <p className="mb-1 mt-3 text-[11px] font-semibold text-cement">Also translated into</p>
              <div className="flex min-h-7 flex-wrap gap-1.5">
                {input.locales.length === 0 && <span className="text-xs text-cement">Nothing yet: single-language site</span>}
                {input.locales.map((l) => (
                  <button key={l} type="button" title={`Remove ${localeName(l)}`} className="group flex items-center gap-1 rounded-full bg-ameth-subtle py-0.5 pl-2.5 pr-1.5 text-xs font-semibold text-ameth-shade hover:bg-ameth-light" onClick={() => set({ locales: input.locales.filter((x) => x !== l) })}>
                    {l}<span className="font-normal text-ameth-shade/70">{localeName(l).split(" - ")[0]}</span><Icon name="x" className="h-3 w-3 opacity-60 group-hover:opacity-100" />
                  </button>
                ))}
              </div>
              <div className="relative mt-2">
                <Icon name="search" className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-cement" />
                <input list="sb-locales" aria-label="Add a language" placeholder="Add a language, e.g. ja-jp" className={inputCls + " pl-9"} value={localeDraft} onChange={(e) => setLocaleDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLocale(localeDraft); } }} onBlur={() => addLocale(localeDraft)} />
                <datalist id="sb-locales">{locales.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</datalist>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {SUGGESTED_LOCALES.filter((l) => l !== input.masterLocale && !input.locales.includes(l)).slice(0, 8).map((l) => <button key={l} type="button" className="rounded-full border border-line px-2 py-0.5 text-[11px] text-cement hover:border-ink hover:text-ink" onClick={() => addLocale(l)}>+ {l}</button>)}
              </div>
            </Step>

            <Step n={4} icon="layers" title="Capabilities" hint="tap to switch on or off">
              <div className="grid grid-cols-2 gap-2">
                {FEATURES.map((x) => {
                  const on = f[x.key];
                  const disabled = x.key === "lytics" && !f.personalize;
                  return (
                    <button key={x.key} type="button" role="switch" aria-checked={on} disabled={disabled} title={disabled ? "Lytics feeds Personalize: switch Personalize on first" : undefined} onClick={() => toggle(x.key)}
                      className={`relative flex flex-col items-start gap-1 rounded-md border p-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${on ? "border-venus-primary bg-venus-tint ring-1 ring-venus-primary/25" : "border-venus-border bg-white hover:border-venus-primary/50 hover:bg-venus-bg"}`}>
                      <span className="flex w-full items-center gap-1.5">
                        <Icon name={x.icon} className={`h-4 w-4 ${on ? "text-venus-primary" : "text-venus-muted"}`} />
                        <span className={`text-[13px] font-bold ${on ? "text-venus-primary" : "text-venus-ink"}`}>{x.title}</span>
                        <span className={`ml-auto grid h-4 w-4 place-items-center rounded ${on ? "bg-venus-primary text-white" : "border border-venus-border bg-white"}`}>{on && <Icon name="check" className="h-3 w-3" />}</span>
                      </span>
                      <span className="text-[11px] leading-snug text-venus-muted">{disabled ? "Needs Personalize" : x.text}</span>
                      <span className="flex items-center gap-1 text-[10px] text-venus-muted"><span className={`h-1.5 w-1.5 rounded-full ${x.proven ? "bg-venus-success-fg" : "bg-[#f2c46d]"}`} />{x.proven ? "proven" : "proposed"}</span>
                    </button>
                  );
                })}
              </div>
            </Step>

            <Step n={5} icon="package" title="Content per brand">
              <div className="grid grid-cols-3 gap-2">
                <Stepper icon="package" label="products" value={input.content.products} min={1} max={50} onChange={(n) => set({ content: { ...input.content, products: n } })} />
                <Stepper icon="grid" label="collections" value={input.content.collections} min={0} max={20} onChange={(n) => set({ content: { ...input.content, collections: n } })} />
                <Stepper icon="book" label="stories" value={input.content.stories} min={0} max={20} onChange={(n) => set({ content: { ...input.content, stories: n } })} />
              </div>
            </Step>

            <Step n={6} icon="server" title="Hosting">
              <div className="flex gap-2" role="radiogroup" aria-label="Hosting">
                <ChoiceCard selected={input.hosting === "vercel"} onClick={() => set({ hosting: "vercel" })} icon="triangle" title="Vercel" text="One project per brand, deploys from Git or the CLI" />
                <ChoiceCard selected={input.hosting === "launch"} onClick={() => set({ hosting: "launch" })} icon="rocket" title="Launch" text="Contentstack's own hosting, org login optional" note={launchBlocked ? "Trial has 1 project, in use: plan uses Vercel" : undefined} />
              </div>
            </Step>

            <Step n={7} icon="flask" title="Estimate shown" hint="tables show both">
              <div className="flex gap-2" role="radiogroup" aria-label="Estimate shown">
                <ChoiceCard selected={input.estimate === "demo"} onClick={() => set({ estimate: "demo" })} icon="flask" title="Demo" text="A working showcase built with the kit" />
                <ChoiceCard selected={input.estimate === "live"} onClick={() => set({ estimate: "live" })} icon="shield" title="Live" text="Production: real content, QA, go-live" />
              </div>
            </Step>

            {bp.errors.length > 0 && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">{bp.errors.map((e) => <div key={e}>{e}</div>)}</div>}
          </div>

          <div className="rounded-md border border-venus-border bg-white p-3 shadow-md" role="group" aria-label="Actions">
            <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-venus-muted" aria-live="polite">
              <b className="text-venus-ink">{bp.totals.stacks} {bp.totals.stacks === 1 ? "stack" : "stacks"}</b>·<span>{bp.locales.length} {bp.locales.length === 1 ? "language" : "languages"}</span>·<b className="text-venus-ink">{fmtRange(bp.totals.days[input.estimate])} days</b><span>{input.estimate}</span>
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPdfOpen(true)} disabled={bp.errors.length > 0} className="flex flex-1 items-center justify-center gap-2 rounded border border-venus-primary bg-venus-primary px-4 py-2 text-sm font-semibold text-white hover:bg-venus-primary-hover disabled:opacity-40"><Icon name="book" className="h-4 w-4" />Solution PDF</button>
              <button type="button" onClick={share} title="Copy a link to this setup" aria-label="Copy link" className="grid h-9 w-9 place-items-center rounded border border-venus-border bg-white text-venus-ink hover:border-venus-primary hover:bg-venus-tint hover:text-venus-primary"><Icon name="link" className="h-4 w-4" /></button>
              <button type="button" onClick={download} title="Download the blueprint as JSON" aria-label="Download blueprint JSON" className="grid h-9 w-9 place-items-center rounded border border-venus-border bg-white text-venus-ink hover:border-venus-primary hover:bg-venus-tint hover:text-venus-primary"><Icon name="download" className="h-4 w-4" /></button>
              <button type="button" onClick={resetForm} title="Reset form to defaults" aria-label="Reset form" className="grid h-9 w-9 place-items-center rounded border border-venus-border bg-white text-venus-ink hover:border-venus-primary hover:bg-venus-tint hover:text-venus-primary"><Icon name="reset" className="h-4 w-4" /></button>
            </div>
            <p className={`mt-2 h-4 text-center text-[11px] font-semibold text-venus-primary transition-opacity ${toast ? "opacity-100" : "opacity-0"}`} role="status">{toast}</p>
          </div>

          {provisionEnabled && (
            <section className="rounded-md border border-venus-border bg-white p-3 shadow-sm" aria-label="Provision stacks">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-venus-ink">
                  <Icon name="rocket" className="h-3.5 w-3.5 text-venus-primary" />
                  <span>Provision Stacks</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-venus-muted">Async · safe to leave</span>
                  <button
                    type="button"
                    onClick={() => { clearProvisionSection(); setToast("Provision Stacks cleared"); }}
                    title="Clear provision status back to fresh state"
                    className="rounded border border-venus-border bg-white px-1.5 py-0.5 text-[10px] font-semibold text-venus-muted hover:border-venus-primary hover:text-venus-primary"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <div className="flex max-h-60 flex-col gap-2 overflow-y-auto pr-0.5">
                {bp.brands.map((b) => {
                  const runnable = RUNNABLE_INDUSTRIES.has(b.archetype.id);
                  const rawJob = dismissedStacks[b.stack] ? undefined : jobs[b.stack];
                  const templateChanged = Boolean(rawJob && rawJob.industry && rawJob.industry !== b.archetype.id && rawJob.status !== "generating" && rawJob.status !== "provisioning");
                  const job = templateChanged ? undefined : rawJob;
                  const active = job?.status === "generating" || job?.status === "provisioning";
                  const done = job?.status === "completed";
                  const failed = job?.status === "failed";
                  const confirming = confirmStack === b.stack;
                  const logsOpen = openLogsStack === b.stack;
                  return (
                    <div key={b.stack} className="rounded border border-venus-border bg-venus-bg/60 p-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-bold text-venus-ink">{b.name}</span>
                            <code className="rounded bg-white px-1 py-0.5 text-[10px] text-venus-muted border border-venus-border">{b.stack}</code>
                          </div>
                          <div className="mt-0.5 text-[10px] text-venus-muted">
                            {INDUSTRY_SHORT[b.archetype.id]} · {templateChanged ? <span className="font-semibold text-amber-700">template changed (will regenerate)</span> : runnable ? "runnable model" : "blueprint only"}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {!runnable ? (
                            <span className="rounded bg-white px-2 py-1 text-[10px] text-venus-muted border border-venus-border">Plan only</span>
                          ) : active ? (
                            <span className="inline-flex items-center gap-1 rounded bg-venus-tint px-2 py-1 text-[10px] font-semibold text-venus-primary">
                              <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-venus-primary/30 border-t-venus-primary" />
                              {job.progress}%
                            </span>
                          ) : confirming ? (
                            <>
                              <button
                                type="button"
                                disabled={startingStack === b.stack}
                                onClick={() => void startProvision(b.name, b.stack, templateChanged)}
                                className="rounded bg-venus-primary px-2 py-1 text-[10px] font-semibold text-white hover:bg-venus-primary-hover disabled:opacity-40"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmStack(null)}
                                className="rounded border border-venus-border bg-white px-1.5 py-1 text-[10px] text-venus-muted hover:text-venus-ink"
                              >
                                Cancel
                              </button>
                            </>
                          ) : done ? (
                            <>
                              {job.storefrontUrl && (
                                <a
                                  href={job.storefrontUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                  Open ↗
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={bp.errors.length > 0 || startingStack === b.stack}
                                onClick={() => setConfirmStack(b.stack)}
                                title="Re-run idempotent sync"
                                className="rounded border border-venus-border bg-white px-1.5 py-1 text-[10px] text-venus-muted hover:border-venus-primary hover:text-venus-primary"
                              >
                                Sync
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={bp.errors.length > 0 || startingStack === b.stack}
                              onClick={() => setConfirmStack(b.stack)}
                              className="rounded border border-venus-primary bg-white px-2 py-1 text-[10px] font-semibold text-venus-primary hover:bg-venus-tint disabled:opacity-40"
                            >
                              {failed ? "Retry" : "Provision"}
                            </button>
                          )}
                        </div>
                      </div>

                      {job && (active || done || failed) && (
                        <div className="mt-1.5 space-y-1">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white border border-venus-border">
                            <div
                              className={`h-full transition-all duration-300 ${failed ? "bg-red-500" : done ? "bg-emerald-500" : "bg-venus-primary"}`}
                              style={{ width: `${Math.max(4, Math.min(100, job.progress))}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className={`truncate ${failed ? "font-semibold text-red-700" : done ? "font-semibold text-emerald-700" : "text-venus-muted"}`} title={job.error || job.step}>
                              {failed ? job.error || job.step : job.step}
                            </span>
                            {job.logs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setOpenLogsStack(logsOpen ? null : b.stack)}
                                className="shrink-0 font-semibold text-venus-primary hover:underline"
                              >
                                {logsOpen ? "Hide logs" : "Logs"}
                              </button>
                            )}
                          </div>
                          {logsOpen && job.logs.length > 0 && (
                            <pre className="max-h-28 overflow-auto whitespace-pre-wrap rounded border border-venus-border bg-white p-1.5 font-mono text-[9.5px] leading-snug text-venus-ink">
                              {job.logs.slice(-15).join("\n")}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[10px] leading-snug text-venus-muted">
                Runs <code className="font-mono">--generate</code> (gpt-6-luna) + <code className="font-mono">--run</code> on EU Contentstack, then opens on <code className="font-mono">:3004</code>.
              </p>
            </section>
          )}
        </form>

        <div className="min-w-0">
          <div className="mb-6"><SolutionHero bp={bp} /></div>
          <div role="tablist" className="mb-4 flex flex-wrap items-center gap-1 border-b border-venus-border">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} type="button" onClick={() => setTab(t.id)} className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${tab === t.id ? "border-venus-primary bg-venus-tint/50 text-venus-primary" : "border-transparent text-venus-muted hover:text-venus-ink"}`}>
                <Icon name={t.icon} className="h-4 w-4" />{t.label}{t.id === "dryrun" ? ` (${bp.calls.length})` : ""}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              title="Toggle full-width Focus Mode (⌘.)"
              className={`ml-auto mb-1 inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition ${
                focusMode
                  ? "border-venus-primary bg-venus-tint text-venus-primary"
                  : "border-venus-border bg-white text-venus-muted hover:border-venus-primary hover:text-venus-primary"
              }`}
            >
              <Icon name="layers" className="h-3.5 w-3.5" />
              {focusMode ? "Exit Focus" : "Focus"}
            </button>
          </div>
          <Report bp={bp} sections={TABS.find((t) => t.id === tab)!.sections} />
        </div>
        {pdfOpen && <PdfModal code={code} filename={`solution-${input.client.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.pdf`} reportHref={reportHref} onClose={() => setPdfOpen(false)} />}
        {templatesOpen && <TemplatesModal onClose={() => setTemplatesOpen(false)} />}
      </div>
    </div>
  );
}
