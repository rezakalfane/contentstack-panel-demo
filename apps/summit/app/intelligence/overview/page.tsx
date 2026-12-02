import { Activity, Flag, Globe2, Sparkles } from "lucide-react";
import Link from "next/link";
import { TrendChart, type TrendPoint } from "@/components/hub/insights/trend-chart";
import { CoverageBars } from "@/components/hub/kpi/coverage-bars";
import { EmptyLive } from "@/components/hub/kpi/empty-live";
import { MetricCard } from "@/components/hub/kpi/metric-card";
import { Provenance } from "@/components/hub/kpi/provenance";
import { ScanControl } from "@/components/hub/kpi/scan-control";
import { SEVERITY_TONE, STATUS_LABEL } from "@/components/hub/localization/labels";
import { ResetDemoButton } from "@/components/hub/localization/reset-demo-button";
import { Badge } from "@/components/hub/ui/badge";
import { Button } from "@/components/hub/ui/button";
import { Card, Note, PageHead, SectionTitle } from "@/components/hub/ui/card";
import { CsLink } from "@/components/hub/ui/cs-link";
import { csLinks } from "@/lib/hub/domain/cs-links";
import { loadContext } from "@/lib/hub/server/context";
import { pct } from "@/lib/hub/utils/format";

export default async function OverviewPage() {
  const { stack, mode, view, history, liveConfigured, links } = await loadContext();
  const actions =
    mode === "live" ? (
      <ScanControl
        label={`Scan ${stack.label}`}
        align="right"
        extraActions={
          <Link href="/intelligence/localization">
            <Button variant="default">Explore issues →</Button>
          </Link>
        }
      />
    ) : (
      <>
        <ResetDemoButton />
        <Link href="/intelligence/localization">
          <Button variant="primary">Explore issues →</Button>
        </Link>
      </>
    );

  if (!view) {
    return (
      <>
        <PageHead eyebrow="Content operations · Intelligence overview" title="Connect a stack to begin." sub="Live mode shows only real Contentstack data." />
        <EmptyLive configured={liveConfigured} />
      </>
    );
  }
  const k = view.kpis;
  const top = view.open.slice(0, 6);

  let trend: TrendPoint[] = [];
  let trendNote: string;
  if (mode === "live") {
    trend = history.map((h) => ({ label: new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }), value: h.coverage }));
    trendNote = history.length < 2 ? "A real trend appears after at least two scans. No history is invented." : "Coverage % at each completed live scan.";
  } else {
    const offsets = [-18, -15, -16, -11, -9, -5, -2, 0];
    const now = k.overall.percent ?? 0;
    trend = offsets.map((o, i) => ({ label: `W${i + 1}`, value: Math.max(0, Math.min(100, now + o)) }));
    trendNote = "ILLUSTRATIVE ONLY: fixed offsets from today's computed coverage. Not historical data.";
  }

  return (
    <>
      <PageHead
        eyebrow="Content operations · Intelligence overview"
        title="Here's what needs attention."
        sub="An actionable view of content readiness across your markets, computed from explicit localized versions (delivery fallback is never counted as translated)."
        actions={actions}
      />
      <Provenance snapshot={view.snapshot} links={links} />

      <section aria-label="Key metrics" className="mb-4 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Content health" value={k.health === null ? "N/A" : `${k.health}/100`} foot={`${k.bySeverity.critical ?? 0} critical · ${k.openIssues} open findings (weighted rule score)`} icon={Activity} />
        <MetricCard label="Localization coverage" value={pct(k.overall.percent)} foot={`${k.overall.complete} of ${k.overall.eligible} translatable fields explicitly complete`} icon={Globe2} />
        <MetricCard label="Release blockers" value={String(k.blockers)} foot="Critical findings: mandatory fields without an explicit translation" icon={Flag} tone={k.blockers ? "danger" : "accent"} />
        <MetricCard label="Approved proposals" value={String(k.approvedPending)} foot={k.approvedPending ? (mode === "demo" ? "Approved — ready to apply to the demo dataset" : "Approved — NOT written to Contentstack") : "No approved proposals waiting"} icon={Sparkles} tone="amber" />
      </section>

      <div className="mb-4 grid gap-3.5 xl:grid-cols-[1.24fr_1fr]">
        <Card className="p-4">
          <SectionTitle title="Localization coverage" hint="Explicit localized content, excluding fallback-only values" action={<Link className="text-[11px] font-bold text-accent hover:underline" href="/intelligence/localization">Open matrix →</Link>} />
          <CoverageBars rows={k.perLocale} />
        </Card>
        <Card className="p-4">
          <SectionTitle title="Coverage trend" hint={mode === "live" ? "Recorded at each live scan" : "Illustrative weekly snapshot"} />
          {trend.length >= 2 ? <TrendChart data={trend} name="Coverage %" /> : <div className="grid h-[170px] place-items-center rounded-[4px] border border-dashed border-line bg-canvas text-[12px] text-muted">Not enough scans yet</div>}
          <div className="mt-3"><Note tone={mode === "demo" ? "warn" : "info"}>{trendNote}</Note></div>
        </Card>
      </div>

      <Card className="p-4">
        <SectionTitle title="Priority actions" hint="Open issues ranked by severity, then priority (market, publication, campaign deadline)" action={<Link href="/intelligence/localization"><Button size="sm">View issue queue →</Button></Link>} />
        {top.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-muted">No open issues in this dataset.</p>
        ) : (
          <div className="overflow-x-auto rounded-[4px] border border-line">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#F9FAFD] text-left text-[10px] uppercase tracking-[0.05em] text-muted">
                  {["Content / field", "Market", "Type", "Severity", "Status", ""].map((h) => <th key={h} className="border-b border-line px-3 py-2.5 font-bold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {top.map((d) => (
                  <tr key={d.id} className="border-b border-line-light last:border-0 hover:bg-accent-soft">
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink">{d.title} <span className="font-normal text-muted">/ {d.fieldLabel}</span></td>
                    <td className="px-3 py-2.5 text-ink-2">{d.pointer.locale.toUpperCase()}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-2">{d.contentTypeTitle}</td>
                    <td className="px-3 py-2.5"><Badge tone={SEVERITY_TONE[d.severity]}>{d.severity}</Badge></td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-2">{STATUS_LABEL[d.status]}</td>
                    <td className="space-x-3 whitespace-nowrap px-3 py-2.5 text-right">{links && <CsLink href={csLinks.entry(links, d.pointer.contentTypeUid, d.pointer.locale, d.pointer.entryUid)} label={`Open ${d.title} (${d.pointer.locale}) in Contentstack`} />}<Link className="font-bold text-accent hover:underline" href={`/intelligence/localization?issue=${d.id}`} aria-label={`Review ${d.title}, ${d.fieldLabel}, ${d.pointer.locale}`}>Review →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
