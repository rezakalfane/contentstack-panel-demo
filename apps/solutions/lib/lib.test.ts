import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { codeForSlug, intlLocale, languageName, localeSlugs } from "./locales.ts";
import { cssVars, themeFor, THEMES } from "./theme.ts";
import { bucket, hueOf, humanize, initials, money, specRows, uiStrings } from "./content.ts";
import { labelLanguages, specLabel } from "./labels.ts";
import { loadSites, parseEnvSites, scanDemo, scanLocal, toSite } from "./registry.ts";

test("language slugs are short unless two locales share the language", () => {
  assert.deepEqual(localeSlugs(["en-us", "fr-fr", "it-it"]), { "en-us": "en", "fr-fr": "fr", "it-it": "it" });
  assert.deepEqual(localeSlugs(["en-us", "en-gb", "fr-fr"]), { "en-us": "en-us", "en-gb": "en-gb", "fr-fr": "fr" });
  assert.equal(codeForSlug(["en-gb", "fr-fr"], "fr"), "fr-fr");
  assert.equal(codeForSlug(["en-gb", "fr-fr"], "xx"), undefined);
  assert.equal(intlLocale("fr-fr"), "fr-FR");
  assert.equal(languageName("fr-fr"), "Français");
  assert.equal(languageName("it-it"), "Italiano");
});

