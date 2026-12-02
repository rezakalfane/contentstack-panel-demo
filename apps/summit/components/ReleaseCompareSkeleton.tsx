// Contentstack Venus-styled shimmer skeleton tailored specifically for Compare Website (/compare).

const CSS = `
@keyframes cs-cmp-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
@keyframes cs-cmp-sk-spin{to{transform:rotate(360deg)}}
.cs-csk-root{
  display:flex;flex-direction:column;height:100vh;width:100%;overflow:hidden;
  background:#EEF1F7;color:#222222;
  font:400 13px/1.45 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
}
.cs-csk-root *{box-sizing:border-box}
.cs-csk{
  background:linear-gradient(90deg,#EDF1F7 25%,#F7F9FC 50%,#EDF1F7 75%);
  background-size:200% 100%;animation:cs-cmp-shimmer 1.35s ease-in-out infinite;border-radius:4px;
}

/* Top Compare header bar */
.cs-csk-bar{
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  height:48px;padding:0 20px;background:#FFFFFF;border-bottom:1px solid #DDE3EE;flex:none;
}
.cs-csk-left{display:flex;align-items:center;gap:12px}
.cs-csk-title{font-size:14px;font-weight:700;color:#222222}
.cs-csk-status{
  display:inline-flex;align-items:center;gap:7px;height:24px;padding:0 10px;border-radius:12px;
  background:#F5F3FF;border:1px solid #C7BFF7;color:#6C5CE7;font-size:11.5px;font-weight:600;
}
.cs-csk-spin{width:11px;height:11px;border-radius:50%;border:2px solid #D6CCFF;border-top-color:#6C5CE7;animation:cs-cmp-sk-spin .75s linear infinite}
.cs-csk-right{display:flex;align-items:center;gap:8px}

/* Centered floating Venus Compare control card */
.cs-csk-ctrl-zone{display:flex;flex-direction:column;align-items:center;padding:12px 16px 14px;flex:none;background:#EEF1F7}
.cs-csk-eye{width:34px;height:28px;border-radius:4px 4px 0 0;border:1px solid #DDE3EE;border-bottom:0;background:#FFFFFF;display:grid;place-items:center}
.cs-csk-card{
  width:min(820px,100%);background:#FFFFFF;border:1px solid #DDE3EE;border-radius:6px;
  box-shadow:0 4px 18px rgba(16,24,40,.08);padding:12px 16px;display:flex;flex-direction:column;gap:10px;
}
.cs-csk-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.cs-csk-side{display:flex;flex-direction:column;gap:6px;flex:1;min-width:205px;max-width:270px}
.cs-csk-center{display:flex;flex-direction:column;align-items:center;gap:6px}

/* Curtain split stage skeleton */
.cs-csk-stage{
  flex:1;min-height:0;position:relative;display:grid;grid-template-columns:1fr 1fr;
  border-top:1px solid #DDE3EE;background:#FFFFFF;overflow:hidden;
}
.cs-csk-pane{padding:24px 36px;display:flex;flex-direction:column;gap:20px;overflow:hidden}
.cs-csk-pane[data-side="after"]{background:#FAF9FF}
.cs-csk-nav{display:flex;align-items:center;justify-content:space-between;padding-bottom:14px;border-bottom:1px solid #EDF1F7}
.cs-csk-hero{border-radius:8px;padding:36px 28px;background:#F4F6FA;border:1px solid #EDF1F7;display:flex;flex-direction:column;gap:14px;min-height:260px;justify-content:flex-end}
.cs-csk-pane[data-side="after"] .cs-csk-hero{background:#F1EEFF;border-color:#E2DCFC}
.cs-csk-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.cs-csk-tile{height:150px;border-radius:6px}

/* Center curtain divider + circular handle */
.cs-csk-div{
  position:absolute;top:0;bottom:0;left:50%;width:2px;background:#6C5CE7;transform:translateX(-1px);
  box-shadow:0 0 0 1px rgba(255,255,255,.8),0 0 14px rgba(108,92,231,.35);pointer-events:none;
}
.cs-csk-handle{
  position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
  width:42px;height:42px;border-radius:50%;background:#6C5CE7;color:#FFFFFF;
  border:3px solid #FFFFFF;box-shadow:0 6px 20px rgba(20,24,60,.28);
  display:flex;align-items:center;justify-content:center;gap:4px;font:800 13px system-ui,sans-serif;
}
`;

