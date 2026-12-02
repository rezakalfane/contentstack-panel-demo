"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { RULE_TITLES, SEVERITY_TONE, STATUS_LABEL } from "@/components/hub/localization/labels";
import { Badge } from "@/components/hub/ui/badge";
import { CsLink } from "@/components/hub/ui/cs-link";
import { csLinks, type LinkBase } from "@/lib/hub/domain/cs-links";
import type { LocalizationDiagnostic, Severity } from "@/lib/hub/domain/types";
import { cn } from "@/lib/hub/utils/cn";

const REMEDIATION: Record<string, string> = {
  "LOC-001": "Generate a proposal, review it, then update the localized entry in Contentstack.",
  "LOC-002": "Review the field. Translate it, or confirm it is intentionally identical (e.g. a product name).",
  "LOC-003": "Compare the updated source with the approved baseline and re-review.",
  "LOC-004": "Restore the original placeholders/markup in the target text.",
  "PUB-001": "Use the existing Contentstack publishing workflow. This tool never publishes.",
};

export function HealthTable({ issues, initialRule, links, masterLocale }: { issues: LocalizationDiagnostic[]; initialRule: string; links: LinkBase | null; masterLocale: string }) {
  const [sev, setSev] = useState<Severity | "all">("all");
  const [rule, setRule] = useState(initialRule);
  const rows = useMemo(() => issues.filter((d) => (sev === "all" || d.severity === sev) && (rule === "all" || d.ruleIds.includes(rule))), [issues, sev, rule]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Severity filter">
        {(["all", "critical", "high", "medium", "low"] as const).map((s) => (
          <button
            key={s}
            aria-pressed={sev === s}
            onClick={() => setSev(s)}
            className={cn(
              "h-[28px] cursor-pointer rounded-[4px] border px-2.5 text-[11px] font-semibold capitalize transition-colors",
              sev === s ? "border-accent bg-accent text-white" : "border-line bg-white text-ink-2 hover:bg-subtle",
            )}
          >
            {s}
          </button>
        ))}
        <select value={rule} onChange={(e) => setRule(e.target.value)} aria-label="Rule filter" className="ml-auto h-[32px] rounded-[4px] border border-line bg-white px-2.5 text-[12px] text-ink">
          <option value="all">All rules</option>
          {Object.entries(RULE_TITLES).map(([id, t]) => <option key={id} value={id}>{id} · {t}</option>)}
        </select>
      </div>
      <p className="mb-2 text-[11px] text-muted" role="status">{rows.length} finding(s){rows.length > 60 ? " — showing the first 60" : ""}</p>
      <ul className="divide-y divide-line-light rounded-[4px] border border-line">
        {rows.slice(0, 60).map((d) => (
          <li key={d.id}>
            <details className="group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-3.5 py-2.5 text-[12px] hover:bg-accent-soft">
                <Badge tone={SEVERITY_TONE[d.severity]}>{d.severity}</Badge>
                <span className="font-semibold text-ink">{d.title}</span>
                <span className="text-muted">{d.fieldLabel}</span>
                <span className="ml-auto flex items-center gap-2 text-[11px] text-muted">{d.pointer.locale.toUpperCase()} · {STATUS_LABEL[d.status]} · {d.ruleIds.join(", ")}</span>
              </summary>
              <div className="space-y-2 border-t border-line-light bg-canvas px-4 py-3 text-[11px] text-ink-2">
                <p><strong className="text-ink">Rule:</strong> {d.ruleIds.map((r) => `${r} ${RULE_TITLES[r]}`).join(" · ")}</p>
                <ul className="list-disc pl-5">{d.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>
                <p><strong className="text-ink">Remediation:</strong> {REMEDIATION[d.ruleIds[0] ?? "LOC-001"]}</p>
                <p><strong className="text-ink">Affected:</strong> {d.contentTypeTitle} · entry {d.pointer.entryUid} · market {d.pointer.locale}{d.campaignId ? ` · campaign ${d.campaignId}` : ""}</p>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <Link className="font-bold text-accent hover:underline" href={`/intelligence/localization?issue=${d.id}`}>Open review →</Link>
                  {links && <CsLink href={csLinks.entry(links, d.pointer.contentTypeUid, d.pointer.locale, d.pointer.entryUid)} label={`Open ${d.pointer.locale} entry in Contentstack`}>Open {d.pointer.locale} entry</CsLink>}
                  {links && <CsLink href={csLinks.entry(links, d.pointer.contentTypeUid, masterLocale, d.pointer.entryUid)} label="Open source entry in Contentstack">Open source entry</CsLink>}
                </div>
              </div>
            </details>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-8 text-center text-[12px] text-muted">No findings match the filters.</li>}
      </ul>
    </div>
  );
}
