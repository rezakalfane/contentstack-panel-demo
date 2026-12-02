"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ChatMessage } from "@/lib/assistant/chat-state";
import { answerMarkdown } from "@/lib/assistant/export";
import { useAssistant } from "./AssistantProvider";

// Taking an answer out of the panel: Copy (Markdown with the sources) and PDF, for one answer or the whole conversation, shown in a preview
// window like the Solution PDF's. The PDF is made by /api/assistant/pdf from the visitor's own stored conversation; a site with no usable
// browser still gets the document preview and a Save as PDF button (the browser's print dialog).

type State = { kind: "loading" } | { kind: "pdf"; url: string; ms: number; name: string } | { kind: "print"; html: string; reason: string; detail?: string } | { kind: "notfound" } | { kind: "busy" };

/**
 * The preview window. It is rendered in a portal on <body>: the panel is translated, and a fixed element inside a transformed one
 * would be positioned against the panel instead of the screen. Escape closes only this window (the panel's own handler skips a
 * defaultPrevented key), and focus goes back to the button that opened it.
 */
function PdfModal({ scope, text, onClose }: { scope: "answer" | "conversation"; text?: string; onClose: () => void }) {
  const { s, locale } = useAssistant();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const ctl = useRef<AbortController | null>(null);
  const urlRef = useRef<string | undefined>(undefined);
  // One request per attempt, whatever React does with effects: in development it runs each effect twice, and a second request would use
  // up the visitor's allowance and the browser. The job is kept here and both runs of the effect wait for the same one.
  const jobs = useRef(new Map<number, Promise<State>>());

  // Leaving the window cancels the request still in flight; the server then skips the render.
  const close = () => { ctl.current?.abort(); onClose(); };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      ctl.current?.abort();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("keydown", onKey, true); opener?.focus?.({ preventScroll: true }); };
  }, [onClose]);

  const run = async (): Promise<State> => {
    const c = new AbortController();
    ctl.current = c;
    const t0 = performance.now();
    const post = (format: "pdf" | "html") => fetch("/api/assistant/pdf", {
      method: "POST", headers: { "content-type": "application/json" }, signal: c.signal,
      body: JSON.stringify({ scope, ...(scope === "answer" ? { text } : {}), format, locale }),
    });
    try {
      const r = await post("pdf");
      if (r.ok) {
        const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "answer.pdf";
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(await r.blob());
        return { kind: "pdf", url: urlRef.current, ms: Math.round(performance.now() - t0), name };
      }
      if (r.status === 404) return { kind: "notfound" };
      if (r.status === 429) return { kind: "busy" };
      const j = (await r.json().catch(() => null)) as { error?: { code?: string; detail?: string } } | null;
      // The file cannot be made here: show the document itself, to be saved with the browser's print dialog.
      const h = await post("html");
      return { kind: "print", html: h.ok ? await h.text() : "", reason: j?.error?.code ?? `HTTP ${r.status}`, detail: j?.error?.detail };
    } catch (e) {
      return (e as Error).name === "AbortError" ? { kind: "loading" } : { kind: "print", html: "", reason: "NETWORK" };
    }
  };

  useEffect(() => {
    let alive = true;
    let job = jobs.current.get(attempt);
    if (!job) { job = run(); jobs.current.set(attempt, job); }
    void job.then((st) => { if (alive && !(st.kind === "loading")) setState(st); });
    return () => { alive = false; };
    // one export per opening (and per retry): later changes of the conversation must not restart it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);
  const retry = () => { setState({ kind: "loading" }); setAttempt((n) => n + 1); };

  const print = () => { const w = frameRef.current?.contentWindow; if (w) { w.focus(); w.print(); } };
  const title = scope === "conversation" ? s.pdfTitleConversation : s.pdfTitle;
  const sub = state.kind === "busy" ? "" : state.kind === "pdf" ? s.pdfGenerated.replace("{s}", (state.ms / 1000).toFixed(1)) : state.kind === "print" ? s.pdfPreviewOnly : state.kind === "loading" ? s.pdfGenerating : "";

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-venus-border bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-venus-border bg-white px-5 py-3">
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-venus-ink">{title}</p>
            <p className="truncate text-xs text-venus-muted">{state.kind === "pdf" ? `${state.name} · ${sub}` : sub}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {state.kind === "print" && state.html && <button type="button" onClick={print} className="rounded border border-venus-primary bg-venus-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-venus-primary-hover">{s.pdfSaveAs}</button>}
            {state.kind === "pdf" && <a href={state.url} target="_blank" rel="noopener" className="rounded border border-venus-primary bg-white px-3 py-1.5 text-xs font-semibold text-venus-primary hover:bg-venus-tint">{s.pdfOpen} ↗</a>}
            {state.kind === "pdf" && <a href={state.url} download={state.name} className="rounded border border-venus-primary bg-venus-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-venus-primary-hover">⬇ {s.pdfDownload}</a>}
            <button ref={closeRef} type="button" onClick={close} className="rounded border border-venus-border bg-white px-3 py-1.5 text-xs font-semibold text-venus-ink hover:bg-venus-subtle">✕ {s.pdfClose}</button>
          </div>
        </div>
        <div className="relative flex flex-1 flex-col bg-[#EEF1F7]">
          {state.kind === "pdf" && <iframe title={title} src={`${state.url}#view=FitH&navpanes=0`} className="h-full w-full flex-1 border-0" />}
          {state.kind === "loading" && (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-venus-muted" role="status">
              <div className="flex flex-col items-center gap-2.5 rounded-md border border-venus-border bg-white px-7 py-5 shadow-md">
                <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-venus-tint-border border-t-venus-primary motion-reduce:animate-none" />
                <p className="text-sm font-semibold text-venus-ink">{s.pdfRendering}</p>
              </div>
            </div>
          )}
          {state.kind === "busy" && (
            <div role="alert" className="m-6 flex flex-wrap items-center gap-3 rounded-md border border-venus-border bg-white px-4 py-3 text-sm text-venus-ink shadow-xs">
              <span>{s.pdfBusy}</span>
              <button type="button" onClick={retry} className="rounded border border-venus-primary bg-venus-primary px-3 py-1 text-xs font-semibold text-white hover:bg-venus-primary-hover">{s.pdfRetry}</button>
            </div>
          )}
          {state.kind === "notfound" && <p role="alert" className="m-6 rounded-md border border-venus-border bg-white px-4 py-3 text-sm text-venus-ink">{s.pdfNotFound}</p>}
          {state.kind === "print" && (
            <div className="flex h-full flex-col">
              <p className="border-b border-venus-border bg-[#fffaf0] px-4 py-2 text-xs text-venus-ink/85">
                {state.reason === "PDF_UNAVAILABLE" ? s.pdfNoBrowser : s.pdfFallback}
                {state.detail && <span className="mt-1 block break-words font-mono text-[10px] text-venus-muted">{s.pdfWhy.replace("{detail}", state.detail)}</span>}
              </p>
              {state.html ? <iframe ref={frameRef} title={title} sandbox="allow-same-origin allow-modals" srcDoc={state.html} className="h-full w-full flex-1 border-0 bg-white" /> : <p className="m-6 flex flex-wrap items-center gap-3 text-sm text-red-900"><span>{s.pdfFailed}</span><button type="button" onClick={retry} className="rounded border border-venus-primary bg-venus-primary px-3 py-1 text-xs font-semibold text-white hover:bg-venus-primary-hover">{s.pdfRetry}</button></p>}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

const btn = "rounded px-1.5 py-0.5 text-[11px] font-semibold text-venus-primary underline-offset-2 hover:bg-venus-tint hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-venus-primary";

/** Copy and PDF under one finished answer. */
export function ExportBar({ m }: { m: ChatMessage }) {
  const { s } = useAssistant();
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const [pdf, setPdf] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answerMarkdown(m.text, m.citations ?? [], { sources: s.sources, noLink: s.noLink }));
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 1800);
  };
  return (
    <p className="mt-2 flex items-center gap-1 text-cement" data-assistant-export>
      <button type="button" className={btn} data-assistant-copy title={s.copyAnswer} onClick={() => void copy()}>{copied === "ok" ? s.copied : copied === "failed" ? s.copyFailed : s.copy}</button>
      <span aria-hidden>·</span>
      <button type="button" className={btn} data-assistant-pdf title={s.pdfAnswer} onClick={() => setPdf(true)}>{s.pdf}</button>
      {pdf && <PdfModal scope="answer" text={m.text} onClose={() => setPdf(false)} />}
    </p>
  );
}

/** The whole conversation as one PDF: the header button of the panel. */
export function ConversationPdfButton({ disabled }: { disabled: boolean }) {
  const { s } = useAssistant();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} disabled={disabled} title={s.pdfConversation} aria-label={s.pdfConversation} data-assistant-conversation-pdf
        className="rounded border border-venus-primary bg-white px-2.5 py-1 text-xs font-semibold text-venus-primary hover:bg-venus-tint disabled:opacity-40">{s.pdf}</button>
      {open && <PdfModal scope="conversation" onClose={() => setOpen(false)} />}
    </>
  );
}