export function ReleaseCompareSkeleton() {
  return (
    <div className="cs-csk-root" role="status" aria-live="polite" aria-label="Loading Compare Website">
      <style>{CSS}</style>

      <header className="cs-csk-bar">
        <div className="cs-csk-left">
          <span className="cs-csk-title">Compare Website</span>
          <span className="cs-csk-status">
            <span className="cs-csk-spin" />
            <span>Loading releases &amp; storefronts…</span>
          </span>
        </div>
        <div className="cs-csk-right">
          <div className="cs-csk" style={{ width: 210, height: 28 }} />
          <div className="cs-csk" style={{ width: 96, height: 28 }} />
        </div>
      </header>

      <div className="cs-csk-ctrl-zone">
        <div className="cs-csk-eye">
          <div className="cs-csk" style={{ width: 12, height: 12, borderRadius: "50%" }} />
        </div>
        <div className="cs-csk-card">
          <div className="cs-csk-row">
            <div className="cs-csk-side">
              <div className="cs-csk" style={{ width: "100%", height: 34 }} />
              <div className="cs-csk" style={{ width: "100%", height: 30 }} />
            </div>
            <div className="cs-csk-center">
              <div className="cs-csk" style={{ width: 148, height: 34 }} />
              <div className="cs-csk" style={{ width: 96, height: 28 }} />
            </div>
            <div className="cs-csk-side">
              <div className="cs-csk" style={{ width: "100%", height: 34 }} />
              <div className="cs-csk" style={{ width: "100%", height: 30 }} />
            </div>
          </div>
          <div className="cs-csk-row">
            <div style={{ display: "flex", gap: 10 }}>
              <div className="cs-csk" style={{ width: 96, height: 32 }} />
              <div className="cs-csk" style={{ width: 144, height: 32 }} />
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <div className="cs-csk" style={{ width: 148, height: 28 }} />
              <div className="cs-csk" style={{ width: 52, height: 28 }} />
            </div>
          </div>
        </div>
      </div>

      <div className="cs-csk-stage">
        <div className="cs-csk-pane" data-side="before">
          <div className="cs-csk-nav">
            <div className="cs-csk" style={{ width: 104, height: 20 }} />
            <div style={{ display: "flex", gap: 14 }}>
              <div className="cs-csk" style={{ width: 54, height: 14 }} />
              <div className="cs-csk" style={{ width: 64, height: 14 }} />
              <div className="cs-csk" style={{ width: 58, height: 14 }} />
            </div>
          </div>
          <div className="cs-csk-hero">
            <div className="cs-csk" style={{ width: 140, height: 12 }} />
            <div className="cs-csk" style={{ width: "78%", height: 40 }} />
            <div className="cs-csk" style={{ width: "56%", height: 16 }} />
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <div className="cs-csk" style={{ width: 138, height: 38, borderRadius: 999 }} />
              <div className="cs-csk" style={{ width: 120, height: 38, borderRadius: 999 }} />
            </div>
          </div>
          <div className="cs-csk-grid">
            <div className="cs-csk cs-csk-tile" />
            <div className="cs-csk cs-csk-tile" />
            <div className="cs-csk cs-csk-tile" />
          </div>
        </div>

        <div className="cs-csk-pane" data-side="after">
          <div className="cs-csk-nav">
            <div className="cs-csk" style={{ width: 104, height: 20 }} />
            <div style={{ display: "flex", gap: 14 }}>
              <div className="cs-csk" style={{ width: 54, height: 14 }} />
              <div className="cs-csk" style={{ width: 64, height: 14 }} />
              <div className="cs-csk" style={{ width: 58, height: 14 }} />
            </div>
          </div>
          <div className="cs-csk-hero">
            <div className="cs-csk" style={{ width: 168, height: 12 }} />
            <div className="cs-csk" style={{ width: "72%", height: 40 }} />
            <div className="cs-csk" style={{ width: "62%", height: 16 }} />
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <div className="cs-csk" style={{ width: 148, height: 38, borderRadius: 999 }} />
              <div className="cs-csk" style={{ width: 116, height: 38, borderRadius: 999 }} />
            </div>
          </div>
          <div className="cs-csk-grid">
            <div className="cs-csk cs-csk-tile" />
            <div className="cs-csk cs-csk-tile" />
            <div className="cs-csk cs-csk-tile" />
          </div>
        </div>

        <div className="cs-csk-div">
          <div className="cs-csk-handle">
            <span>‹</span>
            <span>›</span>
          </div>
        </div>
      </div>
    </div>
  );
}
