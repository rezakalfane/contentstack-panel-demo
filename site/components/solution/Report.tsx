// The Solution document: every section the PDF contains. No hooks, so it renders on the server (report page) and in the client builder.
import type { ReactNode } from "react";
import catalog from "@/lib/solution-builder/catalog.json";
import { PLAN, type Blueprint, type Status } from "@/lib/solution-builder/blueprint";
import { fmtRange } from "@/lib/solution-builder/effort";
import { localeName } from "@/lib/solution-builder/locales";
import { ArchitectureDiagram, ModelDiagram } from "./Diagrams";

import { buildOutline, ctId, phaseId, type OutlineItem, type SectionId } from "@/lib/solution-builder/outline";
export { buildOutline };
export type { SectionId };

const badge: Record<Status, string> = { proven: "bg-mint text-ink", proposed: "bg-[#f8e3b4] text-ink", manual: "bg-ameth-subtle text-ameth-shade" };
export const StatusBadge = ({ s }: { s: Status }) => <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge[s]}`}>{s}</span>;

const H2 = ({ it, children }: { it: OutlineItem; children?: ReactNode }) => <h2 id={it.id} className="sb-h2 mt-10 mb-3 scroll-mt-24 text-2xl font-bold text-ink"><span className="text-ameth">{it.num}</span> {children ?? it.title}</h2>;
const H3 = ({ it, children }: { it: OutlineItem; children?: ReactNode }) => <h3 id={it.id} className="sb-h3 mt-6 mb-2 scroll-mt-24 text-lg font-bold text-ink"><span className="text-cement">{it.num}</span> {children ?? it.title}</h3>;
const P = ({ children }: { children: ReactNode }) => <p className="my-2 text-sm leading-relaxed text-ink/80">{children}</p>;

const contentCols = (bp: Blueprint) => Object.keys(bp.brands[0]?.entries ?? {}).length + 3; // brand, one per content type, total, x locales
const contentWidths = (bp: Blueprint): number[] => {
  // Brand column fixed; the rest share the width in proportion to their header length (so "home_personalization" gets room).
  const heads = [...Object.keys(bp.brands[0]?.entries ?? {}), "Total", "x locales"];
  const weights = heads.map((h) => Math.min(14, Math.max(9.5, h.length * 0.85)));
  const total = weights.reduce((a, b) => a + b, 0);
  const first = 13;
  return [first, ...weights.map((w) => ((100 - first) * w) / total)];
};
const contentRight = (bp: Blueprint): number[] => Array.from({ length: contentCols(bp) - 1 }, (_, i) => i + 1);

/** Fixed column widths (percent) so the same kind of column starts at the same place in every table; `right` lists numeric columns. */
function Table({ head, rows, widths, right = [], small = false }: { head: string[]; rows: ReactNode[][]; widths: number[]; right?: number[]; small?: boolean }) {
  const al = (j: number) => (right.includes(j) ? "text-right tabular-nums" : "text-left");
  return (
    <div className="sb-table my-3">
      <table className={`w-full table-fixed border-collapse ${small ? "text-[11px]" : "text-xs"}`}>
        <colgroup>{widths.map((w, j) => <col key={j} style={{ width: `${w}%` }} />)}</colgroup>
        <thead><tr>{head.map((h, j) => <th key={j} className={`border-b-2 border-ink/20 bg-paper px-2 py-1.5 font-semibold ${al(j)}`}>{h.replace(/_/g, "_\u200b")}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="align-top">{r.map((c, j) => <td key={j} className={`break-words border-b border-line px-2 py-1.5 ${al(j)}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Card({ title, children, tone }: { title: string; children: ReactNode; tone?: "amber" }) {
  return (
    <div className={`sb-keep mb-3 break-inside-avoid rounded-xl border p-3.5 ${tone === "amber" ? "border-[#f2c46d] bg-[#fffaf0]" : "border-line bg-white"}`}>
      <h4 className="mb-2 text-sm font-bold text-ink">{title}</h4>
      {children}
    </div>
  );
}
function Bullets({ items, ordered = false }: { items: string[]; ordered?: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return <Tag className={`space-y-1.5 pl-4 text-[13px] leading-snug text-ink/80 ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((x) => <li key={x}>{x}</li>)}</Tag>;
}

const fieldType = (f: { type: string; ref?: string | string[]; multiple?: boolean; mandatory?: boolean; blocks?: { uid: string }[]; fields?: { uid: string }[] }) => {
  let t = f.type;
  if (f.type === "global_field") t = `global: ${f.ref}`;
  else if (f.type === "reference") t = `ref -> ${([] as string[]).concat(f.ref ?? []).join(", ")}`;
  else if (f.type === "taxonomy") t = "taxonomy (the brand's taxonomies, below)";
  else if (f.type === "blocks") t = `blocks: ${(f.blocks ?? []).map((b) => b.uid).join(", ")}`;
  else if (f.type === "group") t = `group: ${(f.fields ?? []).map((x) => x.uid).join(", ")}`;
  return t + (f.multiple ? " []" : "") + (f.mandatory ? " (required)" : "");
};

/** Table of contents with working links (in the PDF too: Chromium keeps internal links). `pages` fills the page numbers; "reserve" keeps their space for the first PDF pass. */
export function TableOfContents({ items, pages }: { items: OutlineItem[]; pages?: Record<string, number> | "reserve" }) {
  const pg = (id: string) => (pages === "reserve" ? <span className="invisible">00</span> : pages && pages[id] ? pages[id] : "");
  return (
    <nav className="sb-toc" aria-label="Contents">
      <h2 className="mb-6 text-3xl font-bold text-ink">Contents</h2>
      <ol className="space-y-3">
        {items.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className="flex gap-3 text-base font-bold text-ink no-underline hover:text-ameth-shade"><span className="w-8 text-ameth">{s.num}</span><span className="flex-1">{s.title}</span><span className="text-cement">{pg(s.id)}</span></a>
            {s.children.length > 0 && (
              <ol className="mt-1 ml-11 columns-2 gap-8 text-[12px] leading-6">
                {s.children.map((c) => <li key={c.id} className="break-inside-avoid"><a href={`#${c.id}`} className="flex gap-2 text-cement no-underline hover:text-ink"><span className="w-7 shrink-0 text-ink/50">{c.num}</span><span className="flex-1">{c.title}</span><span>{pg(c.id)}</span></a></li>)}
              </ol>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Report({ bp, sections, generatedAt }: { bp: Blueprint; sections?: SectionId[]; generatedAt?: string }) {
  const show = (s: SectionId) => !sections || sections.includes(s);
  const f = bp.input.features;
  const phases = [...new Set(bp.calls.map((c) => c.phase))];
  // Numbers always come from the FULL outline, so a tab that shows one section keeps its place in the document (Architecture is 2, not 1).
  const items = buildOutline(bp);
  const sec = (id: string) => items.find((x) => x.id === id)!;
  const sub = (id: string, child: string) => sec(id).children.find((x) => x.id === `${id}-${child}`)!;
  return (
    <article className="sb-report">
      {show("summary") && (
        <section>
          <H2 it={sec("summary")} />
          <H3 it={sub("summary", "glance")} />
          <P>{bp.summary.brief}</P>
          <div className="my-4 gap-3 sm:columns-2">
            <Card title="What we would build"><Bullets items={bp.summary.build} /></Card>
            <Card title="Effort and timing"><p className="text-sm leading-relaxed text-ink/80">{bp.summary.effort}</p></Card>
            <Card title="Proven in this demo today"><Bullets items={bp.summary.proven} /></Card>
            <Card title="Proposed, not yet built" tone="amber">{bp.summary.proposed.length ? <Bullets items={bp.summary.proposed} /> : <p className="text-sm text-ink/80">Nothing: every component runs in this demo today.</p>}</Card>
            <Card title="Main risks and limits"><Bullets items={bp.summary.risks} /></Card>
            <Card title="Recommended next steps"><Bullets items={bp.summary.next} ordered /></Card>
          </div>
          <H3 it={sub("summary", "figures")} />
          <div className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[["Stacks", bp.totals.stacks], ["Entries", bp.totals.entries], ["Localized versions", bp.totals.localizedVersions], ["Images", bp.totals.images], [`Effort, ${bp.input.estimate} (days)`, fmtRange(bp.totals.days[bp.input.estimate])]].map(([k, v]) => (
              <div key={k as string} className="rounded-xl border border-line p-3"><div className="text-2xl font-bold text-ink">{v}</div><div className="text-xs text-cement">{k}</div></div>
            ))}
          </div>
          <H3 it={sub("summary", "brands")} />
          <Table widths={[11, 24, 12, 17, 20, 16]} head={["Brand", "Industry", "Model status", "Stack", "Site", "Locales"]} rows={bp.brands.map((b) => [<b key="n">{b.name}</b>, b.archetype.label + (b.archetype.example ? ` (like ${b.archetype.example})` : ""), <StatusBadge key="s" s={b.status} />, <code key="c">{b.stack}</code>, b.site.replace("https://", ""), bp.locales.join(", ")])} />
          <P>Locales: {bp.locales.map((l, i) => `${l} (${localeName(l)})${i === 0 ? ", master" : ""}`).join("; ")}.</P>
          <H3 it={sub("summary", "legend")} />
          <P><StatusBadge s="proven" /> runs in this demo today (SUMMIT, MAISON, VOLT, Launchpad). <StatusBadge s="proposed" /> designed on the proven model, not yet built. <StatusBadge s="manual" /> done in the Contentstack UI (no API). Effort figures are judgment ranges for one developer, shown for a demo and for a live delivery; they are not measurements.</P>
        </section>
      )}
      {show("architecture") && (
        <section>
          <H2 it={sec("architecture")} />
          <H3 it={sub("architecture", "diagram")} />
          <div className="sb-figure my-4 rounded-xl border border-line bg-white p-3"><ArchitectureDiagram bp={bp} /></div>
          <H3 it={sub("architecture", "components")} />
          <Table widths={[20, 12, 11, 33, 12, 12]} right={[4, 5]} head={["Component", "AXP area", "Status", "What", "Demo days", "Live days"]} rows={bp.components.map((c) => [<b key="n">{c.name}</b>, c.product, <StatusBadge key="s" s={c.status} />, c.detail, fmtRange(c.effort.demo), fmtRange(c.effort.live)])} />
          {bp.brands.some((b) => b.personalize) && (
            <>
              <H3 it={sub("architecture", "personalization")} />
              <Table widths={[13, 20, 32, 35]} head={["Brand", "Project", "Audiences", "Experience"]} rows={bp.brands.filter((b) => b.personalize).map((b) => [b.name, b.personalize!.project, b.personalize!.audiences.join(", "), `${b.personalize!.experience} (${b.personalize!.variants} variants of home_personalization)`])} />
            </>
          )}
          {f.agents && (
            <>
              <H3 it={sub("architecture", "agents")} />
              <Table widths={[16, 62, 22]} head={["Agent", "Tools", "Can it publish?"]} rows={[["Writer", "Create Entry on story (pinned stack and content type), Get Entries", "No"], ["Brand guardian", "Get Entry, Set Workflow Stage to Brand Check only; Brand Kit vault chunks (planned)", "No"], ["Localizer", "Localize Entry, Set Workflow Stage to Review only", "No"], ["Human approver", "Moves the entry to Approved; publishes through a release", "Yes (person only)"]]} />
              <P>Proven in the SUMMIT Expedition Studio: six agents ran for real; the Orchestrator is configured and not yet proven. The publishing rule is proposed (one workflow per stack on the plan).</P>
            </>
          )}
        </section>
      )}
      {show("model") && (
        <section>
          <H2 it={sec("model")} />
          <H3 it={sub("model", "diagram")} />
          <div className="sb-figure my-4 rounded-xl border border-line bg-white p-3"><ModelDiagram withPersonalize={f.personalize} withAgents={f.agents} /></div>
          <P>The six content types below are the model SUMMIT, MAISON and VOLT share (generated from <code>contentstack/brands/*/model</code>). Fields: type, <code>[]</code> multiple.</P>
          {catalog.contentTypes.map((c) => (
            <div key={c.uid} className="sb-keep">
              <H3 it={sub("model", ctId(c.uid))} />
              <Table small widths={[36, 64]} head={["Field", "Type"]} rows={c.fields.map((x) => [<code key="u">{x.uid}</code>, fieldType(x)])} />
            </div>
          ))}
          {f.personalize && <div className="sb-keep"><H3 it={sub("model", "home-personalization")} /><Table small widths={[36, 64]} head={["Field", "Type"]} rows={catalog.featureContentTypes.home_personalization.fields.map((x) => [<code key="u">{x.uid}</code>, x.type])} /></div>}
          {f.agents && <div className="sb-keep"><H3 it={sub("model", "editorial-brief")} /><Table small widths={[36, 64]} head={["Field", "Type"]} rows={catalog.featureContentTypes.editorial_brief.fields.map((x) => [<code key="u">{x.uid}</code>, x.type])} /></div>}
          <div className="sb-keep"><H3 it={sub("model", "global-fields")} />
          <Table small widths={[22, 78]} head={["Global field", "Fields"]} rows={catalog.globalFields.map((g) => [<code key="u">{g.uid}</code>, g.fields.map((x) => x.uid).join(", ")])} /></div>
          {bp.brands.map((b) => (
            <div key={b.stack} className="sb-keep">
              <H3 it={sub("model", `brand-${b.slug}`)}>{b.name}: brand attributes and taxonomies <StatusBadge s={b.status} /></H3>
              <Table small widths={[36, 64]} head={["Attribute", "Type"]} rows={b.attributes.map((a) => [<code key="u">{a.uid}</code>, a.type + (a.multiple ? " []" : "")])} />
              <Table small widths={[36, 64]} head={["Taxonomy", "Terms"]} rows={b.taxonomies.map((tx) => [<code key="u">{tx.uid}</code>, tx.terms.join(", ")])} />
            </div>
          ))}
        </section>
      )}
      {show("plan") && (
        <section>
          <H2 it={sec("plan")} />
          <H3 it={sub("plan", "content")} />
          <Table widths={contentWidths(bp)} right={contentRight(bp)} head={["Brand", ...Object.keys(bp.brands[0]?.entries ?? {}), "Total", "x locales"]} rows={bp.brands.map((b) => [b.name, ...Object.values(b.entries), b.entryCount, b.localizedVersions])} />
          <P>Sample copy: {bp.input.generation.model}, {bp.input.generation.effort} reasoning effort, about {Math.round(bp.totals.generationTokens / 1000)}k output tokens (estimate). Every generated entry is marked as AI-generated sample copy; prices and specifications come from the input, not from the model.</P>
          <H3 it={sub("plan", "effort")} />
          <P><b>Demo</b> is a working showcase for a client pitch, built with the kit: AI sample copy, the existing storefront apps adapted, trial limits, a smoke test and no real content migration. <b>Live</b> is production delivery: real content, reviewed translations, a custom storefront, governance, QA, accessibility, client UAT and go-live.</P>
          <Table widths={[50, 16, 17, 17]} right={[2, 3]} head={["Step", "Status", "Demo (days)", "Live (days)"]} rows={[...bp.components.map((c) => [c.name, <StatusBadge key="s" s={c.status} />, fmtRange(c.effort.demo), fmtRange(c.effort.live)]), [<b key="t">Total</b>, "", <b key="d">{fmtRange(bp.totals.days.demo)}</b>, <b key="l">{fmtRange(bp.totals.days.live)}</b>]]} />
          <P>Days are for one partner developer, as a low to high range. They are judgment ranges, not measurements: the demo column is anchored on how long this demo took to build with the kit, the live column on typical partner projects. Brands after the first reuse the storefront code; extra locales add review time per brand.</P>
        </section>
      )}
      {show("dryrun") && (
        <section>
          <H2 it={sec("dryrun")} />
          <P>{bp.calls.length} calls in {phases.length} phases, in order. Nothing is sent by the dry run. The real run will be a local script (not built yet) that refuses the four demo stacks and creates only <code>sb-</code> stacks.</P>
          {phases.map((ph) => (
            <div key={ph} className="sb-keep">
              <H3 it={sub("dryrun", phaseId(ph))} />
              <Table small widths={[11, 7, 33, 35, 14]} head={["Brand", "Method", "Endpoint", "Purpose", "Status"]} rows={bp.calls.filter((c) => c.phase === ph).map((c) => [c.brand ?? "all", <code key="m">{c.method}</code>, <code key="p" className="break-all">{c.path}</code>, c.purpose, <StatusBadge key="s" s={c.status} />])} />
            </div>
          ))}
        </section>
      )}
      {show("risks") && (
        <section>
          <H2 it={sec("risks")} />
          <H3 it={sub("risks", "limits")} />
          <Table widths={[65, 35]} head={["Plan limit (trial org, read 2026-11-21)", "Value"]} rows={[["Stacks", `${PLAN.stacks} (${PLAN.stacksUsed} used)`], ["Stack creation", `${PLAN.stackCreationPerMinute} per minute`], ["Content types per stack", PLAN.contentTypes], ["Locales per stack", PLAN.locales], ["Workflows per stack", PLAN.workflowsPerStack], ["Launch projects", `${PLAN.launchProjects} (used by the Launchpad)`]]} />
          <H3 it={sub("risks", "list")} />
          <ul className="my-2 list-disc pl-5 text-sm text-ink/80">{bp.risks.map((r) => <li key={r} className="my-1">{r}</li>)}</ul>
          {bp.errors.length > 0 && <div className="my-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"><b>Input problems:</b> {bp.errors.join(" ")}</div>}
          {generatedAt && <P>Generated {generatedAt} by the Launchpad EMEA Solution Builder. Model source: {catalog.generatedFrom}.</P>}
        </section>
      )}
    </article>
  );
}
