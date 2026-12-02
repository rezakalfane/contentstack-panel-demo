// AI-2 live validation: Launchpad in live Contentstack mode (published configuration), real knowledge service, local model.
// Env: PLAYWRIGHT_CORE, CHROMIUM, BASE, OUT; run with `node --env-file=.env.local` so the (unprinted) service key can read back the stored question.
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE);
const { BASE, OUT, CHROMIUM } = process.env;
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
const open = async (p) => { if (!(await p.locator("#assistant-panel").evaluate((e) => e.dataset.open === "true"))) await p.click("[data-assistant-trigger]"); await p.waitForSelector("[data-assistant-welcome], [data-assistant-message]"); };
const go = async (p, path) => { await p.goto(`${BASE}${path}`, { waitUntil: "networkidle" }); await open(p); await p.waitForTimeout(300); };
const welcome = async (p) => ({
  title: await p.locator("[data-assistant-welcome-title]").innerText(),
  label: (await p.locator("[data-assistant-context-label]").count()) ? await p.locator("[data-assistant-context-label]").innerText() : null,
  cta: (await p.locator("[data-assistant-cta]").count()) ? await p.locator("[data-assistant-cta]").innerText() : null,
  questions: await p.locator("[data-assistant-suggestions] button").allInnerTexts(),
});
const done = (p, n) => p.waitForFunction((k) => document.querySelectorAll('[data-assistant-message][data-status="done"]').length >= k, n, { timeout: 300000 });

const EXPECT = {
  "/en": { title: "Start with a question", label: null, q0: "What is a content type in Contentstack?" },
  "/fr": { title: "Commencez par une question", label: null, q0: "Qu'est-ce qu'un type de contenu dans Contentstack ?" },
  "/de": { title: "Starten Sie mit einer Frage", label: null, q0: "Was ist ein Content-Typ in Contentstack?" },
  "/en/playbooks": { title: "Ask about delivery patterns", label: "Contentstack delivery patterns", q0: "How do multi-market sites work in Contentstack?" },
  "/fr/playbooks": { title: "Posez une question sur les modèles de livraison", label: "Modèles de livraison Contentstack", q0: "Comment fonctionnent les sites multi-marchés dans Contentstack ?" },
  "/de/playbooks": { title: "Fragen zu Liefermustern", label: "Contentstack-Liefermuster", q0: "Wie funktionieren Multi-Market-Sites in Contentstack?" },
  "/en/products/personalize": { title: "Ask about Personalize", label: "Contentstack Personalize", cta: "Get a Personalize overview", q0: "How does Personalize select experiences?" },
  "/fr/products/personalize": { title: "Posez une question sur Personalize", label: "Contentstack Personalize", cta: "Vue d'ensemble de Personalize", q0: "Comment Personalize sélectionne-t-il les expériences ?" },
  "/de/products/personalize": { title: "Fragen zu Personalize", label: "Contentstack Personalize", cta: "Personalize-Überblick", q0: "Wie wählt Personalize Experiences aus?" },
  "/en/products/automate": { title: "Ask about Automate", label: "Contentstack Automate", cta: "Get an Automate overview", q0: "How do Automate workflows work?" },
  "/fr/products/automate": { title: "Posez une question sur Automate", label: "Contentstack Automate", cta: "Vue d'ensemble d'Automate", q0: "Comment fonctionnent les workflows Automate ?" },
  "/de/products/automate": { title: "Fragen zu Automate", label: "Contentstack Automate", cta: "Automate-Überblick", q0: "Wie funktionieren Automate-Workflows?" },
  "/en/products/visual-editor": { title: "Ask about Visual Editor", label: "Contentstack Visual Editor", cta: "Get a Visual Editor overview", q0: "How does Visual Editor work?" },
  "/fr/products/visual-editor": { title: "Posez une question sur Visual Editor", label: "Contentstack Visual Editor", cta: "Vue d'ensemble de Visual Editor", q0: "Comment fonctionne Visual Editor ?" },
  "/de/products/visual-editor": { title: "Fragen zum Visual Editor", label: "Contentstack Visual Editor", cta: "Visual-Editor-Überblick", q0: "Wie funktioniert der Visual Editor?" },
};

// ---------- 1. published configuration reaches the panel: every route x locale, desktop ----------
{
  const s = await session({ width: 1280, height: 800 }); const p = s.page;
  for (const [path, e] of Object.entries(EXPECT)) {
    await go(p, path); const w = await welcome(p);
    check(`live welcome ${path}`, w.title === e.title && w.label === e.label && (e.cta === undefined || w.cta === e.cta) && w.questions.length === 3 && w.questions[0] === e.q0, `${w.title} | ${w.label} | ${w.questions.length} q`);
  }
  await go(p, "/en/products/automate"); await p.screenshot({ path: `${OUT}/live-01-automate-en.png` });
  await go(p, "/fr/products/personalize"); await p.screenshot({ path: `${OUT}/live-02-personalize-fr.png` });
  check("live: no console errors while loading all routes", s.errors.length === 0, s.errors.slice(0, 3).join(" | "));
  await s.ctx.close();
}

