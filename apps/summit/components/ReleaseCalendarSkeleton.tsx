// Contentstack Venus-styled shimmer skeleton shown immediately while scheduled releases load.

const CSS = `
@keyframes cs-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
.cs-sk-root{display:flex;flex-direction:column;height:100vh;width:100%;background:#F7F9FC;color:#222222;font:400 13px/1.45 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;overflow:hidden}
.cs-sk-root *{box-sizing:border-box}
.cs-sk{background:linear-gradient(90deg,#EDF1F7 25%,#F7F9FC 50%,#EDF1F7 75%);background-size:200% 100%;animation:cs-shimmer 1.35s ease-in-out infinite;border-radius:4px}
.cs-sk-top{display:flex;align-items:center;gap:14px;height:56px;padding:0 20px;background:#FFFFFF;border-bottom:1px solid #DDE3EE;flex:none}
.cs-sk-h1{margin:0;font-size:17px;font-weight:700;color:#222222;letter-spacing:-.01em}
.cs-sk-crumb{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#647696;padding-left:10px;border-left:1px solid #DDE3EE}
.cs-sk-status{display:inline-flex;align-items:center;gap:7px;height:24px;padding:0 10px;border-radius:12px;background:#F5F3FF;border:1px solid #C7BFF7;color:#6C5CE7;font-size:11.5px;font-weight:600}
@keyframes cs-spin{to{transform:rotate(360deg)}}
.cs-sk-spinner{width:11px;height:11px;border-radius:50%;border:2px solid #D6CCFF;border-top-color:#6C5CE7;animation:cs-spin .75s linear infinite}
.cs-sk-tools{margin-left:auto;display:flex;align-items:center;gap:8px}
.cs-sk-subbar{display:flex;align-items:center;gap:8px;height:43px;padding:0 20px;background:#FFFFFF;border-bottom:1px solid #DDE3EE;flex:none}
.cs-sk-months{display:flex;height:30px;background:#F4F6FA;border-bottom:1px solid #DDE3EE;flex:none}
.cs-sk-month{display:flex;align-items:center;padding:0 12px;border-right:1px solid #DDE3EE}
.cs-sk-days{display:flex;flex:1;min-height:0;overflow:hidden}
.cs-sk-col{flex:none;display:flex;flex-direction:column;border-right:1px solid #EDF1F7;background:#FFFFFF}
.cs-sk-col[data-card="true"]{width:300px;background:#F7F9FC;border-right-color:#DDE3EE}
.cs-sk-col[data-card="false"]{width:54px}
.cs-sk-col[data-weekend="true"]{background:#F9FAFD}
.cs-sk-day-head{height:36px;padding:0 10px;border-bottom:1px solid #DDE3EE;display:flex;align-items:center;justify-content:space-between;background:#FFFFFF}
.cs-sk-body{padding:12px 10px;display:flex;flex-direction:column;gap:10px}
.cs-sk-card{border:1px solid #DDE3EE;border-left:3px solid #C7BFF7;border-radius:6px;background:#FFFFFF;padding:12px 14px;display:flex;flex-direction:column;gap:9px;box-shadow:0 1px 3px rgba(16,24,40,.05)}
.cs-sk-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.cs-sk-pills{display:flex;gap:6px;margin-top:2px}
`;

const COLS: Array<{ card: boolean; weekend?: boolean; hasThumb?: boolean }> = [
  { card: false },
  { card: false },
  { card: false, weekend: true },
  { card: false, weekend: true },
  { card: true, hasThumb: true },
  { card: false },
  { card: false },
  { card: true, hasThumb: true },
  { card: false },
  { card: false, weekend: true },
  { card: false, weekend: true },
  { card: false },
  { card: true, hasThumb: false },
  { card: false },
  { card: false },
  { card: false },
];

export function ReleaseCalendarSkeleton() {
  return (
    <div className="cs-sk-root" role="status" aria-live="polite" aria-label="Loading Release Calendar">
      <style>{CSS}</style>

      <header className="cs-sk-top">
        <h1 className="cs-sk-h1">Release Calendar</h1>
        <span className="cs-sk-crumb">
          <span>Launchpad EMEA · 3 stacks</span>
          <span>›</span>
          <span>main</span>
        </span>
        <span className="cs-sk-status">
          <span className="cs-sk-spinner" />
          <span>Loading cross-brand releases…</span>
        </span>
        <div className="cs-sk-tools">
          <div className="cs-sk" style={{ width: 102, height: 32 }} />
          <div className="cs-sk" style={{ width: 96, height: 32 }} />
          <div className="cs-sk" style={{ width: 82, height: 32 }} />
        </div>
      </header>

      <div className="cs-sk-subbar">
        <div className="cs-sk" style={{ width: 58, height: 14 }} />
        <div className="cs-sk" style={{ width: 68, height: 26 }} />
        <div className="cs-sk" style={{ width: 168, height: 26 }} />
        <div className="cs-sk" style={{ width: 156, height: 26 }} />
        <div className="cs-sk" style={{ width: 142, height: 26 }} />
        <div className="cs-sk" style={{ width: 160, height: 26 }} />
      </div>

      <div className="cs-sk-months">
        <div className="cs-sk-month" style={{ width: 216 }}>
          <div className="cs-sk" style={{ width: 104, height: 12 }} />
        </div>
        <div className="cs-sk-month" style={{ width: 980 }}>
          <div className="cs-sk" style={{ width: 112, height: 12 }} />
        </div>
        <div className="cs-sk-month" style={{ width: 420 }}>
          <div className="cs-sk" style={{ width: 98, height: 12 }} />
        </div>
      </div>

      <div className="cs-sk-days">
        {COLS.map((c, idx) => (
          <div
            key={idx}
            className="cs-sk-col"
            data-card={c.card ? "true" : "false"}
            data-weekend={c.weekend ? "true" : "false"}
          >
            <div className="cs-sk-day-head">
              <div className="cs-sk" style={{ width: 18, height: 14 }} />
              <div className="cs-sk" style={{ width: 22, height: 11 }} />
            </div>
            {c.card && (
              <div className="cs-sk-body">
                <div className="cs-sk-card">
                  {c.hasThumb && <div className="cs-sk" style={{ width: "100%", height: 96 }} />}
                  <div className="cs-sk-row">
                    <div className="cs-sk" style={{ width: 128, height: 20, borderRadius: 12 }} />
                    <div className="cs-sk" style={{ width: 46, height: 13 }} />
                  </div>
                  <div className="cs-sk" style={{ width: "74%", height: 17 }} />
                  <div className="cs-sk" style={{ width: "96%", height: 12 }} />
                  <div className="cs-sk" style={{ width: "80%", height: 12 }} />
                  <div className="cs-sk-pills">
                    <div className="cs-sk" style={{ width: 54, height: 20 }} />
                    <div className="cs-sk" style={{ width: 64, height: 20 }} />
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