test("every industry has a theme and unknown ones fall back", () => {
  for (const k of ["fashion", "outdoor", "electronics", "beauty", "home", "food"]) assert.ok(THEMES[k], k);
  assert.equal(themeFor("electronics").dark, true);
  assert.ok(themeFor("something-new").vars["--bg"]);
  assert.match(cssVars(themeFor("fashion")), /--accent:#b08d57;.*--font-head:Georgia/);
});

test("content helpers: buckets, money, ui strings, humanized specs", () => {
  const data: any = { locales: { "fr-fr": { product: [{ slug: "a" }], site_settings: [{ ui_strings: { cart_label: "Panier" } }] } } };
  assert.equal(bucket(data, "fr-fr", "product").length, 1);
  assert.deepEqual(bucket(data, "it-it", "product"), []);
  assert.equal(uiStrings(data, "fr-fr").cart_label, "Panier");
  assert.deepEqual(uiStrings(data, "it-it"), {});
  assert.match(money(215, "EUR", "fr-fr")!, /215/);
  assert.equal(money(undefined, "EUR", "fr-fr"), null);
  assert.equal(humanize("garment_type"), "Garment type");
  assert.deepEqual(specRows({ garment_type: "knitwear", materials: ["Cashmere", "Silk"], season: "", empty: [] }).map((r) => [r.label, r.value]), [["Garment type", "knitwear"], ["Materials", "Cashmere, Silk"]]);
  const groups = specRows({ spec_groups: [{ title: "Memory", capacity: "64 GB", speed: 6400 }] });
  assert.deepEqual(groups.map((r) => [r.label, r.value]), [["Memory", "64 GB, 6400"]]);
  assert.equal(hueOf("The Ardent Knit"), hueOf("The Ardent Knit"));
  assert.equal(initials("The Ardent Knit"), "TA");
});

test("registry: validation of a record", () => {
  const ok = { stack: "sb-aurelle", apiKey: "blt1", locales: ["fr-fr", "en-us"], master: "en-us", brand: "Aurelle", industry: "fashion" };
  const s = toSite(ok, "tok")!;
  assert.equal(s.locales[0], "en-us", "master first");
  assert.equal(s.token, "tok");
  for (const bad of [null, {}, { ...ok, stack: "summit-experience" }, { ...ok, stack: "sb-" }, { ...ok, apiKey: "" }, { ...ok, locales: [] }]) assert.equal(toSite(bad as any), undefined);
  assert.equal(toSite({ ...ok, master: "de-de" })!.master, "fr-fr", "an unknown master falls back to the first language");
});

test("registry: STOREFRONT_SITES and a local scan, merged, secrets only where they belong", () => {
  assert.deepEqual(parseEnvSites("not json"), []);
  assert.deepEqual(parseEnvSites(undefined), []);
  assert.equal(parseEnvSites(JSON.stringify([{ stack: "sb-x", apiKey: "k", locales: ["en-us"], token: "t" }, { stack: "maison-experience", apiKey: "k", locales: ["en-us"] }])).length, 1);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sites-"));
  const run = path.join(root, "contentstack", "solution", "runs", "sb-aurelle");
  fs.mkdirSync(run, { recursive: true });
  fs.writeFileSync(path.join(run, "site.json"), JSON.stringify({ stack: "sb-aurelle", brand: "Aurelle", client: "A", industry: "fashion", apiKey: "bltA", environment: "preview", master: "en-us", locales: ["en-us", "fr-fr", "it-it"] }));
  assert.equal(scanLocal(root)[0].token, "", "no credentials file: listed without a token");
  fs.mkdirSync(path.join(root, "contentstack", ".credentials"), { recursive: true });
  fs.writeFileSync(path.join(root, "contentstack", ".credentials", "sb-aurelle.env"), "CONTENTSTACK_API_KEY=bltA\nCONTENTSTACK_DELIVERY_TOKEN=csTOKEN\nCONTENTSTACK_PREVIEW_TOKEN=csPREV\n");
  const [site] = scanLocal(root);
  assert.equal(site.token, "csTOKEN");
  assert.equal(site.previewToken, "csPREV");
  // a credentials file for a different key must not be paired with this site
  fs.writeFileSync(path.join(root, "contentstack", ".credentials", "sb-aurelle.env"), "CONTENTSTACK_API_KEY=bltOTHER\nCONTENTSTACK_DELIVERY_TOKEN=csWRONG\n");
  assert.equal(scanLocal(root).length, 0);
  fs.writeFileSync(path.join(root, "contentstack", ".credentials", "sb-aurelle.env"), "CONTENTSTACK_API_KEY=bltA\nCONTENTSTACK_DELIVERY_TOKEN=csTOKEN\n");
  const env = { STOREFRONT_REPO_ROOT: root, STOREFRONT_SITES: JSON.stringify([{ stack: "sb-aurelle", apiKey: "bltA", locales: ["en-us"], token: "csENV", brand: "From env" }]) };
  assert.equal(loadSites(env).length, 1, "same stack: the env entry replaces the local one");
  assert.equal(loadSites(env)[0].token, "csENV");
  fs.rmSync(root, { recursive: true });
});

test("spec labels are translated for known fields and fall back to the readable name", () => {
  assert.equal(specLabel("garment_type", "it-it"), "Tipo di capo");
  assert.equal(specLabel("materials", "fr-fr"), "Matières");
  assert.equal(specLabel("spec_groups:Memory", "fr-fr"), undefined);
  assert.equal(specLabel("garment_type", "ja-jp"), undefined, "an unlisted language falls back");
  for (const lang of labelLanguages()) assert.ok(specLabel("manufacturer", lang), lang);
  assert.deepEqual(specRows({ garment_type: "knitwear", season: "Autunno" }, "it-it").map((r) => r.label), ["Tipo di capo", "Stagione"]);
  assert.deepEqual(specRows({ garment_type: "knitwear", mystery_field: "x" }, "ja-jp").map((r) => r.label), ["Garment type", "Mystery field"]);
});

test("demo stacks are read-only extras: opt-in only, tokens from the brand apps, never through STOREFRONT_SITES", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "demo-"));
  const app = (dir: string, body: string) => { fs.mkdirSync(path.join(root, "apps", dir), { recursive: true }); fs.writeFileSync(path.join(root, "apps", dir, ".env.local"), body); };
  app("summit", "CONTENTSTACK_REGION=eu\nCONTENTSTACK_API_KEY=bltS\nCONTENTSTACK_DELIVERY_TOKEN=csS\nCONTENTSTACK_ENVIRONMENT=preview\n");
  app("maison", "CONTENTSTACK_REGION=eu\nCONTENTSTACK_API_KEY=bltM\nCONTENTSTACK_DELIVERY_TOKEN=\n");   // no token: skipped
  app("volt", "CONTENTSTACK_REGION=us\nCONTENTSTACK_API_KEY=bltV\nCONTENTSTACK_DELIVERY_TOKEN=csV\n");  // not the EU region: skipped
  const found = scanDemo(root);
  assert.deepEqual(found.map((s) => [s.stack, s.industry, s.demo]), [["summit-experience", "outdoor", true]]);
  assert.deepEqual(found[0].locales, ["en-us", "fr-fr", "de-de"]);
  assert.equal(loadSites({ STOREFRONT_REPO_ROOT: root }).length, 0, "off by default");
  assert.equal(loadSites({ STOREFRONT_REPO_ROOT: root, STOREFRONT_INCLUDE_DEMO: "true" }).length, 1);
  assert.equal(loadSites({ STOREFRONT_REPO_ROOT: root, STOREFRONT_INCLUDE_DEMO: "yes" }).length, 0, "only the exact value true switches it on");
  const viaEnv = JSON.stringify([{ stack: "summit-experience", apiKey: "bltS", locales: ["en-us"], token: "csS" }]);
  assert.equal(loadSites({ STOREFRONT_REPO_ROOT: root, STOREFRONT_SITES: viaEnv }).length, 0, "a host cannot add a demo stack through the variable");
  fs.rmSync(root, { recursive: true });
});

test("a host may carry only the three demo stacks, and only flagged demo", () => {
  const base = { apiKey: "bltK", token: "csT", locales: ["en-us"] };
  assert.equal(toSite({ ...base, stack: "volt-experience", demo: true })?.demo, true);
  assert.equal(toSite({ ...base, stack: "volt-experience" }), undefined);
  assert.equal(toSite({ ...base, stack: "other-experience", demo: true }), undefined);
  assert.equal(toSite({ ...base, stack: "sb-x" })?.demo, undefined);
});