// ---------- 2. real conversation (local model): streaming, citations, navigation, hint ----------
{
  const s = await session({ width: 1280, height: 800 }); const p = s.page;
  await go(p, "/en/products/personalize");
  await p.locator("[data-assistant-cta]").click();
  await p.waitForSelector('[data-assistant-message][data-status="streaming"]', { timeout: 20000 });
  const lens = []; let sawProgress = false;
  for (let i = 0; i < 400; i++) {
    const m = p.locator("[data-assistant-message]").last();
    if ((await m.getAttribute("data-status")) !== "streaming") break;
    const t = await m.innerText(); lens.push(t.length); if (/passages found|Searching/.test(t)) sawProgress = true;
    await p.waitForTimeout(400);
  }
  await done(p, 1);
  const distinct = new Set(lens).size;
  check("live streaming: retrieval progress shown before text", sawProgress);
  check("live streaming: answer text grows progressively (local model)", distinct >= 4, `${distinct} distinct sizes over ${lens.length} samples`);
  const first = p.locator("[data-assistant-message]").last();
  const cites = await first.locator("ol li").count();
  const links = await first.locator("ol li a").evaluateAll((a) => a.map((x) => ({ h: x.href, t: x.target, r: x.rel })));
  check("live citations: shown with safe contentstack.com links", cites >= 1 && links.length >= 1 && links.every((l) => l.t === "_blank" && /noopener/.test(l.r) && /^https:\/\/([a-z0-9-]+\.)*contentstack\.com\//.test(l.h)), `${cites} sources, ${links.length} links, e.g. ${links[0]?.h}`);
  await p.screenshot({ path: `${OUT}/live-03-answer-personalize.png` });

  await p.evaluate(() => window.next.router.push("/en/products/automate"));
  await p.waitForFunction(() => /Automate/.test(document.querySelector("[data-assistant-chips]")?.innerText ?? ""), null, { timeout: 20000 });
  await p.locator("[data-assistant-context]").first().waitFor({ timeout: 4000 }).catch(() => {});
  check("live navigation: conversation kept, marker added, chips from the published Automate configuration",
    (await p.locator("[data-assistant-message]").count()) === 1 && (await p.locator("[data-assistant-context]").count()) === 1 &&
    (await p.locator("[data-assistant-chips] button").allInnerTexts()).join("|") === "How do Automate workflows work?|How can Automate react to webhooks?|How should workflow errors be handled?");
  await p.locator("[data-assistant-chips] button", { hasText: "How should workflow errors be handled?" }).click();
  await done(p, 2);
  check("live: second answer in the same conversation, with citations", (await p.locator("[data-assistant-message]").count()) === 2 && (await p.locator('[data-assistant-message]').last().locator("ol li").count()) >= 1);
  await p.screenshot({ path: `${OUT}/live-04-after-navigation-automate.png` });

  // The stored question in the real knowledge service shows the hint built from the published CMS fields.
  const cookies = await p.context().cookies(`${BASE}/api/assistant`); // the cookie is scoped to the adapter path
  const conv = cookies.find((c) => c.name === "lp_ai_conv")?.value.split(".")[0];
  const r = await fetch(`${process.env.KNOWLEDGE_API_URL}/v1/conversations/${conv}`, { headers: { authorization: `Bearer ${process.env.KNOWLEDGE_API_KEY}` } });
  const j = await r.json();
  const users = (j.messages ?? []).filter((m) => m.role === "user").map((m) => m.content);
  check("live: published CMS label and topics reach the retrieval step (stored question in the knowledge service)", users.length === 2 && users[1] === "How should workflow errors be handled?\n\n(Page context: Contentstack Automate; related topics: workflows, webhooks, error handling)", JSON.stringify(users[1]?.slice(-95)));
  check("live: the overview CTA question names the context, so no hint was added", users[0] === "Give me an overview of Contentstack Personalize", JSON.stringify(users[0]));
  check("live: no console errors during the conversation", s.errors.length === 0, s.errors.slice(0, 3).join(" | "));
  await s.ctx.close();
}

// ---------- 3. mobile + French, real answer ----------
{
  const s = await session({ width: 390, height: 844 }); const p = s.page;
  await go(p, "/fr/products/visual-editor");
  const w = await welcome(p);
  const b = await p.locator("#assistant-panel").boundingBox();
  check("live mobile: French welcome from published CMS, full-screen panel", w.title === "Posez une question sur Visual Editor" && w.label === "Contentstack Visual Editor" && Math.abs(b.width - 390) < 1 && Math.abs(b.height - 844) < 1);
  await p.locator("[data-assistant-suggestions] button").nth(1).click();
  await done(p, 1);
  const m = p.locator("[data-assistant-message]").last();
  check("live mobile: real French answer with citations, no horizontal overflow", (await m.locator("ol li").count()) >= 1 && await p.locator("#assistant-panel").evaluate((e) => e.scrollWidth <= e.clientWidth));
  await p.screenshot({ path: `${OUT}/live-05-mobile-fr.png` });
  // German, mobile, second locale for the same kind of page
  await go(p, "/de/products/automate");
  const fresh = p.getByRole("button", { name: /Neue Unterhaltung/ }); // the French conversation is restored on this page: start clean to read the welcome
  if (await fresh.isEnabled()) await fresh.click();
  await p.waitForSelector("[data-assistant-welcome]");
  const wd = await welcome(p);
  check("live mobile: German welcome and questions", wd.title === "Fragen zu Automate" && wd.questions[0] === "Wie funktionieren Automate-Workflows?");
  check("live mobile: no console errors", s.errors.length === 0, s.errors.slice(0, 3).join(" | "));
  await s.ctx.close();
}
await browser.close();
const failed = results.filter((r) => !r.ok);
fs.writeFileSync(`${OUT}/results-live.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
