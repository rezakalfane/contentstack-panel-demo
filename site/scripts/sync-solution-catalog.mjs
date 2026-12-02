#!/usr/bin/env node
// Build site/lib/solution-builder/catalog.json from the REAL content models in contentstack/ (read-only).
// The JSON is committed so hosted builds (Launch, Vercel) do not need the parent repo.
//   node site/scripts/sync-solution-catalog.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const CS = path.join(ROOT, "contentstack");
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const unwrap = (d) => d.content_type ?? d.global_field ?? d.taxonomy ?? d;

function field(f) {
  const out = { uid: f.uid, name: f.display_name ?? f.uid, type: f.data_type };
  if (f.mandatory) out.mandatory = true;
  if (f.multiple) out.multiple = true;
  if (f.non_localizable) out.nonLocalizable = true;
  if (f.data_type === "global_field") out.ref = f.reference_to;
  if (f.data_type === "reference") out.ref = [].concat(f.reference_to);
  if (f.data_type === "taxonomy") out.ref = (f.taxonomies ?? []).map((t) => t.taxonomy_uid);
  if (f.data_type === "blocks") out.blocks = (f.blocks ?? []).map((b) => ({ uid: b.uid, name: b.title ?? b.uid, fields: (b.schema ?? []).map(field) }));
  if (f.data_type === "group") out.fields = (f.schema ?? []).map(field);
  return out;
}
const ct = (p) => { const c = unwrap(read(p)); return { uid: c.uid, name: c.title ?? c.uid, singleton: c.options?.singleton ?? false, fields: c.schema.map(field) }; };
const gf = (p) => { const g = unwrap(read(p)); return { uid: g.uid, name: g.title ?? g.uid, fields: g.schema.map(field) }; };
function tax(p) {
  const d = read(p); const t = d.taxonomy ?? d;
  const terms = (d.terms ?? t.terms ?? []).map((x) => ({ uid: x.uid, name: x.name, parent: x.parent_uid ?? null }));
  return { uid: t.uid, name: t.name ?? t.uid, terms };
}
const files = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => path.join(dir, f)) : []);

// Shared commerce-editorial model: identical in SUMMIT, MAISON and VOLT (checked below).
const brands = {};
for (const b of ["summit", "maison", "volt"]) {
  const m = path.join(CS, "brands", b, "model");
  brands[b] = {
    manifest: read(path.join(m, "manifest.json")),
    contentTypes: files(path.join(m, "content_types")).map(ct),
    brandAttributes: gf(path.join(m, "global_fields", "brand_attributes.json")),
    // Taxonomies named in the manifest; the model/ copy wins over the older brands/<b>/taxonomies copy.
    taxonomies: (() => {
      const man = read(path.join(m, "manifest.json")).taxonomies;
      const seen = new Map();
      for (const p of [...files(path.join(m, "taxonomies")), ...files(path.join(CS, "brands", b, "taxonomies"))]) {
        const t = tax(p);
        if (man.includes(t.uid) && !seen.has(t.uid)) seen.set(t.uid, t);
      }
      return man.filter((u) => seen.has(u)).map((u) => seen.get(u));
    })(),
  };
}
const sig = (b) => JSON.stringify(brands[b].contentTypes.map((c) => [c.uid, c.fields.map((f) => f.uid)]));
const shared = ["maison", "volt"].every((b) => sig(b) === sig("summit"));
if (!shared) throw new Error("The brand content types differ: the catalog assumes one shared model");

const globalFields = [
  ...files(path.join(CS, "shared", "global_fields")).map(gf),
  ...["seo", "cta"].map((u) => gf(path.join(CS, "model", "global_fields", `${u}.json`))),
];
const out = {
  generatedFrom: "contentstack/brands/*/model, contentstack/shared/global_fields, contentstack/model/global_fields (seo, cta)",
  contentTypes: brands.summit.contentTypes,
  createOrder: brands.summit.manifest.create_order,
  globalFields,
  brands: Object.fromEntries(Object.entries(brands).map(([k, v]) => [k, { brandAttributes: v.brandAttributes, taxonomies: v.taxonomies, taxonomyUids: v.manifest.taxonomies }])),
};
// Optional content types added by feature scripts (copied field lists; source named for each).
out.featureContentTypes = {
  home_personalization: {
    uid: "home_personalization", name: "Home personalization", singleton: true, feature: "personalize",
    source: "contentstack/personalize/brands.py (step_model)",
    fields: [["title", "text"], ["audience", "text"], ["hero_image", "file"], ["alt", "text"], ["eyebrow", "text"], ["headline", "text"], ["description", "text"], ["cta_label", "text"], ["cta_url", "text"], ["featured_products", "reference"]].map(([uid, type]) => ({ uid, name: uid, type })),
  },
  editorial_brief: {
    uid: "editorial_brief", name: "Editorial brief", singleton: false, feature: "agents",
    source: "contentstack/studio/provision_studio.py (SCHEMA)",
    fields: [["title", "text"], ["slug", "text"], ["region", "text"], ["season", "select"], ["audience", "text"], ["theme", "text"], ["editorial_instructions", "text"], ["requested_locales", "select"], ["status", "select"], ["agent_run", "text"], ["research_notes", "text"], ["conservation_review", "text"], ["generated_story", "reference"]].map(([uid, type]) => ({ uid, name: uid, type })),
  },
};
const dest = path.join(ROOT, "site", "lib", "solution-builder", "catalog.json");
fs.writeFileSync(dest, JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${path.relative(ROOT, dest)}: ${out.contentTypes.length} content types, ${out.globalFields.length} global fields, brands ${Object.keys(out.brands).join(", ")}`);
for (const [k, v] of Object.entries(out.brands)) console.log(`  ${k}: ${v.brandAttributes.fields.length} brand attributes, taxonomies ${v.taxonomies.map((t) => `${t.uid}(${t.terms.length})`).join(" ")} manifest ${v.taxonomyUids.join(",")}`);
