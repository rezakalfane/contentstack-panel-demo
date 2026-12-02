/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { t } from "../../lib/i18n.ts";
import { localHref, LOCALES } from "../../lib/locales.ts";
import { isActivePath, toNavItems, toProductLinks } from "../../lib/nav.ts";
import { merge } from "../../lib/content/merge.ts";

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const pages = JSON.parse(readFileSync(root("contentstack/fixtures/page.json"), "utf8")) as Array<{ key: string; fields: any; locales: Record<string, any> }>;
const manifest = readFileSync(root("Contentstack_RAG_Corpus_Kit/output/manifest.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { title: string; source_url: string });
const CODE = { en: "en-us", de: "de-de", fr: "fr-fr" } as const;
const PRODUCTS = ["product-personalize", "product-automate", "product-visual-editor"];
const comps = (key: string, l: "en" | "de" | "fr"): any[] => {
  const e = pages.find((p) => p.key === key)!;
  return (l === "en" ? e.fields : (merge(e.fields, e.locales[CODE[l]]) as any)).components;
};

describe("product navigation", () => {
  const cms = [
    { title: "Personalize", url: "/products/personalize" }, { title: "Visual Editor", url: "/products/visual-editor" }, { title: "Automate", url: "/products/automate" },
    { title: "Home", url: "/" }, { title: "Playbooks", url: "/playbooks" }, { title: "Nested", url: "/products/a/b" }, { title: "", url: "/products/untitled" }, { title: "Odd", url: "/products/Upper Case" }, { url: "/products/no-title" },
  ];
  test("only /products/<slug> pages with a title, sorted by title: no entry ids anywhere", () => {
    const l = toProductLinks(cms, "en");
    assert.deepEqual(l.map((x) => x.title), ["Automate", "Personalize", "Visual Editor"]);
    assert.ok(!JSON.stringify(l).match(/blt[0-9a-f]{10,}/));
  });
  test("localized URLs and labels for EN, FR and DE", () => {
    for (const loc of LOCALES) {
      const items = toNavItems(loc, toProductLinks(cms, loc));
      assert.deepEqual(items.map((i) => i.href), [`/${loc}/products/automate`, `/${loc}/products/personalize`, `/${loc}/products/visual-editor`]);
    }
    assert.equal(localHref("fr", "/products/automate"), "/fr/products/automate");
  });
  test("no products yet: an empty list, not a failure", () => assert.deepEqual(toProductLinks([], "en"), []));
  test("active state", () => {
    assert.equal(isActivePath("/en/products/automate", "/en/products/automate"), true);
    assert.equal(isActivePath("/en/products/automate/", "/en/products/automate"), true);
    assert.equal(isActivePath("/en/products/automate?x=1", "/en/products/automate"), true);
    assert.equal(isActivePath("/en/products/automate", "/en/products/personalize"), false);
    assert.equal(isActivePath("/fr/products/automate", "/en/products/automate"), false);
    assert.equal(isActivePath("/en", "/en#paths"), false);
    assert.equal(isActivePath("/en", "/en"), true);
  });
  test("the interface strings exist in every locale and are translated", () => {
    const keys = (l: "en" | "de" | "fr") => Object.keys(t(l)).sort();
    assert.deepEqual(keys("de"), keys("en"));
    assert.deepEqual(keys("fr"), keys("en"));
    for (const k of ["products", "menu", "mainNavigation"] as const) for (const l of ["de", "fr"] as const) assert.ok(t(l)[k]);
    assert.deepEqual([t("en").products, t("de").products, t("fr").products], ["Products", "Produkte", "Produits"]);
    assert.notEqual(t("de").mainNavigation, t("en").mainNavigation);
    assert.notEqual(t("fr").mainNavigation, t("en").mainNavigation);
  });
});

describe("product page content", () => {
  const SHAPE = ["hero", "text", "feature_grid", "feature_grid", "text", "text", "text", "cta_banner"];
  test("every product page has the same structure in EN, FR and DE", () => {
    for (const k of PRODUCTS) for (const l of ["en", "de", "fr"] as const) assert.deepEqual(comps(k, l).map((b) => Object.keys(b)[0]), SHAPE, `${k}/${l}`);
  });
  test("each page explains what it does, capabilities, use cases, ecosystem fit, an integration pattern and a recommendation", () => {
    for (const k of PRODUCTS) {
      const c = comps(k, "en");
      assert.equal(c[1].text.heading, "What it does");
      assert.equal(c[2].feature_grid.items.length, 4);
      assert.equal(c[3].feature_grid.items.length, 3);
      assert.match(c[4].text.heading, /ecosystem/);
      assert.match(c[5].text.heading, /\(documented/);
      assert.match(c[6].text.heading, /not product documentation/);
    }
  });
  test("documented sections cite their sources; the recommendation is labelled and cites none", () => {
    for (const k of PRODUCTS) for (const l of ["en", "de", "fr"] as const) {
      const c = comps(k, l);
      for (const i of [1, 4, 5]) assert.match(c[i].text.body, /\*\*(Documented\.|Dokumentiert\.|Documenté\.)\*\* (Sources:|Quellen:|Sources :) /, `${k}/${l}/${i}`);
      assert.doesNotMatch(c[6].text.body, /\*\*(Documented|Dokumentiert|Documenté)/);
      assert.match(c[6].text.heading, /not product documentation|keine Produktdokumentation|pas de la documentation produit/);
    }
  });
  test("every cited source is a real page of the documentation corpus", () => {
    const titles = manifest.map((m) => m.title.replace(/\s*\|.*$/, "").trim().toLowerCase());
    const blog = manifest.some((m) => m.source_url.includes("choosing-a-personalize-architecture"));
    for (const k of PRODUCTS) {
      const body = comps(k, "en").filter((b) => b.text && /Documented\./.test(b.text.body)).map((b) => b.text.body as string);
      for (const b of body) {
        const list = b.split("**Documented.** Sources: ")[1]!.replace(/\.$/, "").split(/, (?=[A-Z])/);
        for (const s of list) {
          const name = s.trim().toLowerCase();
          const ok = titles.some((x) => x === name || x.startsWith(name)) || (name.startsWith("contentstack developer blog") && blog);
          assert.ok(ok, `${k}: source "${s}" is not in the corpus`);
        }
      }
    }
  });
  test("FR and DE are translated, not copied", () => {
    for (const k of PRODUCTS) for (const i of [1, 2, 3, 4, 5, 6]) for (const l of ["de", "fr"] as const) {
      const en = JSON.stringify(Object.values(comps(k, "en")[i])[0]), x = JSON.stringify(Object.values(comps(k, l)[i])[0]);
      assert.notEqual(x, en, `${k}/${l}/${i}`);
    }
  });
  test("no empty strings, and links to the documentation are https contentstack.com pages", () => {
    const walk = (v: any, path: string) => { if (typeof v === "string") assert.ok(v.trim().length > 0, path); else if (v && typeof v === "object") for (const [a, b] of Object.entries(v)) walk(b, `${path}.${a}`); };
    for (const k of PRODUCTS) for (const l of ["en", "de", "fr"] as const) {
      walk(comps(k, l), `${k}/${l}`);
      assert.match(comps(k, l).at(-1).cta_banner.cta.href, /^https:\/\/www\.contentstack\.com\/docs\//);
    }
  });
  test("product pages keep their assistant configuration (this change touches components only)", () => {
    for (const k of PRODUCTS) {
      const e = pages.find((p) => p.key === k)!;
      assert.ok(e.fields.assistant.welcome_title && e.fields.assistant.suggested_questions.length === 3 && e.fields.assistant.documentation_topics.length === 3);
    }
  });
});

describe("language and persona switchers follow the current page", () => {
  test("subpathOf", async () => {
    const { subpathOf } = await import("../../lib/nav.ts");
    assert.equal(subpathOf("/en"), "");
    assert.equal(subpathOf("/fr/products/automate"), "/products/automate");
    assert.equal(subpathOf("/de/playbooks/"), "/playbooks");
    assert.equal(subpathOf("/en/products/visual-editor?x=1"), "/products/visual-editor");
    assert.equal(subpathOf("/english"), "/english"); // only a real locale segment is removed
  });
});
