// AI-2 browser validation: contextual welcome, suggestions, route changes and conversation continuity.
// Same environment as assistant.browser.mjs (production build in fixtures mode + the test double).
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE);
const { BASE, FAKE, OUT, CHROMIUM } = process.env;
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const getLog = async () => (await fetch(`${FAKE}/__log`)).json();
const browser = await chromium.launch({ executablePath: CHROMIUM });

async function session(viewport) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  return { ctx, page, errors };
}
const openPanel = async (p) => { if (!(await p.locator("#assistant-panel").evaluate((e) => e.dataset.open === "true"))) await p.click("[data-assistant-trigger]"); await p.waitForSelector("[data-assistant-welcome], [data-assistant-message]"); };
const welcome = async (p) => ({
  title: await p.locator("[data-assistant-welcome-title]").innerText(),
  description: await p.locator("[data-assistant-welcome-description]").innerText(),
  label: (await p.locator("[data-assistant-context-label]").count()) ? await p.locator("[data-assistant-context-label]").innerText() : null,
  summary: (await p.locator("[data-assistant-context-summary]").count()) ? await p.locator("[data-assistant-context-summary]").innerText() : null,
  cta: (await p.locator("[data-assistant-cta]").count()) ? await p.locator("[data-assistant-cta]").innerText() : null,
  questions: await p.locator("[data-assistant-suggestions] button").allInnerTexts(),
});
const go = async (p, path) => { await p.goto(`${BASE}${path}`, { waitUntil: "networkidle" }); await openPanel(p); await p.waitForTimeout(250); };
const doneCount = (p, n) => p.waitForFunction((k) => document.querySelectorAll('[data-assistant-message][data-status="done"]').length >= k, n, { timeout: 25000 });

