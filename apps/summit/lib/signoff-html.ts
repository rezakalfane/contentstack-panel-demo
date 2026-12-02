// Pure Contentstack Venus HTML template for the 1-Click Campaign Sign-Off Pack PDF.
// Zero network dependencies inside the print HTML: all screenshots are embedded as data URLs.
import type {
  BrandMeta,
  FieldChange,
  GroupedReleaseEntry,
  ReleaseReadinessAudit,
  TimelineRelease,
} from "./timeline-types";

export type SignOffPackModel = {
  brand: BrandMeta;
  locale: string;
  environment: string;
  generatedAtIso: string;
  title: string;
  subtitle: string;
  beforeLabel: string;
  afterLabel: string;
  beforeAudienceLabel: string;
  afterAudienceLabel: string;
  release?: TimelineRelease;
  audit?: ReleaseReadinessAudit;
  changes: FieldChange[];
  entries: GroupedReleaseEntry[];
  desktopBeforeDataUrl: string;
  desktopAfterDataUrl: string;
  mobileBeforeDataUrl: string;
  mobileAfterDataUrl: string;
};

function esc(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return c;
    }
  });
}

function fmtDateUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(d) + " UTC"
  );
}

export function buildSignOffPackHtml(model: SignOffPackModel): string {
  const {
    brand,
    locale,
    environment,
    generatedAtIso,
    title,
    subtitle,
    beforeLabel,
    afterLabel,
    beforeAudienceLabel,
    afterAudienceLabel,
    release,
    audit,
    changes,
    entries,
    desktopBeforeDataUrl,
    desktopAfterDataUrl,
    mobileBeforeDataUrl,
    mobileAfterDataUrl,
  } = model;

  const hasAudienceDiff = beforeAudienceLabel !== afterAudienceLabel;
  const totalLocaleVersions = entries.reduce((sum, e) => sum + e.locales.length, 0);
  const assets = release?.assets ?? [];

  const auditRowsHtml =
    audit && audit.findings.length > 0
      ? audit.findings
          .map(
            (f) => `
            <tr>
              <td><span class="tag ${f.severity === "fail" ? "tag-removed" : "tag-warn"}">${f.severity === "fail" ? "Blocker" : "Warning"}</span></td>
              <td class="td-muted" style="text-transform:uppercase;font-size:8px;font-weight:700">${esc(f.category)}</td>
              <td class="td-strong">${esc(f.title)}</td>
              <td>${esc(f.detail)}</td>
            </tr>`,
          )
          .join("")
      : `<tr><td colspan="4" class="td-empty" style="color:#0D7A4D;font-style:normal;font-weight:600">✓ All deterministic release guardrails passed (workflow stage, brand voice, media completeness &amp; conflict checks).</td></tr>`;

  const auditSummaryLabel = !audit
    ? "Visual Compare"
    : audit.status === "blocked"
      ? `⛔ ${audit.blockers} blocker${audit.blockers === 1 ? "" : "s"}${audit.warnings ? ` · ${audit.warnings} warn` : ""}`
      : audit.status === "warnings"
        ? `⚠ ${audit.warnings} warning${audit.warnings === 1 ? "" : "s"}`
        : "✓ Ready for publish";

  const diffRowsHtml =
    changes.length > 0
      ? changes
          .map(
            (c) => `
            <tr>
              <td><span class="tag tag-${esc(c.kind)}">${esc(c.area)}</span></td>
              <td class="td-strong">${esc(c.label)}</td>
              <td class="td-before">${c.before ? esc(c.before) : "—"}</td>
              <td class="td-after">${c.after ? esc(c.after) : "—"}</td>
            </tr>`,
          )
          .join("")
      : `<tr><td colspan="4" class="td-empty">${
          hasAudienceDiff
            ? `Audience personalization comparison: <strong>${esc(beforeAudienceLabel)}</strong> → <strong>${esc(afterAudienceLabel)}</strong> via Contentstack Personalize Edge.`
            : "No text-level field deltas detected in this locale; visual layout comparison captured above."
        }</td></tr>`;

  const entryRowsHtml =
    entries.length > 0
      ? entries
          .map(
            (ent) => `
            <tr>
              <td class="td-strong">${esc(ent.title)}</td>
              <td class="td-muted">${esc(ent.contentType)}</td>
              <td>${ent.locales
                .map((l) => `<span class="loc-pill">${esc(l.locale.slice(0, 2).toUpperCase())} v${l.version}</span>`)
                .join(" ")}</td>
              <td><span class="action-pill">${esc(ent.action)}</span></td>
            </tr>`,
          )
          .join("")
      : `<tr><td colspan="4" class="td-empty">Live storefront comparison (no scheduled release selected).</td></tr>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(title)} — Campaign Sign-Off Pack</title>
<style>
  @page { size: A4; margin: 14mm 12mm 15mm 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font: 400 10.5px/1.45 "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #222222;
    background: #FFFFFF;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* Cover / Executive Banner */
  .banner {
    border: 1px solid #DDE3EE;
    border-left: 4px solid ${esc(brand.accent)};
    border-radius: 6px;
    background: linear-gradient(180deg, #FFFFFF 0%, #F7F9FC 100%);
    padding: 14px 16px;
    margin-bottom: 12px;
  }
  .banner-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .brand-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 9.5px;
    font-weight: 800;
    letter-spacing: .06em;
    text-transform: uppercase;
    padding: 2px 8px;
    border-radius: 4px;
    background: #FFFFFF;
    border: 1px solid #DDE3EE;
    color: #222222;
  }
  .brand-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: ${esc(brand.accent)};
    display: inline-block;
  }
  .meta-right {
    font-size: 9.5px;
    color: #647696;
  }
  h1 {
    margin: 0 0 3px;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: -.015em;
    color: #151B3E;
  }
  .subtitle {
    margin: 0;
    font-size: 10.5px;
    color: #647696;
  }

  /* KPI Strip */
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 14px;
  }
  .kpi {
    border: 1px solid #DDE3EE;
    border-radius: 6px;
    background: #F7F9FC;
    padding: 8px 10px;
  }
  .kpi-label {
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: .06em;
    text-transform: uppercase;
    color: #647696;
    margin-bottom: 3px;
  }
  .kpi-val {
    font-size: 11px;
    font-weight: 700;
    color: #222222;
  }
  .kpi-sub {
    font-size: 9px;
    color: #647696;
    margin-top: 2px;
  }

  /* Section Headings */
  .sec-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: .06em;
    text-transform: uppercase;
    color: #647696;
    border-bottom: 1px solid #DDE3EE;
    padding-bottom: 4px;
    margin: 0 0 9px;
  }
  .sec-title strong { color: #222222; }

  /* Visual Frames */
  .shots-desktop {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 12px;
  }
  .shots-mobile {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    margin-bottom: 14px;
  }
  .frame {
    border: 1px solid #DDE3EE;
    border-radius: 6px;
    overflow: hidden;
    background: #FFFFFF;
    break-inside: avoid;
  }
  .frame-after {
    border-color: #C7BFF7;
  }
  .frame-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 5px 9px;
    background: #F4F6FA;
    border-bottom: 1px solid #DDE3EE;
    font-size: 9.5px;
    font-weight: 700;
    color: #222222;
  }
  .frame-after .frame-head {
    background: #F5F3FF;
    border-bottom-color: #C7BFF7;
    color: #6C5CE7;
  }
  .frame-aud {
    font-size: 8.5px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 4px;
    background: #FFFFFF;
    border: 1px solid #DDE3EE;
    color: #647696;
  }
  .frame-after .frame-aud {
    border-color: #C7BFF7;
    color: #6C5CE7;
  }
  .frame-img-desktop {
    display: block;
    width: 100%;
    height: auto;
  }
  .mobile-center {
    display: flex;
    justify-content: center;
    background: #F7F9FC;
    padding: 8px;
  }
  .frame-img-mobile {
    display: block;
    width: 162px;
    height: auto;
    border-radius: 6px;
    border: 1px solid #DDE3EE;
    box-shadow: 0 2px 8px rgba(16, 24, 40, 0.08);
  }

  /* Tables */
  .page-break { page-break-before: always; break-before: page; }
  @media screen {
    body {
      background: #525659;
      padding: 20px 16px 32px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 18px;
    }
    .sheet {
      width: min(794px, 100%);
      background: #FFFFFF;
      padding: 28px 30px;
      border-radius: 3px;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
    }
    .page-break { display: none; }
  }
  @media print {
    .sheet { width: auto; padding: 0; background: transparent; box-shadow: none; }
  }
  .block { margin-bottom: 14px; break-inside: avoid; }
  table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #DDE3EE;
    border-radius: 6px;
    overflow: hidden;
    font-size: 9.5px;
  }
  th {
    text-align: left;
    padding: 6px 8px;
    background: #F4F6FA;
    color: #647696;
    font-size: 8.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: .04em;
    border-bottom: 1px solid #DDE3EE;
  }
  td {
    padding: 6px 8px;
    border-bottom: 1px solid #EDF1F7;
    vertical-align: top;
  }
  tr:last-child td { border-bottom: 0; }
  .td-strong { font-weight: 600; color: #222222; }
  .td-muted { color: #647696; }
  .td-before { color: #C81E1E; text-decoration: line-through; }
  .td-after { color: #0D7A4D; font-weight: 600; }
  .td-empty { color: #647696; font-style: italic; padding: 10px 8px; }

  .tag {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 8.5px;
    font-weight: 700;
    border: 1px solid #DDE3EE;
    background: #F4F6FA;
    color: #647696;
  }
  .tag-updated { background: #F5F3FF; color: #6C5CE7; border-color: #C7BFF7; }
  .tag-added { background: #EBF9F2; color: #0D7A4D; border-color: #BFEAD6; }
  .tag-removed { background: #FEF2F2; color: #C81E1E; border-color: #FECACA; }
  .tag-warn { background: #FFFBEB; color: #B45309; border-color: #FDE68A; }

  .loc-pill {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 3px;
    font-size: 8.5px;
    font-weight: 600;
    background: #F4F6FA;
    border: 1px solid #DDE3EE;
    color: #222222;
    margin-right: 3px;
  }
  .action-pill {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 10px;
    font-size: 8.5px;
    font-weight: 700;
    text-transform: uppercase;
    background: #EBF9F2;
    color: #0D7A4D;
    border: 1px solid #BFEAD6;
  }

  .assets-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 6px;
  }
  .asset-chip {
    font-size: 8.5px;
    padding: 2px 7px;
    border-radius: 4px;
    background: #F4F6FA;
    border: 1px solid #DDE3EE;
    color: #222222;
  }

  /* Executive Sign-Off Box */
  .signoff {
    border: 1px solid #DDE3EE;
    border-radius: 6px;
    background: #F7F9FC;
    padding: 10px 12px;
    break-inside: avoid;
  }
  .signoff-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-top: 8px;
  }
  .sig-box {
    background: #FFFFFF;
    border: 1px solid #DDE3EE;
    border-radius: 4px;
    padding: 8px 10px;
  }
  .sig-role {
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: .05em;
    text-transform: uppercase;
    color: #647696;
  }
  .sig-line {
    border-bottom: 1px dashed #CBD5E1;
    height: 24px;
    margin: 4px 0;
  }
  .sig-foot {
    font-size: 8px;
    color: #647696;
    display: flex;
    justify-content: space-between;
  }
</style>
</head>
<body>
  <!-- PAGE 1: Executive Header + KPIs + Desktop & Mobile Visual Proof -->
  <div class="sheet">
  <section class="banner">
    <div class="banner-top">
      <span class="brand-chip">
        <span class="brand-dot"></span>
        <span>${esc(brand.label)} · ${esc(brand.stackName)}</span>
      </span>
      <span class="meta-right">Generated ${esc(fmtDateUtc(generatedAtIso))}</span>
    </div>
    <h1>Campaign Sign-Off Pack · ${esc(title)}</h1>
    <p class="subtitle">${esc(subtitle)}</p>
  </section>

  <section class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Scheduled Go-Live</div>
      <div class="kpi-val">${release ? esc(fmtDateUtc(release.scheduledAt)) : "Live Comparison"}</div>
      <div class="kpi-sub">${release ? `Release UID: ${esc(release.uid)}` : "Real-time storefront snapshot"}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Stack &amp; Locale</div>
      <div class="kpi-val">${esc(brand.stackName)} · ${esc(locale.toUpperCase())}</div>
      <div class="kpi-sub">Branch: main · Env: ${esc(environment)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Release Scope</div>
      <div class="kpi-val">${release ? `${release.itemCount} ${release.itemCount === 1 ? "item" : "items"} (${entries.length} ${entries.length === 1 ? "entry" : "entries"})` : "Visual Compare"}</div>
      <div class="kpi-sub">${
        totalLocaleVersions > 0
          ? `${totalLocaleVersions} localized ${totalLocaleVersions === 1 ? "version" : "versions"}${assets.length ? ` · ${assets.length} DAM ${assets.length === 1 ? "asset" : "assets"}` : ""}`
          : "Before vs After capture"
      }</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Readiness &amp; Personalize</div>
      <div class="kpi-val">${esc(auditSummaryLabel)}</div>
      <div class="kpi-sub">${
        hasAudienceDiff
          ? `Personalize: ${esc(beforeAudienceLabel)} → ${esc(afterAudienceLabel)}`
          : `Audience: ${esc(afterAudienceLabel)} · ${changes.length} diff${changes.length === 1 ? "" : "s"}`
      }</div>
    </div>
  </section>

  <div class="sec-title">
    <span><strong>Desktop Visual Proof</strong> (1280 × 800)</span>
    <span>Before vs After · Live Rendered Storefront</span>
  </div>
  <section class="shots-desktop">
    <div class="frame">
      <div class="frame-head">
        <span>BEFORE · ${esc(beforeLabel)}</span>
        <span class="frame-aud">${esc(beforeAudienceLabel)}</span>
      </div>
      <img class="frame-img-desktop" src="${desktopBeforeDataUrl}" alt="Desktop Before" />
    </div>
    <div class="frame frame-after">
      <div class="frame-head">
        <span>AFTER · ${esc(afterLabel)}</span>
        <span class="frame-aud">${esc(afterAudienceLabel)}</span>
      </div>
      <img class="frame-img-desktop" src="${desktopAfterDataUrl}" alt="Desktop After" />
    </div>
  </section>

  <div class="sec-title">
    <span><strong>Mobile Visual Proof</strong> (390 × 780)</span>
    <span>Responsive Verification</span>
  </div>
  <section class="shots-mobile">
    <div class="frame">
      <div class="frame-head">
        <span>BEFORE · ${esc(beforeLabel)}</span>
        <span class="frame-aud">${esc(beforeAudienceLabel)}</span>
      </div>
      <div class="mobile-center">
        <img class="frame-img-mobile" src="${mobileBeforeDataUrl}" alt="Mobile Before" />
      </div>
    </div>
    <div class="frame frame-after">
      <div class="frame-head">
        <span>AFTER · ${esc(afterLabel)}</span>
        <span class="frame-aud">${esc(afterAudienceLabel)}</span>
      </div>
      <div class="mobile-center">
        <img class="frame-img-mobile" src="${mobileAfterDataUrl}" alt="Mobile After" />
      </div>
    </div>
  </section>
  </div>

  <!-- PAGE 2: Structured Field Diffs + Bundled Manifest + Stakeholder Sign-Off -->
  <div class="page-break"></div>

  <div class="sheet">
  <section class="block">
    <div class="sec-title">
      <span><strong>Content Field Diff</strong> (${esc(locale.toUpperCase())})</span>
      <span>${changes.length} detected change${changes.length === 1 ? "" : "s"}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:14%">Area</th>
          <th style="width:22%">Section / Entry</th>
          <th style="width:32%">Before</th>
          <th style="width:32%">After</th>
        </tr>
      </thead>
      <tbody>${diffRowsHtml}</tbody>
    </table>
  </section>

  <section class="block">
    <div class="sec-title">
      <span><strong>Release Manifest &amp; Pinned Versions</strong></span>
      <span>${entries.length} ${entries.length === 1 ? "entry" : "entries"} · ${assets.length} DAM ${assets.length === 1 ? "asset" : "assets"}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:34%">Entry Title</th>
          <th style="width:16%">Content Type</th>
          <th style="width:36%">Pinned Locale Versions</th>
          <th style="width:14%">Action</th>
        </tr>
      </thead>
      <tbody>${entryRowsHtml}</tbody>
    </table>
    ${
      assets.length > 0
        ? `<div class="assets-row">${assets
            .map((a) => `<span class="asset-chip">DAM · ${esc(a.filename)} (v${a.version})</span>`)
            .join("")}</div>`
        : ""
    }
  </section>

  ${
    audit
      ? `<section class="block">
    <div class="sec-title">
      <span><strong>Release Readiness &amp; Conflict Guardrails</strong></span>
      <span>${esc(auditSummaryLabel)}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:12%">Severity</th>
          <th style="width:14%">Check</th>
          <th style="width:24%">Finding</th>
          <th style="width:50%">Detail &amp; Action</th>
        </tr>
      </thead>
      <tbody>${auditRowsHtml}</tbody>
    </table>
  </section>`
      : ""
  }

  <section class="signoff">
    <div class="sec-title" style="margin-bottom:4px">
      <span><strong>Campaign Approval &amp; Sign-Off</strong></span>
      <span>Immutable Contentstack Release Deployment</span>
    </div>
    <p style="margin:0;font-size:9.5px;color:#647696">
      By approving below, stakeholders confirm visual layout (Desktop &amp; Mobile), localized copy (${esc(locale.toUpperCase())}), and pinned entry versions for <strong>${esc(brand.label)}</strong> on <strong>${esc(environment)}</strong>.
    </p>
    <div class="signoff-grid">
      <div class="sig-box">
        <div class="sig-role">Brand / Campaign Owner</div>
        <div class="sig-line"></div>
        <div class="sig-foot"><span>Name &amp; Signature</span><span>Date</span></div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Legal &amp; Brand Compliance</div>
        <div class="sig-line"></div>
        <div class="sig-foot"><span>Name &amp; Signature</span><span>Date</span></div>
      </div>
      <div class="sig-box">
        <div class="sig-role">Digital Operations / Release Mgr</div>
        <div class="sig-line"></div>
        <div class="sig-foot"><span>Name &amp; Signature</span><span>Date</span></div>
      </div>
    </div>
  </section>
  </div>
</body>
</html>`;
}
