// AI-2.5: product navigation, product page content and assistant continuity while navigating.
// Env: PLAYWRIGHT_CORE, CHROMIUM, BASE, OUT, MODE=fixtures|live, ASK=1 (real questions, local model; needs the knowledge service key via --env-file).
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE);
const { BASE, OUT, CHROMIUM, MODE = "fixtures", ASK } = process.env;
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const browser = await chromium.launch({ executablePath: CHROMIUM });
async function session(viewport) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  const page = await ctx.newPage(); const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  return { ctx, page, errors };
}
const goto = (p, path) => p.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const PRODUCTS = { en: ["Automate", "Personalize", "Visual Editor"], de: ["Automate", "Personalize", "Visual Editor"], fr: ["Automate", "Personalize", "Visual Editor"] };
const GROUP = { en: "Products", de: "Produkte", fr: "Produits" };
const SLUG = { Automate: "automate", Personalize: "personalize", "Visual Editor": "visual-editor" };
const hrefs = (links) => links.map((l) => new URL(l).pathname);

// ---------- desktop: Products menu, keyboard, active state, existing navigation ----------
{
  const s = await session({ width: 1280, height: 800 }); const p = s.page;
  for (const loc of ["en", "de", "fr"]) {
    await goto(p, `/${loc}`);
    const trigger = p.locator("[data-products-trigger]");
    check(`desktop ${loc}: Products group label is localized`, (await trigger.innerText()).trim() === GROUP[loc], await trigger.innerText());
    await trigger.click();
    const items = p.locator("[data-products-menu] a");
    const labels = await items.allInnerTexts();
    const links = await items.evaluateAll((a) => a.map((x) => x.href));
    check(`desktop ${loc}: three product links with localized URLs`, JSON.stringify(labels) === JSON.stringify(PRODUCTS[loc]) && JSON.stringify(hrefs(links)) === JSON.stringify(PRODUCTS[loc].map((n) => `/${loc}/products/${SLUG[n]}`)), hrefs(links).join(" "));
    await p.keyboard.press("Escape");
  }
  await goto(p, "/en");
  const trigger = p.locator("[data-products-trigger]");
  await trigger.focus(); await p.keyboard.press("Enter");
  check("keyboard: Enter opens the Products menu", await p.locator("[data-products-menu]").isVisible());
  await p.keyboard.press("Tab");
  check("keyboard: Tab moves into the first product link", await p.evaluate(() => document.activeElement?.closest("[data-products-menu]") !== null && document.activeElement?.tagName === "A"));
  await p.keyboard.press("Escape");
  check("keyboard: Escape closes the menu and returns focus to its button", !(await p.locator("[data-products-menu]").isVisible()) && await p.evaluate(() => document.activeElement?.hasAttribute("data-products-trigger")));
  await trigger.focus(); await p.keyboard.press("Space");
  check("keyboard: Space also opens it", await p.locator("[data-products-menu]").isVisible());
  await p.keyboard.press("Escape");

  // navigation Home -> Products -> Personalize
  await trigger.click(); await p.getByRole("link", { name: "Personalize", exact: true }).click(); await p.waitForURL(/\/en\/products\/personalize$/);
  await p.waitForSelector("[data-assistant-entry]");
  check("navigation: Home -> Products -> Personalize", p.url().endsWith("/en/products/personalize"));
  check("active state: Products button is marked active on a product page", (await p.locator("[data-products-trigger]").getAttribute("data-active")) === "true");
  await p.locator("[data-products-trigger]").click();
  check("active state: the current product link has aria-current=page", (await p.locator('[data-products-menu] a[aria-current="page"]').allInnerTexts()).join() === "Personalize");
  await p.keyboard.press("Escape");
  await p.screenshot({ path: `${OUT}/nav-${MODE}-01-personalize-en.png` });
  await goto(p, "/en/playbooks");
  check("no regression: Playbooks link still works and Products is not active there", p.url().endsWith("/en/playbooks") && (await p.locator("[data-products-trigger]").getAttribute("data-active")) === null);
  await goto(p, "/en");
  await p.locator("header nav").getByRole("link", { name: "Paths" }).click();
  await p.waitForTimeout(500);
  check("no regression: section link (#paths) still works", /\/en#paths$/.test(p.url()), p.url());
  check("desktop: no horizontal scroll", await noHScroll(p));
  check(`console: no errors (desktop nav, ${MODE})`, s.errors.length === 0, s.errors.slice(0, 3).join(" | "));
  await s.ctx.close();
}

// ---------- tablet and mobile menu ----------
for (const [name, vp] of [["tablet 768", { width: 768, height: 900 }], ["mobile 390", { width: 390, height: 844 }]]) {
  const s = await session(vp); const p = s.page; const mobile = vp.width < 1024; // the inline navigation appears from 1024px
  await goto(p, "/fr");
  check(`${name}: no horizontal scroll on the home page`, await noHScroll(p));
  if (mobile) {
    check(`${name}: menu button visible, inline navigation hidden`, (await p.locator("[data-mobile-menu-trigger]").isVisible()) && !(await p.locator("[data-products-trigger]").isVisible()));
    await p.locator("[data-mobile-menu-trigger]").click();
    const menu = p.locator("[data-mobile-menu]");
    check(`${name}: menu lists the main navigation and the Produits group`, (await menu.locator("a").count()) === 7 && /Produits/i.test(await menu.innerText()), (await menu.innerText()).replace(/\n/g, " | "));
    const links = hrefs(await menu.locator("a").evaluateAll((a) => a.map((x) => x.href)));
    check(`${name}: localized product URLs`, ["automate", "personalize", "visual-editor"].every((x) => links.includes(`/fr/products/${x}`)), links.join(" "));
    await p.screenshot({ path: `${OUT}/nav-${MODE}-02-mobile-menu-fr.png` });
    await p.keyboard.press("Escape");
    check(`${name}: Escape closes the menu`, !(await menu.isVisible()) && await p.evaluate(() => document.activeElement?.hasAttribute("data-mobile-menu-trigger")));
    await p.locator("[data-mobile-menu-trigger]").click();
    await menu.getByRole("link", { name: "Automate", exact: true }).click(); await p.waitForURL(/\/fr\/products\/automate$/);
    await p.waitForSelector("[data-assistant-entry]");
    check(`${name}: choosing a product navigates and closes the menu`, !(await menu.isVisible()));
    await p.locator("[data-mobile-menu-trigger]").click();
    check(`${name}: current product is aria-current`, (await menu.locator('a[aria-current="page"]').allInnerTexts()).join() === "Automate");
    await p.keyboard.press("Escape");
    check(`${name}: no horizontal scroll on a product page`, await noHScroll(p));
    await p.screenshot({ path: `${OUT}/nav-${MODE}-03-mobile-product-fr.png`, fullPage: true });
  } else {
    check(`${name}: Products menu works at tablet width`, await p.locator("[data-products-trigger]").isVisible());
    await p.screenshot({ path: `${OUT}/nav-${MODE}-04-tablet-fr.png` });
  }
  check(`console: no errors (${name}, ${MODE})`, s.errors.length === 0, s.errors.slice(0, 3).join(" | "));
  await s.ctx.close();
}

// ---------- product page content, all locales (fixtures mode shows the proposed content) ----------
if (MODE === "fixtures") {
  const H = { en: ["What it does", "Key capabilities (documented)", "Typical use cases (documented)", "How it fits in the Contentstack ecosystem", "Our recommendation (architecture advice, not product documentation)"],
    de: ["Was es leistet", "Zentrale Funktionen (dokumentiert)", "Typische Anwendungsfälle (dokumentiert)", "Einordnung im Contentstack-Ökosystem", "Unsere Empfehlung (Architekturrat, keine Produktdokumentation)"],
    fr: ["Ce que fait le produit", "Fonctionnalités clés (documenté)", "Cas d'usage typiques (documenté)", "Place dans l'écosystème Contentstack", "Notre recommandation (conseil d'architecture, pas de la documentation produit)"] };
  const s = await session({ width: 1280, height: 900 }); const p = s.page;
  for (const loc of ["en", "de", "fr"]) for (const slug of ["personalize", "automate", "visual-editor"]) {
    await goto(p, `/${loc}/products/${slug}`);
    const text = await p.locator("main").innerText();
    check(`content ${loc}/${slug}: all sections, sources and the recommendation label`, H[loc].every((h) => text.includes(h)) && /(Documented\.|Dokumentiert\.|Documenté\.)/.test(text) && (await p.locator("[data-assistant-entry]").count()) === 1);
  }
  await goto(p, "/en/products/personalize"); await p.screenshot({ path: `${OUT}/nav-fixtures-05-personalize-full-en.png`, fullPage: true });
  await goto(p, "/fr/products/automate"); await p.screenshot({ path: `${OUT}/nav-fixtures-06-automate-full-fr.png`, fullPage: true });
  await goto(p, "/de/products/visual-editor"); await p.screenshot({ path: `${OUT}/nav-fixtures-07-visual-editor-full-de.png`, fullPage: true });
  check(`console: no errors (content pages)`, s.errors.length === 0, s.errors.slice(0, 3).join(" | "));
  await s.ctx.close();
}

// ---------- assistant continuity while navigating (real local model) ----------
if (ASK) {
  const s = await session({ width: 1280, height: 800 }); const p = s.page;
  const done = (n) => p.waitForFunction((k) => document.querySelectorAll('[data-assistant-message][data-status="done"]').length >= k, n, { timeout: 300000 });
  await goto(p, "/en");
  await p.locator("[data-products-trigger]").click(); await p.getByRole("link", { name: "Personalize", exact: true }).click(); await p.waitForURL(/products\/personalize$/);
  await p.waitForSelector("[data-assistant-entry]");
  const entryTitle = await p.locator("#assistant-entry-title").innerText();
  check("assistant entry on the product page shows the published CMS title", entryTitle === "Ask about Personalize", entryTitle);
  await p.locator("[data-assistant-entry] button", { hasText: "How are impressions tracked?" }).click();
  await p.waitForSelector("#assistant-panel[data-open='true']");
  await done(1);
  const a1 = p.locator("[data-assistant-message]").last();
  check("answer 1 (Personalize page, in-page entry): streamed, with safe citation links", (await a1.locator("ol li a").count()) >= 1 && await a1.locator("ol li a").evaluateAll((a) => a.every((x) => x.target === "_blank" && /noopener/.test(x.rel) && x.href.startsWith("https://"))), `${await a1.locator("ol li").count()} sources`);
  // panel stays open; navigate through the Products menu (a real click on a Next link) to Automate
  await p.locator("[data-products-trigger]").click(); await p.getByRole("link", { name: "Automate", exact: true }).click(); await p.waitForURL(/products\/automate$/);
  await p.waitForFunction(() => /Automate/.test(document.querySelector("[data-assistant-chips]")?.innerText ?? ""), null, { timeout: 20000 });
  await p.locator("[data-assistant-context]").first().waitFor({ timeout: 4000 }).catch(() => {});
  check("Personalize -> Automate: panel still open, conversation kept, marker and Automate questions", (await p.locator("#assistant-panel").getAttribute("data-open")) === "true" && (await p.locator("[data-assistant-message]").count()) === 1 && (await p.locator("[data-assistant-context]").count()) === 1 && (await p.locator("[data-assistant-chips] button").first().innerText()) === "How do Automate workflows work?");
  await p.locator("[data-assistant-chips] button", { hasText: "How should workflow errors be handled?" }).click();
  await done(2);
  check("answer 2 (Automate): same conversation, citations", (await p.locator("[data-assistant-message]").count()) === 2 && (await p.locator("[data-assistant-message]").last().locator("ol li").count()) >= 1);
  await p.locator("[data-products-trigger]").click(); await p.getByRole("link", { name: "Visual Editor", exact: true }).click(); await p.waitForURL(/products\/visual-editor$/);
  await p.waitForFunction(() => /Visual Editor/.test(document.querySelector("[data-assistant-chips]")?.innerText ?? ""), null, { timeout: 20000 });
  await p.waitForFunction(() => document.querySelectorAll("[data-assistant-context]").length >= 2, null, { timeout: 4000 }).catch(() => {});
  check("Automate -> Visual Editor: conversation kept, second marker, Visual Editor questions", (await p.locator("[data-assistant-message]").count()) === 2 && (await p.locator("[data-assistant-context]").count()) === 2 && (await p.locator("[data-assistant-chips] button").first().innerText()) === "How does Visual Editor work?");
  await p.locator("[data-assistant-chips] button", { hasText: "What is required for live preview?" }).click();
  await done(3);
  check("answer 3 (Visual Editor): same conversation, citations", (await p.locator("[data-assistant-message]").count()) === 3 && (await p.locator("[data-assistant-message]").last().locator("ol li").count()) >= 1);
  await p.screenshot({ path: `${OUT}/nav-${MODE}-08-conversation-visual-editor.png` });
  // German, same session: locale switch through the language menu keeps the conversation
  await p.locator("header summary[aria-label='Language']").click(); await p.getByRole("link", { name: /Deutsch/ }).click(); await p.waitForURL(/\/de\/products\/visual-editor/);
  await p.waitForSelector("[data-assistant-message]");
  check("locale switch EN -> DE keeps the conversation and localizes the Products menu", (await p.locator("[data-assistant-message]").count()) === 3 && (await p.locator("[data-products-trigger]").innerText()).trim() === "Produkte");
  check(`console: no errors during the conversation (${MODE})`, s.errors.length === 0, s.errors.slice(0, 3).join(" | "));
  await s.ctx.close();
}
await browser.close();
const failed = results.filter((r) => !r.ok);
fs.writeFileSync(`${OUT}/results-nav-${MODE}.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
