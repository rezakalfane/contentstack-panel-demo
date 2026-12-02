"use client";
import { useEffect, useRef, useState } from "react";

/** Modal with the generated Solution PDF (browser PDF viewer) and a download button. Falls back to the printable page when the server cannot render PDFs. */
export function PdfModal({ code, filename, reportHref, onClose }: { code: string; filename: string; reportHref: string; onClose: () => void }) {
  const [state, setState] = useState<{ url?: string; error?: string; detail?: string; ms?: number }>({});
  const closeRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const printUrl = `${reportHref}?i=${code}`;

  useEffect(() => {
    const ctrl = new AbortController();
    const t0 = performance.now();
    let objectUrl: string | undefined;
    fetch(`/api/solution-pdf?i=${code}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) {
          const j = (await r.json().catch(() => ({}))) as { error?: string; detail?: string };
          setState({ error: j.error ?? `HTTP ${r.status}`, detail: j.detail });
          return;
        }
        objectUrl = URL.createObjectURL(await r.blob());
        setState({ url: objectUrl, ms: Math.round(performance.now() - t0) });
      })
      .catch((e: Error) => { if (e.name !== "AbortError") setState({ error: e.message }); });
    return () => { ctrl.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [code]);

  // Fallback (hosted copies have no headless browser): show the printable document and print it through the browser.
  const prepareFrame = () => {
    const d = frameRef.current?.contentDocument;
    if (!d || d.getElementById("sb-embed-style")) return;
    const s = d.createElement("style");
    s.id = "sb-embed-style";
    s.textContent = "body *{visibility:hidden}.sb-print-root,.sb-print-root *{visibility:visible}.sb-print-root{position:absolute;left:0;top:0;width:100%;max-width:none;padding:24px 28px}.sb-noprint{display:none!important}body{background:#fff}";
    d.head.appendChild(s);
  };
  const printFrame = () => { const w = frameRef.current?.contentWindow; if (w) { w.focus(); w.print(); } };

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Solution PDF" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-venus-border bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-venus-border bg-white px-5 py-3">
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-venus-ink">Solution document</p>
            <p className="truncate text-xs text-venus-muted">{state.url ? `${filename} · generated in ${(state.ms! / 1000).toFixed(1)} s` : state.error ? "Preview of the document · save it with your browser" : "Generating the PDF…"}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {state.error && <button type="button" onClick={printFrame} className="rounded border border-venus-primary bg-venus-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-venus-primary-hover">Save as PDF</button>}
            {state.url && <a href={state.url} target="_blank" rel="noopener" className="rounded border border-venus-primary bg-white px-3 py-1.5 text-xs font-semibold text-venus-primary hover:bg-venus-tint">Open in new tab ↗</a>}
            {state.url && <a href={state.url} download={filename} className="rounded border border-venus-primary bg-venus-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-venus-primary-hover">⬇ Download PDF</a>}
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded border border-venus-border bg-white px-3 py-1.5 text-xs font-semibold text-venus-ink hover:bg-venus-subtle">✕ Close</button>
          </div>
        </div>
        <div className="relative flex-1 bg-[#EEF1F7]">
          {state.url && <iframe title="Solution PDF" src={`${state.url}#view=FitH&navpanes=0`} className="h-full w-full border-0" />}
          {!state.url && !state.error && (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-venus-muted">
              <div className="flex flex-col items-center gap-2.5 rounded-md border border-venus-border bg-white px-7 py-5 shadow-md">
                <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-venus-tint-border border-t-venus-primary" />
                <p className="text-sm font-semibold text-venus-ink">Rendering architecture, model tables and dry run…</p>
              </div>
            </div>
          )}
          {state.error && (
            <div className="flex h-full flex-col">
              <p className="border-b border-venus-border bg-[#fffaf0] px-4 py-2 text-xs text-venus-ink/85">
                {state.error.startsWith("No browser") ? state.error : "This copy cannot generate the PDF file itself. Press Save as PDF, then pick the PDF option in your browser's print dialog."} Tip: untick &ldquo;Headers and footers&rdquo; for a cleaner page.
                {state.detail && <span className="mt-1 block break-words font-mono text-[10px] text-venus-muted">Why: {state.detail}</span>}
              </p>
              <iframe ref={frameRef} onLoad={prepareFrame} title="Solution document" src={printUrl} className="h-full w-full flex-1 border-0 bg-white" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
