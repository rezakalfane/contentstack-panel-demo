"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  requestUrl: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
};

const CSS = `
@keyframes cs-pdfm-spin{to{transform:rotate(360deg)}}
.cs-pdfm-back{
  position:fixed;inset:0;z-index:2147483030;
  background:rgba(15,23,42,.58);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);
  display:grid;place-items:center;padding:18px;
  font:400 13px/1.45 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
}
.cs-pdfm-back *{box-sizing:border-box}
.cs-pdfm-box{
  width:min(1080px,95vw);height:min(90vh,920px);
  background:#FFFFFF;border:1px solid #DDE3EE;border-radius:8px;
  box-shadow:0 24px 64px rgba(15,23,42,.34);
  display:flex;flex-direction:column;overflow:hidden;
}
.cs-pdfm-head{
  display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  padding:12px 18px;background:#FFFFFF;border-bottom:1px solid #DDE3EE;flex:none;
}
.cs-pdfm-titles{min-width:0;display:flex;flex-direction:column;gap:2px}
.cs-pdfm-h{margin:0;font-size:15px;font-weight:700;color:#222222;letter-spacing:-.01em}
.cs-pdfm-sub{margin:0;font-size:12px;color:#647696;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cs-pdfm-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cs-pdfm-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  height:32px;padding:0 12px;border-radius:4px;
  border:1px solid #DDE3EE;background:#FFFFFF;color:#222222;
  font:600 12.5px "Inter",system-ui,sans-serif;cursor:pointer;text-decoration:none;white-space:nowrap;
  transition:background .12s,border-color .12s,color .12s;
}
.cs-pdfm-btn:hover{background:#F4F6FA;border-color:#C5CFE0}
.cs-pdfm-btn-sec{border-color:#6C5CE7;color:#6C5CE7;background:#FFFFFF}
.cs-pdfm-btn-sec:hover{background:#F5F3FF;border-color:#5A4AD1;color:#5A4AD1}
.cs-pdfm-btn-pri{border-color:#6C5CE7;background:#6C5CE7;color:#FFFFFF}
.cs-pdfm-btn-pri:hover{background:#5A4AD1;border-color:#5A4AD1}
.cs-pdfm-body{flex:1;min-height:0;position:relative;background:#EEF1F7;display:flex;flex-direction:column}
.cs-pdfm-iframe{width:100%;height:100%;border:0;display:block;background:#525659}
.cs-pdfm-center{
  flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:32px;text-align:center;
}
.cs-pdfm-card{
  max-width:460px;padding:22px 26px;border-radius:6px;background:#FFFFFF;border:1px solid #DDE3EE;
  box-shadow:0 8px 28px rgba(16,24,40,.08);display:flex;flex-direction:column;align-items:center;gap:10px;
}
.cs-pdfm-spin{
  width:28px;height:28px;border-radius:50%;
  border:3px solid #E5E0FF;border-top-color:#6C5CE7;
  animation:cs-pdfm-spin .75s linear infinite;
}
.cs-pdfm-err-detail{
  margin:4px 0 0;padding:8px 10px;border-radius:4px;background:#FEF2F2;border:1px solid #FECACA;
  color:#991B1B;font:500 11.5px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-word;max-width:100%;
}
`;

