"use client";

import { Box, Braces, Calendar, FileText, Hash, Image as ImageIcon, Layers, Link2, ListTree, ToggleLeft, Type } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { SEVERITY_TONE } from "@/components/hub/localization/labels";
import { Badge } from "@/components/hub/ui/badge";
import { Card, Note, SectionTitle } from "@/components/hub/ui/card";
import { CsLink } from "@/components/hub/ui/cs-link";
import { Sheet, SheetContent } from "@/components/hub/ui/sheet";
import { csLinks, type LinkBase } from "@/lib/hub/domain/cs-links";
import type { SchemaFinding, SimilarityPair, TypeReport } from "@/lib/hub/domain/schema-governance";
import { SCHEMA_RULES } from "@/lib/hub/domain/schema-governance";
import { cn } from "@/lib/hub/utils/cn";

export interface SlimField {
  path: string; depth: number; kind: string; uid: string; displayName: string; dataType: string;
  mandatory: boolean; nonLocalizable: boolean; multiple: boolean; filled: number; total: number;
}
export type SlimType = Omit<TypeReport, "fieldRows"> & { fieldRows: SlimField[] };

interface Props {
  types: SlimType[];
  findings: SchemaFinding[];
  similarity: SimilarityPair[];
  links: LinkBase | null;
  masterLocale: string;
  localeCount: number;
  initial: { type: string; rule: string };
  ruleCounts: Record<string, number>;
}

const BAND = {
  low: "border border-success-border text-success bg-success-soft",
  medium: "border border-amber-border text-amber bg-amber-soft",
  high: "border border-danger-border text-danger bg-danger-soft",
} as const;
const BAR = { low: "bg-success-bar", medium: "bg-amber-bar", high: "bg-danger-bar" } as const;
const ICON: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  text: Type, json: FileText, group: Box, global_field: Layers, blocks: ListTree, reference: Link2, file: ImageIcon, number: Hash, boolean: ToggleLeft, isodate: Calendar, link: Link2, other: Braces,
};

const Pill = ({ band, children }: { band: "low" | "medium" | "high"; children: React.ReactNode }) => (
  <span className={cn("rounded-[4px] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em]", BAND[band])}>{children}</span>
);

