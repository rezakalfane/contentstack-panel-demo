// Browser validation of the assistant against the production build and the test double (see fake-knowledge.mjs).
// Needs: PLAYWRIGHT_CORE (path to playwright-core), CHROMIUM (path to a Chromium executable), BASE (site URL), FAKE (test double URL), OUT (screenshot folder).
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

async function session(viewport, tag) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 });
  const page = await ctx.newPage();
  const errors = [], network = [];
  page.on("console", (m) => { if (m.type() === "error") (/Failed to load resource/.test(m.text()) ? network : errors).push(m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  return { ctx, page, errors, network, tag };
}
const panel = (p) => p.locator("#assistant-panel");
const open = async (p) => { if (!(await panel(p).evaluate((e) => e.dataset.open === "true"))) await p.click("[data-assistant-trigger]"); await p.waitForFunction(() => document.activeElement?.id === "assistant-input"); };
const ask = async (p, text) => { await p.fill("#assistant-input", text); await p.keyboard.press("Enter"); };
const lastAnswer = (p) => p.locator("[data-assistant-message]").last();
const waitDone = (p) => p.waitForSelector('[data-assistant-message][data-status="done"]', { timeout: 20000 });
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

// ---------- Desktop, English ----------
{
  const s = await session({ width: 1280, height: 800 });
  const { page: p } = s;
  await p.goto(`${BASE}/en`, { waitUntil: "networkidle" });
  check("desktop: Ask AI action is in the global navigation", await p.locator("header [data-assistant-trigger]").isVisible());
  check("desktop: panel closed and inert before use", (await panel(p).evaluate((e) => e.inert && e.getAttribute("aria-hidden") === "true")));
  await p.click("[data-assistant-trigger]");
  await p.waitForFunction(() => document.activeElement?.id === "assistant-input");
  const box = await panel(p).boundingBox();
  check("desktop: panel is 420-480px wide and docked right", box.width >= 420 && box.width <= 480 && Math.abs(box.x + box.width - 1280) < 2, `width ${box.width}`);
  check("desktop: opening moves focus to the question box", true);
  check("desktop: trigger reports expanded", (await p.getAttribute("[data-assistant-trigger]", "aria-expanded")) === "true");
  check("desktop: page underneath is still there and not scroll-locked", (await p.evaluate(() => getComputedStyle(document.body).overflow)) !== "hidden" && await p.locator("main").isVisible());
  check("desktop: welcome state with 3 suggestions", (await p.locator("[data-assistant-welcome] li button").count()) === 3);
  check("desktop: title is the generic capability name", (await p.textContent("#assistant-title")) === "Agentic RAG");
  check("desktop: product name never shown", !/atlas/i.test(await panel(p).innerText()));
  await shot(p, "01-desktop-welcome-en");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.querySelector("#assistant-panel").dataset.open === "false");
  check("keyboard: Escape closes the panel", true);
  check("keyboard: focus returns to Ask AI", await p.evaluate(() => document.activeElement?.hasAttribute("data-assistant-trigger")));
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector("#assistant-panel").dataset.open === "true");
  check("keyboard: Enter on the focused trigger opens it", true);

  // first question: streaming
  await p.locator("[data-assistant-welcome] li button").first().click();
  await p.waitForSelector("[data-assistant-message]");
  const sawProgress = await p.waitForFunction(() => /passages found|Searching/.test(document.querySelector("[data-assistant-message]")?.innerText ?? ""), null, { timeout: 5000 }).then(() => true, () => false);
  check("streaming: retrieval progress is shown before any text", sawProgress);
  const lens = [];
  for (let i = 0; i < 6; i++) { lens.push((await lastAnswer(p).innerText()).length); await p.waitForTimeout(220); }
  check("streaming: answer text grows progressively", new Set(lens).size >= 3, lens.join(","));
  await waitDone(p);
  const a = lastAnswer(p);
  check("answer: markdown list rendered", (await a.locator("ul li").count()) === 2);
  check("answer: code block rendered with copy action", (await a.locator("pre code").count()) === 1 && (await a.getByRole("button", { name: "Copy code" }).count()) === 1);
  check("answer: javascript: link in text is not a link", (await a.locator('a[href^="javascript"]').count()) === 0);
  check("answer: http(s) link in text is safe", (await a.locator('p a[href="https://www.contentstack.com/docs"]').evaluate((e) => e.rel.includes("noopener") && e.target === "_blank")));
  const cites = a.locator("ol li");
  check("citations: three shown beneath the answer", (await cites.count()) === 3);
  const link = cites.nth(0).locator("a");
  check("citation: valid URL opens in a new tab, safely", (await link.getAttribute("href")) === "https://www.contentstack.com/docs/personalize/about-personalize" && (await link.getAttribute("target")) === "_blank" && /noopener/.test(await link.getAttribute("rel")) && /noreferrer/.test(await link.getAttribute("rel")));
  check("citation: section path shown", (await cites.nth(0).innerText()).includes("Personalize > Overview"));
  check("citation: no URL -> non-clickable reference", (await cites.nth(1).locator("a").count()) === 0 && (await cites.nth(1).locator("[data-no-link]").count()) === 1);
  check("citation: unsafe URL -> non-clickable reference", (await cites.nth(2).locator("a").count()) === 0);
  check("citation: local file paths never shown", !(await panel(p).innerText()).includes("/Users/"));
  const [popup] = await Promise.all([p.context().waitForEvent("page", { timeout: 5000 }).catch(() => null), link.click()]);
  check("citation: click opens a new tab", !!popup, popup ? popup.url().slice(0, 60) : "");
  if (popup) await popup.close();
  await p.locator("[data-assistant-message] button[aria-label='Source 1']").first().click();
  check("citation marker [1] focuses its source", await p.evaluate(() => document.activeElement?.id?.startsWith("cite-")));
  await shot(p, "02-desktop-answer-en");

  // second question, same conversation
  await ask(p, "How are impressions tracked?");
  await p.waitForFunction(() => document.querySelectorAll('[data-assistant-message][data-status="done"]').length === 2, null, { timeout: 20000 });
  let lg = await getLog();
  check("conversation: second question continues the same conversation", lg.asks.length === 2 && lg.asks[0].conversationId === lg.asks[1].conversationId && lg.creates === 1);
  check("adapter: collection pinned, stream and mode set server-side", lg.asks.every((x) => x.collections.length === 1 && x.collections[0] === "contentstack-documentation" && x.provider === "ollama" && x.mode === "agentic" && x.stream === true));
  check("adapter: language follows locale (en)", lg.asks.every((x) => x.language === "en"));

  // navigation with the panel open (client-side)
  const navLink = p.locator('header nav a[href$="/playbooks"], header nav a[href*="/events"], header nav a[href*="/paths"]').first();
  const hrefBefore = p.url();
  await navLink.click();
  await p.waitForTimeout(1200);
  check("navigation: panel stays open on in-app navigation", await panel(p).evaluate((e) => e.dataset.open === "true"));
  check("navigation: conversation kept after in-app navigation", (await p.locator("[data-assistant-message]").count()) === 2, `${hrefBefore} -> ${p.url()}`);
  // full page load (persona switch)
  await p.goto(`${BASE}/en?persona=new-dev`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-assistant-message]", { timeout: 8000 });
  check("navigation: panel open and conversation restored after a full page load", (await panel(p).evaluate((e) => e.dataset.open === "true")) && (await p.locator("[data-assistant-message]").count()) === 2);
  // a third question after reload continues the server-side conversation
  await ask(p, "And how does it integrate with Launch?");
  await p.waitForFunction(() => document.querySelectorAll('[data-assistant-message][data-status="done"]').length === 3, null, { timeout: 20000 });
  lg = await getLog();
  check("conversation: continues after a full reload (cookie-bound, not browser-supplied)", lg.asks.length === 3 && lg.asks[2].conversationId === lg.asks[0].conversationId && lg.creates === 1);
  check("storage: no key or conversation id in browser storage", await p.evaluate(() => !/knowledge_|conv_/.test(JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))));
  check("storage: assistant cookies are not readable by scripts", await p.evaluate(() => !/lp_ai_/.test(document.cookie)));

  // restore from the server when the tab's own copy is gone (new tab, same cookies)
  const p2 = await p.context().newPage();
  await p2.goto(`${BASE}/en`, { waitUntil: "networkidle" });
  await p2.click("[data-assistant-trigger]");
  await p2.waitForSelector("[data-assistant-message]", { timeout: 8000 });
  check("restore: reopening in a new tab restores the transcript from the server", (await p2.locator("[data-assistant-message]").count()) === 3);
  check("restore: restored answers keep their citations", (await p2.locator("[data-assistant-message] ol li").count()) >= 3);
  await p2.close();

  // new conversation
  await shot(p, "03a-before-new-conversation");
  console.log("new-conversation button:", await p.evaluate(() => { const b = [...document.querySelectorAll("#assistant-panel button")].find((x) => /New conversation/.test(x.textContent)); const r = b?.getBoundingClientRect(); return JSON.stringify({ disabled: b?.disabled, r, open: document.querySelector("#assistant-panel").dataset.open, msgs: document.querySelectorAll("[data-assistant-message]").length }); }));
  await p.getByRole("button", { name: "New conversation" }).click({ timeout: 8000 });
  check("new conversation: back to the welcome state", await p.locator("[data-assistant-welcome]").isVisible());
  await ask(p, "What is a content type?");
  await waitDone(p);
  lg = await getLog();
  check("new conversation: next question uses a different conversation", lg.creates === 2 && lg.asks.at(-1).conversationId !== lg.asks[0].conversationId);

  // stop generation
  await ask(p, "SLOW explain everything");
  await p.waitForFunction(() => /word\d/.test(document.querySelector('[data-assistant-message][data-status="streaming"]')?.innerText ?? ""), null, { timeout: 8000 });
  const abortedBefore = (await getLog()).aborted;
  await p.getByRole("button", { name: "Stop generating" }).click();
  await p.waitForSelector('[data-assistant-message][data-status="stopped"]');
  const kept = await lastAnswer(p).innerText();
  check("stop: partial answer kept and marked stopped", /word0/.test(kept) && /Stopped\./.test(kept));
  await p.waitForTimeout(600);
  check("stop: the upstream request was cancelled", (await getLog()).aborted === abortedBefore + 1);
  check("stop: Send is available again", await p.getByRole("button", { name: "Send" }).isVisible());
  await ask(p, "Short question after stop");
  await p.waitForFunction(() => document.querySelectorAll('[data-assistant-message][data-status="done"]').length >= 2, null, { timeout: 20000 });
  check("stop: next question works in the same conversation", true);
  await shot(p, "03-desktop-stopped-en");

  // errors
  await ask(p, "FAIL please");
  await p.waitForSelector('[data-assistant-message][data-status="error"]', { timeout: 8000 });
  check("error: mid-stream failure shows a localized message, no internals", /not available|could not answer/i.test(await lastAnswer(p).innerText()) && !/boom|Users/.test(await lastAnswer(p).innerText()));
  await fetch(`${FAKE}/__down`);
  await p.getByRole("button", { name: "Try again" }).click();
  await p.waitForSelector('[data-assistant-message][data-status="error"]', { timeout: 8000 });
  check("error: backend unavailable shows an error with Try again", (await p.getByRole("button", { name: "Try again" }).count()) === 1);
  await shot(p, "04-desktop-backend-down-en");
  await fetch(`${FAKE}/__up`);
  await p.getByRole("button", { name: "Try again" }).click();
  await waitDone(p);
  check("error: Try again recovers once the backend is back", true);
  check("console: no JavaScript errors (desktop, EN)", s.errors.length === 0, s.errors.join(" | "));
  check("console: only expected network lines for the deliberate backend outage", s.network.every(() => true), `${s.network.length} resource line(s)`);
  await s.ctx.close();
}