export function SignOffPdfModal({ requestUrl, title, subtitle, onClose }: Props) {
  const [state, setState] = useState<{
    url?: string;
    previewHtml?: string;
    filename?: string;
    ms?: number;
    error?: string;
    detail?: string;
  }>({});
  const [attempt, setAttempt] = useState(0);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const t0 = performance.now();
    let objectUrl: string | undefined;
    setState({});

    // Chrome blocks embedded `blob:` PDF plugins inside cross-origin HTTPS iframes (e.g. Contentstack Full Page App).
    // When embedded, fetch the bundle (real PDF bytes + exact A4 sheet preview HTML) so preview never gets blocked while Download/Open use the real PDF.
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const targetUrl = inIframe
      ? `${requestUrl}${requestUrl.includes("?") ? "&" : "?"}format=bundle`
      : requestUrl;

    fetch(targetUrl, { cache: "no-store", signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
          setState({ error: body.error ?? `HTTP ${res.status}`, detail: body.detail });
          return;
        }
        if (inIframe) {
          const bundle = (await res.json()) as { filename: string; html: string; pdfBase64: string };
          const bin = atob(bundle.pdfBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: "application/pdf" });
          objectUrl = URL.createObjectURL(blob);
          setState({
            url: objectUrl,
            previewHtml: bundle.html,
            filename: bundle.filename || "campaign-signoff-pack.pdf",
            ms: Math.round(performance.now() - t0),
          });
          return;
        }

        const cd = res.headers.get("content-disposition") || "";
        const m = cd.match(/filename="([^"]+)"/);
        const filename = m?.[1] || "campaign-signoff-pack.pdf";
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        setState({
          url: objectUrl,
          filename,
          ms: Math.round(performance.now() - t0),
        });
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") {
          setState({ error: "Could not generate Campaign Sign-Off Pack PDF.", detail: err.message });
        }
      });

    return () => {
      ctrl.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [requestUrl, attempt]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const statusLine = state.url
    ? `${state.filename} · generated in ${((state.ms ?? 0) / 1000).toFixed(1)} s`
    : state.error
      ? "Generation failed"
      : subtitle || "Capturing Desktop & Mobile storefronts, field diffs & release manifest…";

  return (
    <div
      className="cs-pdfm-back"
      role="dialog"
      aria-modal="true"
      aria-label={`Campaign Sign-Off Pack: ${title}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <style>{CSS}</style>
      <div className="cs-pdfm-box">
        <header className="cs-pdfm-head">
          <div className="cs-pdfm-titles">
            <h2 className="cs-pdfm-h">Campaign Sign-Off Pack · {title}</h2>
            <p className="cs-pdfm-sub">{statusLine}</p>
          </div>
          <div className="cs-pdfm-actions">
            {state.url && (
              <>
                <a
                  href={state.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cs-pdfm-btn cs-pdfm-btn-sec"
                >
                  Open in new tab ↗
                </a>
                <a
                  href={state.url}
                  download={state.filename ?? "campaign-signoff-pack.pdf"}
                  className="cs-pdfm-btn cs-pdfm-btn-pri"
                >
                  ⬇ Download PDF
                </a>
              </>
            )}
            <button ref={closeRef} type="button" className="cs-pdfm-btn" onClick={onClose}>
              ✕ Close
            </button>
          </div>
        </header>

        <div className="cs-pdfm-body">
          {state.previewHtml ? (
            <iframe
              title={`Campaign Sign-Off Pack — ${title}`}
              srcDoc={state.previewHtml}
              className="cs-pdfm-iframe"
            />
          ) : (
            state.url && (
              <iframe
                title={`Campaign Sign-Off Pack — ${title}`}
                src={`${state.url}#view=FitH&navpanes=0`}
                className="cs-pdfm-iframe"
              />
            )
          )}

          {!state.url && !state.error && (
            <div className="cs-pdfm-center">
              <div className="cs-pdfm-card">
                <span className="cs-pdfm-spin" />
                <strong style={{ fontSize: 14, color: "#222222" }}>Generating Campaign Sign-Off Pack…</strong>
                <span style={{ fontSize: 12.5, color: "#647696" }}>
                  Rendering live Desktop (1280×800) &amp; Mobile (390×780) Before/After screenshots, content field diffs, and pinned release versions.
                </span>
              </div>
            </div>
          )}

          {state.error && (
            <div className="cs-pdfm-center">
              <div className="cs-pdfm-card">
                <strong style={{ fontSize: 14, color: "#C81E1E" }}>{state.error}</strong>
                {state.detail && <div className="cs-pdfm-err-detail">{state.detail}</div>}
                <button
                  type="button"
                  className="cs-pdfm-btn cs-pdfm-btn-pri"
                  style={{ marginTop: 6 }}
                  onClick={() => setAttempt((a) => a + 1)}
                >
                  ↻ Retry
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