// ---------- contextual welcome per page and locale ----------
{
  const s = await session({ width: 1280, height: 800 }); const p = s.page;
  await go(p, "/en");
  let w = await welcome(p);
  check("home: page override of the welcome text", w.title === "Start with a question" && /content modeling to personalization and automation/.test(w.description), w.title);
  check("home: questions inherit the global defaults; no product label, no CTA", w.questions.length === 3 && w.questions[0] === "What is a content type in Contentstack?" && w.label === null && w.cta === null);
  await p.screenshot({ path: `${OUT}/ai2-01-home-en.png` });

  const expect = {
    "/en/products/personalize": { title: "Ask about Personalize", label: "Contentstack Personalize", q: ["How does Personalize select experiences?", "How are impressions tracked?", "How does Personalize integrate with Launch?"], desc: "Explore audiences, experiences, personalization and implementation patterns.", cta: "Get a Personalize overview" },
    "/en/products/automate": { title: "Ask about Automate", label: "Contentstack Automate", q: ["How do Automate workflows work?", "How can Automate react to webhooks?", "How should workflow errors be handled?"], cta: "Get an Automate overview" },
    "/en/products/visual-editor": { title: "Ask about Visual Editor", label: "Contentstack Visual Editor", q: ["How does Visual Editor work?", "What is required for live preview?", "How does Visual Editor interact with publishing?"], cta: "Get a Visual Editor overview" },
    "/fr/products/personalize": { title: "Posez une question sur Personalize", label: "Contentstack Personalize", q: ["Comment Personalize sélectionne-t-il les expériences ?", "Comment les impressions sont-elles suivies ?", "Comment Personalize s'intègre-t-il avec Launch ?"], cta: "Vue d'ensemble de Personalize" },
    "/fr/products/automate": { title: "Posez une question sur Automate", label: "Contentstack Automate", q: ["Comment fonctionnent les workflows Automate ?", "Comment Automate peut-il réagir aux webhooks ?", "Comment gérer les erreurs de workflow ?"] },
    "/de/products/visual-editor": { title: "Fragen zum Visual Editor", label: "Contentstack Visual Editor", q: ["Wie funktioniert der Visual Editor?", "Was wird für die Live-Vorschau benötigt?", "Wie hängt der Visual Editor mit der Veröffentlichung zusammen?"], cta: "Visual-Editor-Überblick" },
    "/de/products/automate": { title: "Fragen zu Automate", label: "Contentstack Automate", q: ["Wie funktionieren Automate-Workflows?", "Wie kann Automate auf Webhooks reagieren?", "Wie sollten Workflow-Fehler behandelt werden?"] },
    "/de/playbooks": { title: "Fragen zu Liefermustern", label: "Contentstack-Liefermuster", q: ["Wie funktionieren Multi-Market-Sites in Contentstack?", "Wie funktioniert der Lokalisierungs-Fallback?", "Wie helfen Taxonomien, Inhalte zu strukturieren?"] },
    "/fr": { title: "Commencez par une question", label: null, q: ["Qu'est-ce qu'un type de contenu dans Contentstack ?", "Comment fonctionnent les environnements et la publication ?", "Comment fonctionne Live Preview ?"] },
  };
  for (const [path, e] of Object.entries(expect)) {
    await go(p, path);
    w = await welcome(p);
    check(`welcome ${path}`, w.title === e.title && w.label === e.label && JSON.stringify(w.questions) === JSON.stringify(e.q) && (e.cta === undefined || w.cta === e.cta) && (e.desc === undefined || w.description === e.desc), `${w.title} | ${w.label} | ${w.questions.length} questions`);
  }
  await go(p, "/fr/products/automate"); await p.screenshot({ path: `${OUT}/ai2-02-automate-fr.png` });
  await go(p, "/de/products/automate"); await p.screenshot({ path: `${OUT}/ai2-03-automate-de.png` });
  await go(p, "/en/products/personalize"); await p.screenshot({ path: `${OUT}/ai2-04-personalize-en.png` });
  w = await welcome(p);
  check("personalize: context summary shown", /Real-time personalization/.test(w.summary ?? ""));
  check("a missing product page is a normal 404 and the assistant does not break", (await p.goto(`${BASE}/en/products/nope`)).status() === 404);
  check("console: no JavaScript errors (welcomes)", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// ---------- route changes with a live conversation ----------
{
  const s = await session({ width: 1280, height: 800 }); const p = s.page;
  await go(p, "/en/products/personalize");
  await p.locator("[data-assistant-cta]").click();
  await doneCount(p, 1);
  let lg = await getLog();
  check("CTA asks an overview question built from the page's context label", lg.asks.at(-1).question === "Give me an overview of Contentstack Personalize", JSON.stringify(lg.asks.at(-1).question));
  check("CTA question names the context, so no hint is added", !/Page context/.test(lg.asks.at(-1).question));
  const convA = lg.asks.at(-1).conversationId;
  const chipsBefore = await p.locator("[data-assistant-chips] button").allInnerTexts();
  check("chips: suggestions stay available inside a conversation", JSON.stringify(chipsBefore) === JSON.stringify(["How does Personalize select experiences?", "How are impressions tracked?", "How does Personalize integrate with Launch?"]));
  const sizes = async () => p.evaluate(() => ({ foot: document.querySelector("#assistant-panel form").getBoundingClientRect().height, scroller: document.querySelector("#assistant-panel [role=log]").getBoundingClientRect().height }));
  const idle = await sizes();
  await p.screenshot({ path: `${OUT}/ai2-05-conversation-personalize.png` });

  // client-side navigation to another product page
  await p.evaluate(() => window.next.router.push("/en/products/automate"));
  await p.waitForFunction(() => /Automate/.test(document.querySelector("[data-assistant-chips]")?.innerText ?? ""), null, { timeout: 15000 });
  check("route change: panel stays open", await p.locator("#assistant-panel").evaluate((e) => e.dataset.open === "true"));
  check("route change: earlier messages are untouched", (await p.locator("[data-assistant-message]").count()) === 1 && /Personalize/.test(await p.locator("[data-assistant-message]").first().innerText()));
  const chipsAfter = await p.locator("[data-assistant-chips] button").allInnerTexts();
  check("route change: suggestions refresh for the new page", JSON.stringify(chipsAfter) === JSON.stringify(["How do Automate workflows work?", "How can Automate react to webhooks?", "How should workflow errors be handled?"]), chipsAfter.join(" | "));
  const note = p.locator("[data-assistant-context]");
  await note.first().waitFor({ timeout: 3000 }).catch(() => {});
  check("route change: a visible marker separates the new page context from the earlier conversation", (await note.count()) === 1 && /Contentstack Automate/.test(await note.innerText()) && /Now viewing/i.test(await note.innerText()));
  const afterNav = await sizes();
  check("route change: no layout shift in the panel footer", Math.abs(afterNav.foot - idle.foot) < 1, `${idle.foot} -> ${afterNav.foot}`);
  await p.screenshot({ path: `${OUT}/ai2-06-after-navigation-automate.png` });

  // ask on the new page: same conversation, new page's hint
  await p.locator("[data-assistant-chips] button", { hasText: "How should workflow errors be handled?" }).click();
  await p.waitForFunction(() => document.querySelectorAll('[data-assistant-message][data-status="streaming"]').length === 1);
  const busy = await sizes();
  check("streaming: footer height unchanged while an answer is written (chips hidden, not removed)", Math.abs(busy.foot - idle.foot) < 1, `${idle.foot} -> ${busy.foot}`);
  await doneCount(p, 2);
  lg = await getLog();
  const last = lg.asks.at(-1);
  check("conversation: same conversation across the route change", last.conversationId === convA && lg.creates === 1);
  check("hint: the new page's CMS label and topics reach the question server-side", last.question === "How should workflow errors be handled?\n\n(Page context: Contentstack Automate; related topics: workflows, webhooks, error handling)", JSON.stringify(last.question));
  check("hint: collection and language are unchanged", last.collections.length === 1 && last.collections[0] === "contentstack-documentation" && last.language === "en");
  check("streaming and citations still work after navigation", (await p.locator('[data-assistant-message][data-status="done"] ol li').count()) >= 3);

  // back to home (no product label): another marker, chips follow
  await p.evaluate(() => window.next.router.push("/en"));
  await p.waitForFunction(() => /content type/i.test(document.querySelector("[data-assistant-chips]")?.innerText ?? ""), null, { timeout: 15000 });
  await p.waitForFunction(() => document.querySelectorAll("[data-assistant-context]").length >= 2, null, { timeout: 3000 }).catch(() => {});
  check("route change to a general page: marker names the general context", /Contentstack documentation/.test(await p.locator("[data-assistant-context]").last().innerText()));
  // locale switch keeps conversation
  await p.evaluate(() => window.next.router.push("/fr/products/automate"));
  await p.waitForFunction(() => /workflows Automate/i.test(document.querySelector("[data-assistant-chips]")?.innerText ?? ""), null, { timeout: 15000 });
  check("locale switch: conversation kept, chips in French", (await p.locator("[data-assistant-message]").count()) === 2);
  // full page load keeps the markers and the conversation
  await p.waitForFunction(() => document.querySelectorAll("[data-assistant-context]").length >= 3, null, { timeout: 3000 }).catch(() => {});
  await p.goto(`${BASE}/fr/products/automate?persona=new-dev`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-assistant-message]");
  check("full page load: transcript and markers restored", (await p.locator("[data-assistant-message]").count()) === 2 && (await p.locator("[data-assistant-context]").count()) >= 2);
  // the stored transcript in the browser has no hint text, no token
  check("browser storage holds no signed token or server-side hint", await p.evaluate(() => !/related topics|Page context|contextToken/.test(JSON.stringify({ ...sessionStorage, ...localStorage }))));
  check("console: no JavaScript errors (route changes)", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// ---------- mobile ----------
{
  const s = await session({ width: 390, height: 844 }); const p = s.page;
  await go(p, "/fr/products/visual-editor");
  const w = await welcome(p);
  check("mobile: contextual welcome in French", w.title === "Posez une question sur Visual Editor" && w.questions.length === 3 && w.label === "Contentstack Visual Editor" && w.cta === "Vue d'ensemble de Visual Editor", w.title);
  const b = await p.locator("#assistant-panel").boundingBox();
  check("mobile: the panel is still full-screen", Math.abs(b.width - 390) < 1 && Math.abs(b.height - 844) < 1);
  check("mobile: no horizontal overflow", await p.locator("#assistant-panel").evaluate((e) => e.scrollWidth <= e.clientWidth));
  await p.locator("[data-assistant-suggestions] button").nth(1).click();
  await doneCount(p, 1);
  const chips = await p.locator("[data-assistant-chips] button").count();
  check("mobile: chips available after an answer; scroll sideways, no wrapping", chips === 3 && await p.locator("[data-assistant-chips]").evaluate((e) => getComputedStyle(e).flexWrap === "nowrap"));
  await p.screenshot({ path: `${OUT}/ai2-07-mobile-fr.png` });
  check("console: no JavaScript errors (mobile)", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
fs.writeFileSync(`${OUT}/results-ai2.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