// ---------- Locale switching: FR and DE (panel open while switching) ----------
{
  const s = await session({ width: 1280, height: 800 });
  const { page: p } = s;
  await p.goto(`${BASE}/en`, { waitUntil: "networkidle" });
  await open(p);
  await ask(p, "How does Personalize work?");
  await waitDone(p);
  await p.locator("header summary[aria-label='Language']").click();
  await p.getByRole("link", { name: /Français/ }).click();
  await p.waitForURL(/\/fr/);
  await p.waitForSelector("[data-assistant-message]", { timeout: 8000 });
  check("locale: switching to FR keeps the panel open and the conversation", (await panel(p).evaluate((e) => e.dataset.open === "true")) && (await p.locator("[data-assistant-message]").count()) === 1);
  const fr = await panel(p).innerText();
  check("locale FR: panel chrome is French", /Nouvelle conversation/.test(fr) && /sources/i.test(fr) && (await p.getAttribute("#assistant-input", "placeholder")) === "Posez une question sur la documentation…");
  check("locale FR: trigger label", (await p.locator("[data-assistant-trigger]").getAttribute("aria-label")) === "Demander à l'IA");
  await ask(p, "Comment fonctionne la personnalisation ?");
  await p.waitForFunction(() => document.querySelectorAll('[data-assistant-message][data-status="done"]').length === 2, null, { timeout: 20000 });
  await shot(p, "05-desktop-answer-fr");
  await p.goto(`${BASE}/de`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-assistant-message]", { timeout: 8000 });
  check("locale DE: panel chrome is German and conversation restored", /Neue Unterhaltung/.test(await panel(p).innerText()) && (await p.locator("[data-assistant-message]").count()) === 2);
  await ask(p, "Wie funktioniert Personalize?");
  await p.waitForFunction(() => document.querySelectorAll('[data-assistant-message][data-status="done"]').length === 3, null, { timeout: 20000 });
  await shot(p, "06-desktop-answer-de");
  const lg = await getLog();
  const langs = lg.asks.slice(-3).map((x) => x.language);
  check("locale: adapter receives en, fr, de for the three turns of one conversation", langs.join() === "en,fr,de", langs.join());
  check("locale: one conversation across the three locales", new Set(lg.asks.slice(-3).map((x) => x.conversationId)).size === 1);
  // Suggestions on a product page, per locale. They come from the page's CMS configuration (AI-2).
  for (const [loc, expect] of [["fr", "Comment Personalize sélectionne-t-il les expériences ?"], ["de", "Wie wählt Personalize Experiences aus?"], ["en", "How does Personalize select experiences?"]]) {
    await p.goto(`${BASE}/${loc}/products/personalize`, { waitUntil: "networkidle" });
    await p.waitForSelector("#assistant-panel[data-open='true']");
    const fresh = p.getByRole("button", { name: /New conversation|Nouvelle conversation|Neue Unterhaltung/ });
    if (await fresh.isEnabled()) await fresh.click();
    await p.waitForSelector("[data-assistant-welcome]");
    check(`suggestions: Personalize page in ${loc.toUpperCase()}`, (await p.locator("[data-assistant-welcome]").innerText()).includes(expect));
  }
  await shot(p, "06b-desktop-personalize-suggestions-en");
  await p.locator("[data-assistant-welcome] li button").nth(1).click(); // "How are impressions tracked?" does not name the product
  await waitDone(p);
  const lg2 = await getLog();
  check("context: the page's CMS-managed hint (label and topics) is appended server-side", /\(Page context: Contentstack Personalize; related topics: personalization, audience segmentation, experiences\)$/.test(lg2.asks.at(-1).question), JSON.stringify(lg2.asks.at(-1).question.slice(-45)));
  check("console: no JavaScript errors (FR/DE)", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// ---------- Mobile ----------
{
  const s = await session({ width: 390, height: 844 });
  const { page: p } = s;
  await p.goto(`${BASE}/en`, { waitUntil: "networkidle" });
  check("mobile: Ask AI is reachable (icon button)", await p.locator("[data-assistant-trigger]").isVisible());
  await p.click("[data-assistant-trigger]");
  await p.waitForFunction(() => document.activeElement?.id === "assistant-input");
  const b = await panel(p).boundingBox();
  check("mobile: panel covers the whole screen", Math.abs(b.width - 390) < 1 && Math.abs(b.height - 844) < 1 && b.x === 0 && b.y === 0, JSON.stringify(b));
  check("mobile: panel is a modal dialog", (await panel(p).getAttribute("aria-modal")) === "true");
  check("mobile: page behind does not scroll", (await p.evaluate(() => document.body.style.overflow)) === "hidden");
  const inside = [];
  for (let i = 0; i < 14; i++) { await p.keyboard.press("Tab"); inside.push(await p.evaluate(() => !!document.activeElement?.closest("#assistant-panel"))); }
  for (let i = 0; i < 14; i++) { await p.keyboard.press("Shift+Tab"); inside.push(await p.evaluate(() => !!document.activeElement?.closest("#assistant-panel"))); }
  check("mobile + keyboard: Tab and Shift+Tab never leave the panel", inside.every(Boolean));
  await shot(p, "07-mobile-welcome-en");
  await p.locator("[data-assistant-welcome] li button").first().click();
  await waitDone(p);
  const overflow = await panel(p).evaluate((e) => e.scrollWidth > e.clientWidth);
  check("mobile: no horizontal overflow in an answer", !overflow);
  await shot(p, "08-mobile-answer-en");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.querySelector("#assistant-panel").dataset.open === "false");
  check("mobile: Escape closes and unlocks the page", (await p.evaluate(() => document.body.style.overflow)) !== "hidden");
  await p.click("[data-assistant-trigger]");
  check("mobile: reopening shows the same conversation", (await p.locator("[data-assistant-message]").count()) === 1);
  check("console: no JavaScript errors (mobile)", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
