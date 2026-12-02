"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ChatMessage } from "@/lib/assistant/chat-state";
import type { PublicCitation } from "@/lib/assistant/citations";
import { useAssistant } from "./AssistantProvider";
import { SparkIcon } from "./AskButton";
import { Markdown } from "./Markdown";
import { ConversationPdfButton, ExportBar } from "./AnswerPdfModal";
import { citationHref } from "@/lib/assistant/section-link";

const FOCUSABLE = 'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])';
const MOBILE = "(max-width: 767px)";

function useMobile(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => {
    const q = window.matchMedia(MOBILE);
    const on = () => setM(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return m;
}

function Citations({ id, list, label, noLink, openLabel, flash }: { id: string; list: PublicCitation[]; label: string; noLink: string; openLabel: string; flash: number | null }) {
  if (!list.length) return null;
  return (
    <div className="mt-3 border-t border-venus-border pt-2.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-venus-muted">{label}</p>
      <ol className="mt-1.5 space-y-1.5">
        {list.map((c) => (
          <li key={c.id} id={`cite-${id}-${c.id}`} tabIndex={-1} className={`-mx-1.5 flex gap-2 rounded px-1.5 py-1 text-xs outline-offset-2 transition-colors duration-500 ${flash === c.id ? "bg-venus-tint ring-1 ring-venus-primary" : ""}`}>
            <span className="mt-0.5 grid h-4 min-w-4 shrink-0 place-items-center rounded border border-venus-tint-border bg-venus-tint px-1 text-[10px] font-bold text-venus-primary">{c.id}</span>
            <span className="min-w-0">
              {c.url ? (
                <a href={citationHref(c) ?? c.url} target="_blank" rel="noopener noreferrer" aria-label={`${c.title}, ${openLabel}`} className="font-semibold text-venus-primary underline underline-offset-2 [overflow-wrap:anywhere]">
                  {c.title}<span aria-hidden> ↗</span>
                </a>
              ) : (
                <span className="font-medium [overflow-wrap:anywhere]" data-no-link>{c.title} <span className="font-normal text-venus-muted">({noLink})</span></span>
              )}
              {c.section && <span className="block text-venus-muted [overflow-wrap:anywhere]">{c.section}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Progress({ m }: { m: ChatMessage }) {
  const { s } = useAssistant();
  const p = m.progress;
  if (m.status !== "streaming" || !p || m.text) return null;
  return (
    <div className="space-y-1 rounded-md border border-venus-tint-border bg-venus-tint/70 px-3 py-2 text-xs text-venus-muted" aria-live="polite">
      <p className="flex items-center gap-2 font-semibold text-venus-primary"><span className="inline-block h-2 w-2 animate-pulse rounded-full bg-venus-primary motion-reduce:animate-none" aria-hidden />{p.sources > 0 ? `${p.sources} ${s.retrieved}` : s.searching}</p>
      {p.searches.slice(-3).map((q) => <p key={q} className="truncate pl-4">{s.searchingFor}: “{q}”</p>)}
      {p.sources > 0 && <p className="pl-4">{s.writing}</p>}
    </div>
  );
}

function ContextNote({ text }: { text: string }) {
  const { s } = useAssistant();
  return (
    <div role="note" data-assistant-context className="flex items-center gap-3 text-[11px] text-cement">
      <span aria-hidden className="h-px flex-1 bg-line" />
      <span className="max-w-[80%] truncate"><span className="uppercase tracking-widest">{s.nowViewing}</span>: <span className="font-semibold text-ink">{text}</span></span>
      <span aria-hidden className="h-px flex-1 bg-line" />
    </div>
  );
}

function Message({ m, last }: { m: ChatMessage; last: boolean }) {
  const { s, retry, busy } = useAssistant();
  // Clicking a [n] marker scrolls to its source, focuses it and highlights it for a moment.
  const [flash, setFlash] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onCite = useCallback((n: number) => {
    const el = document.getElementById(`cite-${m.id}-${n}`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el?.focus({ preventScroll: true });
    setFlash(n);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 2200);
  }, [m.id]);
  if (m.role === "context") return <ContextNote text={m.text} />;
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-md rounded-br-sm bg-venus-primary px-3.5 py-2 text-sm text-white shadow-xs [overflow-wrap:anywhere]">
          <span className="sr-only">{s.you}: </span>{m.text}
        </p>
      </div>
    );
  }
  return (
    <div className="flex gap-2.5" data-assistant-message data-status={m.status}>
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded bg-venus-primary text-white"><SparkIcon className="h-3.5 w-3.5" /></span>
      <div className="min-w-0 flex-1 rounded-md border border-venus-border bg-white p-3 shadow-2xs">
        <span className="sr-only">{s.assistant}: </span>
        <Progress m={m} />
        {m.text && <Markdown text={m.text} citations={m.citations} onCite={onCite} copyLabel={s.copyCode} copiedLabel={s.copied} />}
        {m.status === "streaming" && m.text && <span className="mt-1 inline-block h-3 w-1.5 animate-pulse rounded-sm bg-ameth motion-reduce:animate-none" aria-hidden />}
        {m.insufficient && <p className="mt-2 text-xs text-cement">{s.insufficient}</p>}
        {m.truncated && <p className="mt-2 text-xs text-cement">{s.truncated}</p>}
        {m.status === "stopped" && <p className="mt-2 text-xs italic text-cement">{s.stopped}</p>}
        {m.status === "error" && (
          <div role="alert" className="mt-1 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-900 ring-1 ring-red-200">
            <p>{s.errors[m.error ?? "UNAVAILABLE"]}</p>
            {last && !busy && <button type="button" onClick={retry} className="mt-1.5 font-semibold underline underline-offset-2">{s.retry}</button>}
          </div>
        )}
        {m.status === "done" && m.text.trim() && <ExportBar m={m} />}
        {m.citations && <Citations id={m.id} list={m.citations} label={s.sources} noLink={s.noLink} openLabel={s.openSource} flash={flash} />}
      </div>
    </div>
  );
}

export function AssistantPanel() {
  const { open, closePanel, messages, busy, restoring, send, stop, newConversation, s, ui, suggestions, triggerRef } = useAssistant();
  const mobile = useMobile();
  const panel = useRef<HTMLElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [draft, setDraft] = useState("");
  // Desktop only: double the width (460 -> 920px, never wider than the screen less a margin). Remembered for the tab.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    queueMicrotask(() => { try { setWide(sessionStorage.getItem("lp-assistant-wide") === "1"); } catch { /* ignore */ } });
  }, []);
  const toggleWide = () => setWide((w) => { try { sessionStorage.setItem("lp-assistant-wide", w ? "0" : "1"); } catch { /* ignore */ } return !w; });
  useEffect(() => {
    document.documentElement.style.setProperty("--assistant-w", wide ? "920px" : "460px");
  }, [wide]);
  // On desktop the panel sits below the sticky header so Ask AI, language and persona stay usable while it is open.
  // The header is below the announcement bar at the top of the page and sticks to the top once scrolled: follow its bottom edge.
  const [top, setTop] = useState(0);
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const measure = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const next = Math.max(0, Math.round(document.querySelector("header")?.getBoundingClientRect().bottom ?? 0));
        setTop((prev) => (prev === next ? prev : next));
      });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [open]);
  // Lets site styles move other fixed tools (the demo inspector button) out from under the open panel.
  useEffect(() => {
    document.documentElement.dataset.assistantOpen = open ? "true" : "false";
    return () => { delete document.documentElement.dataset.assistantOpen; };
  }, [open]);

  // Opening moves focus to the question box; closing returns it to the Ask AI button if focus was inside the panel.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      // The panel turns visible as its slide starts, and a hidden element cannot take focus: try until it does.
      let tries = 0;
      const timer = setInterval(() => {
        input.current?.focus({ preventScroll: true });
        if (document.activeElement === input.current || ++tries > 15) clearInterval(timer);
      }, 30);
      wasOpen.current = true;
      return () => clearInterval(timer);
    }
    if (!open && wasOpen.current) {
      wasOpen.current = false;
      if (panel.current?.contains(document.activeElement) || document.activeElement === document.body) triggerRef.current?.focus();
    }
  }, [open, triggerRef]);

  // Escape closes. On a phone the panel is a modal screen: the page behind does not scroll and Tab stays inside.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); closePanel(); return; }
      if (e.key === "Tab" && mobile && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0]!, last = items.at(-1)!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, mobile, closePanel]);

  useEffect(() => {
    if (!open || !mobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open, mobile]);

  // Follow the answer as it is written, unless the visitor scrolled up to read.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, restoring]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || !draft.trim()) return;
    send(draft);
    setDraft("");
    stick.current = true;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };

  return (
    <aside id="assistant-panel" ref={panel} role="dialog" aria-modal={mobile && open ? "true" : undefined} aria-labelledby="assistant-title" aria-hidden={!open} inert={!open} data-open={open} style={{ "--lp-top": `${top}px`, "--lp-w": wide ? "920px" : "460px" } as React.CSSProperties}
      className={`fixed inset-y-0 right-0 z-[60] md:top-[var(--lp-top)] md:z-30 flex w-full flex-col border-l border-venus-border bg-venus-bg text-venus-ink shadow-2xl transition-[transform,visibility,width] duration-300 ease-out motion-reduce:transition-none md:w-[min(var(--lp-w),calc(100vw-96px))] ${open ? "visible translate-x-0" : "invisible translate-x-full"}`}>
      <header className="flex items-center gap-2.5 border-b border-venus-border bg-white px-4 py-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-venus-primary text-white"><SparkIcon className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="assistant-title" className="text-[15px] font-bold leading-tight text-venus-ink">{s.title}</h2>
          <p className="truncate text-xs text-venus-muted">{s.subtitle}</p>
        </div>
        <ConversationPdfButton disabled={busy || !messages.some((m) => m.role === "assistant" && m.status === "done" && m.text.trim())} />
        <button type="button" onClick={newConversation} disabled={messages.length === 0 && !busy} className="rounded border border-venus-border bg-white px-2.5 py-1 text-xs font-semibold text-venus-ink hover:bg-venus-subtle disabled:opacity-40">{s.newConversation}</button>
        <button type="button" onClick={toggleWide} aria-label={wide ? s.collapse : s.expand} aria-pressed={wide} data-assistant-wide-toggle className="hidden h-7 w-7 place-items-center rounded border border-venus-border bg-white text-venus-muted hover:bg-venus-subtle hover:text-venus-ink md:grid">
          {wide ? (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
          )}
        </button>
        <button type="button" onClick={closePanel} aria-label={s.close} className="grid h-7 w-7 place-items-center rounded border border-venus-border bg-white text-venus-muted hover:bg-venus-subtle hover:text-venus-ink">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>

      <div ref={scroller} role="log" aria-label={s.conversationLabel} aria-busy={busy} tabIndex={0}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="flex-1 space-y-4 overflow-y-auto px-4 py-4 outline-offset-[-2px]">
        {messages.length === 0 ? (
          restoring ? <p className="text-sm text-venus-muted">{s.restoring}</p> : (
            <div data-assistant-welcome className="rounded-md border border-venus-border bg-white p-4">
              {ui.contextLabel && <p className="mb-2 inline-flex max-w-full items-center truncate rounded border border-venus-tint-border bg-venus-tint px-2 py-0.5 text-[11px] font-semibold text-venus-primary" data-assistant-context-label>{ui.contextLabel}</p>}
              <h3 className="text-lg font-bold text-venus-ink" data-assistant-welcome-title>{ui.welcomeTitle}</h3>
              <p className="mt-1.5 text-sm text-venus-muted" data-assistant-welcome-description>{ui.welcomeDescription}</p>
              {ui.contextSummary && <p className="mt-2 text-xs text-venus-muted" data-assistant-context-summary>{ui.contextSummary}</p>}
              {ui.contextLabel && ui.ctaLabel && (
                <button type="button" onClick={() => send(s.overviewQuestion.replace("{name}", ui.contextLabel!))} disabled={busy} data-assistant-cta
                  className="mt-3 rounded border border-venus-primary bg-venus-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-venus-primary-hover disabled:opacity-50">{ui.ctaLabel}</button>
              )}
              {suggestions.length > 0 && (
                <>
                  <p className="mt-5 text-[11px] font-bold uppercase tracking-wider text-venus-muted">{s.suggestedHeading}</p>
                  <ul className="mt-2 space-y-1.5" data-assistant-suggestions>
                    {suggestions.map((q) => (
                      <li key={q}>
                        <button type="button" onClick={() => send(q)} disabled={busy} className="w-full rounded-md border border-venus-border bg-venus-bg px-3 py-2 text-left text-[13px] text-venus-ink transition hover:border-venus-primary hover:bg-venus-tint hover:text-venus-primary disabled:opacity-50">{q}</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )
        ) : messages.map((m, i) => <Message key={m.id} m={m} last={i === messages.length - 1} />)}
      </div>

      <form onSubmit={submit} className="border-t border-venus-border bg-white p-3">
        {messages.length > 0 && suggestions.length > 0 && (
          // Suggestions for the page being viewed. They stay in the layout while an answer is written (hidden, not removed),
          // so nothing moves, and they follow the page as the visitor navigates without touching the conversation.
          <div role="group" aria-label={s.suggestedForPage} data-assistant-chips aria-hidden={busy} className={`mb-2 flex gap-1.5 overflow-x-auto pb-0.5 ${busy ? "invisible" : ""}`}>
            {suggestions.map((q) => (
              <button key={q} type="button" tabIndex={busy ? -1 : 0} onClick={() => send(q)} disabled={busy} className="max-w-[260px] shrink-0 truncate rounded border border-venus-border bg-venus-bg px-2.5 py-1 text-xs font-medium text-venus-ink hover:border-venus-primary hover:bg-venus-tint hover:text-venus-primary" title={q}>{q}</button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 rounded-md border border-venus-border bg-venus-bg p-2 focus-within:border-venus-primary focus-within:bg-white focus-within:ring-2 focus-within:ring-venus-primary/15">
          <label htmlFor="assistant-input" className="sr-only">{s.placeholder}</label>
          <textarea id="assistant-input" ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown} rows={1} maxLength={1000} placeholder={s.placeholder}
            className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-venus-ink outline-none placeholder:text-venus-muted" />
          {busy ? (
            <button type="button" onClick={stop} className="shrink-0 rounded border border-venus-ink bg-venus-ink px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90">{s.stop}</button>
          ) : (
            <button type="submit" disabled={!draft.trim()} className="shrink-0 rounded border border-venus-primary bg-venus-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-venus-primary-hover disabled:opacity-40">{s.send}</button>
          )}
        </div>
        <p className="mt-2 px-1 text-[11px] leading-snug text-venus-muted">{s.disclaimer}</p>
      </form>
    </aside>
  );
}