export function SchemaWorkspace(p: Props) {
  const [selected, setSelected] = useState(p.initial.type);
  const [rule, setRule] = useState(p.initial.rule || "all");
  const [sev, setSev] = useState("all");
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const [pair, setPair] = useState<{ a: string; b: string } | null>(null);

  const open = useCallback((uid: string) => { setSelected(uid); window.history.replaceState(null, "", `?type=${uid}`); }, []);
  const close = useCallback(() => { setSelected(""); window.history.replaceState(null, "", window.location.pathname); }, []);
  const sel = p.types.find((t) => t.uid === selected);
  const maxComplexity = Math.max(60, ...p.types.map((t) => t.complexity));

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return p.findings.filter((f) => (rule === "all" || f.ruleId === rule) && (sev === "all" || f.severity === sev) && (type === "all" || f.contentTypeUid === type) && (!n || `${f.message} ${f.contentTypeTitle} ${f.fieldPath ?? ""}`.toLowerCase().includes(n)));
  }, [p.findings, rule, sev, type, q]);

  const titleOf = (uid: string) => p.types.find((t) => t.uid === uid)?.title ?? uid;
  const pairSel = pair ? p.similarity.find((s) => (s.a === pair.a && s.b === pair.b) || (s.a === pair.b && s.b === pair.a)) : undefined;
  const cell = (a: string, b: string) => p.similarity.find((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a));
  const order = p.types.map((t) => t.uid);

  return (
    <>
      <Card className="mb-4 p-4">
        <SectionTitle title="Content types" hint="Complexity = fields + 4×depth + 3×block types + 2×groups + references. Change risk reflects entries, inbound references and locales. Click a row for the structure." />
        <div className="overflow-x-auto rounded-[4px] border border-line">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="bg-[#F9FAFD] text-left text-[10px] uppercase tracking-[0.05em] text-muted">
                {["Content type", "Entries", "Fields", "Depth", "Blocks", "Complexity", "Change risk", "Findings", "Score"].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-line px-3 py-2.5 font-bold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.types.map((t) => (
                <tr key={t.uid} tabIndex={0} role="button" aria-label={`Open ${t.title} structure`} onClick={() => open(t.uid)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(t.uid); } }} className="cursor-pointer border-b border-line-light text-ink-2 last:border-0 hover:bg-accent-soft">
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink">{t.title}</td>
                  <td className="px-3 py-2.5">{t.entries}</td>
                  <td className="px-3 py-2.5">{t.fields}</td>
                  <td className="px-3 py-2.5">{t.maxDepth}</td>
                  <td className="px-3 py-2.5">{t.blockTypes}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-[4px] bg-line-light" role="img" aria-label={`Complexity ${t.complexity}, ${t.complexityBand}`}>
                        <div className={cn("h-full rounded-[4px]", BAR[t.complexityBand])} style={{ width: `${Math.min(100, (t.complexity / maxComplexity) * 100)}%` }} />
                      </div>
                      <span className="w-7 font-bold text-ink">{t.complexity}</span>
                      <Pill band={t.complexityBand}>{t.complexityBand}</Pill>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5"><Pill band={t.risk.band}>{t.risk.band}</Pill> <span className="ml-1 text-muted">{t.risk.score}</span></td>
                  <td className="px-3 py-2.5 font-bold text-ink">{t.findings}</td>
                  <td className="px-3 py-2.5"><span className={cn("font-bold", t.score < 70 ? "text-danger" : t.score < 90 ? "text-amber" : "text-success")}>{t.score}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-4 grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card className="p-4">
          <SectionTitle title="Structural overlap" hint="Shared identical fields (same name and type, excluding title and Global Field members). High overlap = Global Field or merge candidate." />
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-1 text-[11px]">
              <thead><tr><th />{order.map((u) => <th key={u} scope="col" className="max-w-[72px] truncate px-1 text-center text-[10px] font-semibold text-muted" title={titleOf(u)}>{titleOf(u).slice(0, 9)}</th>)}</tr></thead>
              <tbody>
                {order.map((r) => (
                  <tr key={r}>
                    <th scope="row" className="whitespace-nowrap pr-2 text-right text-[10px] font-semibold text-muted">{titleOf(r)}</th>
                    {order.map((c) => {
                      if (r === c) return <td key={c}><div className="h-9 w-12 rounded-[4px] bg-subtle" /></td>;
                      const s = cell(r, c);
                      const n = s?.shared.length ?? 0;
                      const a = Math.min(1, (s?.score ?? 0) * 2.2);
                      const on = pair && ((pair.a === r && pair.b === c) || (pair.a === c && pair.b === r));
                      return (
                        <td key={c}>
                          <button
                            onClick={() => setPair({ a: r, b: c })}
                            aria-label={`${titleOf(r)} and ${titleOf(c)} share ${n} fields`}
                            aria-pressed={!!on}
                            className={cn("grid h-9 w-12 cursor-pointer place-items-center rounded-[4px] text-[11px] font-bold hover:outline hover:outline-2 hover:outline-accent", on && "outline outline-2 outline-accent")}
                            style={{ background: `rgba(108, 92, 231, ${0.07 + a * 0.78})`, color: a > 0.45 ? "#FFFFFF" : "#4338CA" }}
                          >
                            {n || "·"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 min-h-[44px] text-[11px] text-ink-2" role="status">
            {pairSel ? <><strong className="text-ink">{titleOf(pairSel.a)} ↔ {titleOf(pairSel.b)}</strong>: {pairSel.shared.length ? pairSel.shared.map((x) => x.split(":")[0]).join(", ") : "no identical fields"} ({Math.round(pairSel.score * 100)}% overlap)</> : <span className="text-muted">Click a cell to see which fields are shared. The number is the count of shared fields.</span>}
          </div>
        </Card>

        <Card className="p-4">
          <SectionTitle title="Rules" hint="Every score point traces to one of these checks." />
          <div className="max-h-[360px] overflow-y-auto">
            <table className="w-full text-[12px]">
              <tbody>
                {Object.entries(SCHEMA_RULES).map(([id, r]) => (
                  <tr key={id} className="border-t border-line-light align-top first:border-0">
                    <td className="whitespace-nowrap py-2 pr-3 font-semibold text-ink">{id}<br /><span className="font-normal text-muted">{r.title}</span></td>
                    <td className="pr-2 text-[11px] text-ink-2">{r.logic}</td>
                    <td className="text-right font-bold"><button disabled={!p.ruleCounts[id]} onClick={() => { setRule(id); document.getElementById("schema-findings")?.scrollIntoView({ behavior: "smooth" }); }} className="cursor-pointer text-accent hover:underline disabled:cursor-default disabled:text-muted disabled:no-underline">{p.ruleCounts[id] ?? 0}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="p-4" id="schema-findings">
        <div className="mb-3.5 flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-[14px] font-bold text-ink">Recommendations</h2><p className="mt-0.5 text-[11px] text-muted" role="status">{rows.length} of {p.findings.length} findings</p></div>
          <div className="flex flex-wrap gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search" aria-label="Search findings" className="h-[32px] min-w-[150px] rounded-[4px] border border-line bg-white px-2.5 text-[12px] text-ink placeholder:text-[#8795AE] focus:border-accent" />
            <select value={rule} onChange={(e) => setRule(e.target.value)} aria-label="Rule filter" className="h-[32px] rounded-[4px] border border-line bg-white px-2.5 text-[12px] text-ink"><option value="all">All rules</option>{Object.entries(SCHEMA_RULES).map(([id, r]) => <option key={id} value={id}>{id} · {r.title}</option>)}</select>
            <select value={sev} onChange={(e) => setSev(e.target.value)} aria-label="Severity filter" className="h-[32px] rounded-[4px] border border-line bg-white px-2.5 text-[12px] text-ink"><option value="all">All severities</option>{["high", "medium", "low"].map((s) => <option key={s} value={s}>{s}</option>)}</select>
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Content type filter" className="h-[32px] rounded-[4px] border border-line bg-white px-2.5 text-[12px] text-ink"><option value="all">All content types</option>{p.types.map((t) => <option key={t.uid} value={t.uid}>{t.title}</option>)}</select>
          </div>
        </div>
        <ul className="divide-y divide-line-light rounded-[4px] border border-line">
          {rows.slice(0, 80).map((f) => (
            <li key={f.id}>
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-3.5 py-2.5 text-[12px] hover:bg-accent-soft">
                  <Badge tone={SEVERITY_TONE[f.severity]}>{f.severity}</Badge>
                  <span className="font-semibold text-ink">{f.ruleId}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">{f.message}</span>
                  <span className="text-muted">{f.contentTypeTitle}</span>
                </summary>
                <div className="space-y-2 border-t border-line-light bg-canvas px-4 py-3 text-[11px] text-ink-2">
                  <ul className="list-disc pl-5">{f.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>
                  <p className="rounded-[4px] border border-accent-border bg-accent-soft p-2.5 text-ink-2"><strong className="text-ink">Recommendation:</strong> {f.recommendation}</p>
                  <button onClick={() => open(f.contentTypeUid)} className="cursor-pointer font-bold text-accent hover:underline">Open {f.contentTypeTitle} structure →</button>
                </div>
              </details>
            </li>
          ))}
          {rows.length === 0 && <li className="px-4 py-8 text-center text-[12px] text-muted">No findings match the filters.</li>}
        </ul>
        {rows.length > 80 && <p className="mt-2 text-[11px] text-muted">Showing the first 80. Narrow the filters to see the rest.</p>}
      </Card>

      <Sheet open={!!sel} onOpenChange={(o) => { if (!o) close(); }}>
        {sel && (
          <SheetContent eyebrow="Schema governance" title={sel.title} description={`${sel.uid} · ${sel.entries} entries · ${sel.fields} fields · depth ${sel.maxDepth}`}>
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              <div className="flex flex-wrap items-center gap-2">
                <Pill band={sel.complexityBand}>complexity {sel.complexity}</Pill>
                <Pill band={sel.risk.band}>change risk {sel.risk.score}</Pill>
                <span className={cn("text-[13px] font-bold", sel.score < 70 ? "text-danger" : sel.score < 90 ? "text-amber" : "text-success")}>Score {sel.score}</span>
                {p.links && <CsLink href={csLinks.entries(p.links, sel.uid, p.masterLocale)} label={`Open ${sel.title} entries in Contentstack`}>Entries in Contentstack</CsLink>}
              </div>

              <div className="rounded-[6px] border border-accent-border bg-accent-soft p-4 text-ink">
                <div className="text-[10px] font-bold uppercase tracking-[0.07em] text-accent">If you make a breaking change here</div>
                <ul className="mt-2 space-y-1 text-[12px] text-ink">{sel.risk.rationale.map((r) => <li key={r}>• {r}</li>)}</ul>
                <p className="mt-2 text-[11px] text-muted">Breaking = removing, renaming or retyping a field, or changing localization settings. Use the field tree below to see how much data each field holds.</p>
              </div>

              <section>
                <div className="field-label">Structure and usage</div>
                <div className="overflow-hidden rounded-[4px] border border-line">
                  {sel.fieldRows.map((f) => {
                    const Icon = ICON[f.dataType] ?? Braces;
                    const pct = f.total ? Math.round((100 * f.filled) / f.total) : null;
                    const container = f.kind !== "leaf";
                    return (
                      <div key={f.path} className="flex items-center gap-2 border-b border-line-light px-3 py-2 text-[11px] last:border-0" style={{ paddingLeft: 12 + (f.depth - 1) * 16 }}>
                        <Icon size={13} className={container ? "text-accent" : "text-muted"} aria-hidden />
                        <span className="min-w-0 flex-1 truncate"><span className={cn("font-semibold", container ? "text-accent" : "text-ink")}>{f.uid}</span>{f.mandatory && <span className="text-danger" title="mandatory"> *</span>}<span className="ml-1.5 text-[10px] text-muted">{f.kind === "block_type" ? "block" : f.dataType}{f.multiple ? "[]" : ""}</span></span>
                        {f.dataType === "text" || f.dataType === "json" ? <span className={cn("rounded-[4px] border px-1.5 py-0.5 text-[9px] font-bold uppercase", f.nonLocalizable ? "border-line bg-subtle text-muted" : "border-accent-border bg-accent-soft text-accent")}>{f.nonLocalizable ? "same in all" : "localized"}</span> : null}
                        {pct === null ? null : (
                          <span className="flex w-28 items-center gap-1.5" title={`${f.filled} of ${f.total} entries`}>
                            <span className="h-1.5 flex-1 overflow-hidden rounded-[4px] bg-line-light"><span className={cn("block h-full rounded-[4px]", pct === 0 ? "bg-danger-bar" : pct < 25 ? "bg-amber-bar" : "bg-success-bar")} style={{ width: `${pct}%` }} /></span>
                            <span className={cn("w-8 text-right font-bold", pct === 0 ? "text-danger" : "text-ink")}>{pct}%</span>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[10px] text-muted">Usage = share of {sel.entries} {p.masterLocale} entries where the field holds a value. “Same in all” fields are shared across locales.</p>
              </section>

              <section>
                <div className="field-label">Findings ({sel.findings})</div>
                {p.findings.filter((f) => f.contentTypeUid === sel.uid).map((f) => (
                  <div key={f.id} className="mb-2 rounded-[4px] border border-line bg-white p-3 text-[12px]">
                    <div className="flex items-center gap-2"><Badge tone={SEVERITY_TONE[f.severity]}>{f.severity}</Badge><strong className="text-ink">{f.ruleId}</strong><span className="min-w-0 flex-1 truncate text-ink-2">{f.message}</span></div>
                    <p className="mt-1.5 text-[11px] text-muted">{f.recommendation}</p>
                  </div>
                ))}
                {sel.findings === 0 && <Note>No findings for this content type.</Note>}
              </section>
            </div>
          </SheetContent>
        )}
      </Sheet>
    </>
  );
}
