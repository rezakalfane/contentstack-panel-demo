// Document outline (numbers, ids, titles) shared by the report, the table of contents and the PDF page lookup.
import catalog from "./catalog.json" with { type: "json" };
import type { Blueprint } from "./blueprint.ts";

export type SectionId = "summary" | "architecture" | "model" | "plan" | "dryrun" | "risks";

export interface OutlineItem { id: string; num: string; title: string; children: OutlineItem[] }

/** Collects headings in render order so the table of contents, the numbers and the PDF bookmarks always agree. */
class Outline {
  items: OutlineItem[] = [];
  h2(id: string, title: string) { const it = { id, num: String(this.items.length + 1), title, children: [] }; this.items.push(it); return it; }
  h3(id: string, title: string) { const p = this.items[this.items.length - 1]; const it = { id: `${p.id}-${id}`, num: `${p.num}.${p.children.length + 1}`, title, children: [] }; p.children.push(it); return it; }
}
export const ctId = (u: string) => u.replace(/_/g, "-");
export const phaseId = (ph: string) => "phase-" + ph.split(" ")[0];

/** The document outline for a blueprint (same order as the rendered sections). */
export function buildOutline(bp: Blueprint, sections?: SectionId[]): OutlineItem[] {
  const show = (s: SectionId) => !sections || sections.includes(s);
  const f = bp.input.features;
  const o = new Outline();
  if (show("summary")) { o.h2("summary", "Executive summary"); o.h3("glance", "At a glance"); o.h3("figures", "Key figures"); o.h3("brands", "Brands and locales"); o.h3("legend", "How to read this document"); }
  if (show("architecture")) {
    o.h2("architecture", "Architecture"); o.h3("diagram", "Platform diagram"); o.h3("components", "Components");
    if (bp.brands.some((b) => b.personalize)) o.h3("personalization", "Personalization");
    if (f.agents) o.h3("agents", "Agents and governance");
  }
  if (show("model")) {
    o.h2("model", "Content model"); o.h3("diagram", "Model diagram");
    for (const c of catalog.contentTypes) o.h3(ctId(c.uid), `${c.name} (${c.uid})`);
    if (f.personalize) o.h3("home-personalization", "Home personalization (home_personalization)");
    if (f.agents) o.h3("editorial-brief", "Editorial brief (editorial_brief)");
    o.h3("global-fields", "Global fields");
    for (const b of bp.brands) o.h3(`brand-${b.slug}`, `${b.name}: brand attributes and taxonomies`);
  }
  if (show("plan")) { o.h2("plan", "Build plan"); o.h3("content", "Content to create"); o.h3("effort", "Effort"); }
  if (show("dryrun")) { o.h2("dryrun", "Dry run: the API calls a real run makes"); for (const ph of [...new Set(bp.calls.map((c) => c.phase))]) o.h3(phaseId(ph), ph.replace(/^\d+ /, "")); }
  if (show("risks")) { o.h2("risks", "Limits and risks"); o.h3("limits", "Plan limits"); o.h3("list", "Risks"); }
  return o.items;
}

