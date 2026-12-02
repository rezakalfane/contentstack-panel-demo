import { HealthTable } from "@/components/hub/health/health-table";
import { EmptyLive } from "@/components/hub/kpi/empty-live";
import { Provenance } from "@/components/hub/kpi/provenance";
import { Card, Note, PageHead, SectionTitle } from "@/components/hub/ui/card";
import { RULES, SEVERITY_WEIGHT } from "@/lib/hub/domain/rules";
import type { Severity } from "@/lib/hub/domain/types";
import { loadContext } from "@/lib/hub/server/context";
import { consumeWidgetHandoff } from "@/lib/widgets/handoff";

export default async function HealthPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const handoff = consumeWidgetHandoff("health");
  const ruleParam = sp.rule ?? handoff?.rule;
  const { view, liveConfigured, links } = await loadContext();
  const head = <PageHead eyebrow="Content Health Radar" title="Measure what matters. Fix what breaks." sub="Transparent, rule-based auditing. Every score is reproducible from the findings below; there is no hidden model." />;
  if (!view) return <>{head}<EmptyLive configured={liveConfigured} /></>;

  const k = view.kpis;
  const sevs: Severity[] = ["critical", "high", "medium", "low"];
  const weighted = sevs.reduce((n, s) => n + (k.bySeverity[s] ?? 0) * SEVERITY_WEIGHT[s], 0);

  return (
    <>
      {head}
      <Provenance snapshot={view.snapshot} links={links} />
      <div className="mb-4 grid gap-3.5 md:grid-cols-3">
        {[
          ["Overall score", k.health === null ? "N/A" : `${k.health}/100`, "Heuristic weighted rule score, not a validated grade"],
          ["Open diagnostics", String(k.openIssues), "Findings requiring attention"],
          ["Critical blockers", String(k.blockers), "Mandatory fields lacking an explicit translation"],
        ].map(([t, v, s]) => (
          <Card key={t} className="p-4"><div className="text-[24px] font-bold tracking-[-0.03em] text-ink">{v}</div><h3 className="mt-1.5 text-[13px] font-bold text-ink">{t}</h3><p className="mt-0.5 text-[11px] text-muted">{s}</p></Card>
        ))}
      </div>

      <div className="mb-4 grid gap-3.5 xl:grid-cols-2">
        <Card className="p-4">
          <SectionTitle title="Score breakdown" hint="healthScore = round(100 × max(0, 1 − weighted ÷ (5 × eligible fields)))" />
          <table className="w-full text-[12px]">
            <thead><tr className="border-b border-line bg-[#F9FAFD] text-left text-[10px] uppercase tracking-[0.05em] text-muted"><th className="px-2 py-2">Severity</th><th className="px-2 py-2">Weight</th><th className="px-2 py-2">Findings</th><th className="px-2 py-2 text-right">Contribution</th></tr></thead>
            <tbody>
              {sevs.map((s) => (
                <tr key={s} className="border-t border-line-light"><td className="px-2 py-2 font-semibold capitalize text-ink">{s}</td><td className="px-2 py-2 text-ink-2">{SEVERITY_WEIGHT[s]}</td><td className="px-2 py-2 text-ink-2">{k.bySeverity[s] ?? 0}</td><td className="px-2 py-2 text-right font-semibold text-ink">{(k.bySeverity[s] ?? 0) * SEVERITY_WEIGHT[s]}</td></tr>
              ))}
              <tr className="border-t-2 border-line font-bold text-ink"><td className="px-2 py-2" colSpan={3}>Weighted findings</td><td className="px-2 py-2 text-right">{weighted}</td></tr>
            </tbody>
          </table>
          <div className="mt-3"><Note>Denominator: 5 × {k.eligibleUnits} eligible translatable fields = {5 * k.eligibleUnits}. Score = {k.health === null ? "N/A (no eligible fields)" : `${k.health}`}. A single score can hide a critical blocker, so blockers are always shown separately.</Note></div>
        </Card>
        <Card className="p-4">
          <SectionTitle title="Quality rules" hint="Executable rules; click a count to filter the findings" />
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead><tr className="border-b border-line bg-[#F9FAFD] text-left text-[10px] uppercase tracking-[0.05em] text-muted"><th className="px-2 py-2">Rule</th><th className="px-2 py-2">Detection logic</th><th className="px-2 py-2 text-right">Open</th></tr></thead>
              <tbody>
                {Object.entries(RULES).map(([id, r]) => (
                  <tr key={id} className="border-t border-line-light align-top">
                    <td className="whitespace-nowrap px-2 py-2 font-semibold text-ink">{id}<br /><span className="font-normal text-muted">{r.title}</span></td>
                    <td className="px-2 py-2 text-ink-2">{r.logic}</td>
                    <td className="px-2 py-2 text-right font-bold"><a className="text-accent hover:underline" href={`/intelligence/health?rule=${id}`}>{k.byRule[id] ?? 0}</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <SectionTitle title="Findings" hint="Severity, evidence, remediation and affected market/page for each open finding" />
        <HealthTable masterLocale={view.snapshot.masterLocale} links={links} issues={view.open} initialRule={ruleParam && ruleParam in RULES ? ruleParam : "all"} />
      </Card>
    </>
  );
}
