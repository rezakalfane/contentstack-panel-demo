import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COOKIE } from "../../lib/assistant/constants.ts";
import { createPdfHandler, defaultPdfLimits, PDF_BODY_BYTES } from "../../lib/assistant/pdf-handler.ts";
import { LaunchError } from "../../lib/pdf-browser.ts";
import { CONFIG, cookiesFrom, fakeUpstream, post, q, setup } from "./helpers.ts";

const PAGE = "https://www.contentstack.com/docs/developers/apis/content-delivery-api";
const ROWS = [
  { role: "user", content: "What is the base URL?\n\n(Page context: /en/paths/x)", status: "complete" },
  { role: "assistant", content: "It is regional [1].", status: "complete", citations: [{ id: 1, title: "CDA Docs | Contentstack", sectionPath: "CDA > Base URL", sourceUrl: PAGE, sourcePath: "/secret/path.md", docId: "d1", collectionId: "c1" }] },
  { role: "user", content: "A question that failed", status: "complete" },
  { role: "assistant", content: "", status: "error" },
  { role: "user", content: "How do I authenticate?", status: "complete" },
  { role: "assistant", content: "With a delivery token [1].", status: "complete", citations: [{ id: 1, title: "Auth | Contentstack", sourceUrl: "https://www.contentstack.com/docs/auth", sourcePath: "/secret/auth.md" }] },
];

/** A visitor with a conversation (cookies from a real ask), a fake upstream that returns ROWS, and a renderer that records the page. */
async function visitor(over: { render?: (html: string) => Promise<Uint8Array>; enabled?: () => boolean; rows?: unknown[]; getStatus?: number } = {}) {
  const up = fakeUpstream({ getMessages: over.rows ?? ROWS, getStatus: over.getStatus, events: [["done", { answer: "ok", citations: [] }]] });
  const asked = setup({}, up);
  const cookie = cookiesFrom(await asked.h.POST(post(q())));
  const pages: string[] = [];
  const t = 1_000_000;
  const limits = defaultPdfLimits({ ASSISTANT_PDF_PER_MINUTE: "10", ASSISTANT_PDF_PER_HOUR: "60" });
  const h = createPdfHandler({
    config: CONFIG, fetch: up.f, log: () => {}, now: () => t, ...limits,
    render: over.render ?? (async (html) => { pages.push(html); return new TextEncoder().encode("%PDF-1.7 fake"); }),
    enabled: over.enabled ?? (() => true),
  });
  const call = (body: unknown, init: Parameters<typeof post>[1] = {}) => h.POST(post(body, { cookie, ...init }));
  return { call, pages, up, cookie, h, limits };
}
const ANSWER = { scope: "answer", text: "It is regional [1].", locale: "en" };

describe("PDF of an answer or a conversation: guards", () => {
  test("without a key the endpoint answers 503 and calls nothing", async () => {
    const h = createPdfHandler({ config: null, fetch: fakeUpstream().f, log: () => {}, now: () => 1, ...defaultPdfLimits({}), render: async () => new Uint8Array(), enabled: () => true });
    assert.equal((await h.POST(post(ANSWER))).status, 503);
  });
  test("a cross-site request, a non-JSON body, an oversized body and unknown fields are refused", async () => {
    const v = await visitor();
    assert.equal((await v.call(ANSWER, { origin: "https://evil.example" })).status, 403);
    assert.equal((await v.call(ANSWER, { type: "text/plain" })).status, 400);
    assert.equal((await v.call({ ...ANSWER, text: "x".repeat(PDF_BODY_BYTES) })).status, 400);
    assert.equal((await v.call({ ...ANSWER, conversationId: "conv_0002" })).status, 400, "a client cannot name another conversation");
    assert.equal((await v.call({ ...ANSWER, locale: "xx" })).status, 400);
    assert.equal((await v.call({ scope: "answer", locale: "en" })).status, 400, "an answer needs its text");
    assert.equal((await v.call({ scope: "conversation", text: "x", locale: "en" })).status, 400);
    assert.equal(v.pages.length, 0);
  });
  test("a visitor without a conversation of their own gets nothing", async () => {
    const v = await visitor();
    assert.equal((await v.h.POST(post(ANSWER))).status, 404, "no cookie");
    const other = cookiesFrom(await setup({}, fakeUpstream()).h.POST(post(q()))); // another visitor's cookies
    assert.equal((await v.h.POST(post(ANSWER, { cookie: other.replace(/lp_ai_vid=[^;]+/, `${COOKIE.visitor}=AAAAAAAAAAAAAAAAAAAAAA`) }))).status, 404, "a signature that is not theirs");
  });
  test("renders are throttled per address: ten a minute", async () => {
    const v = await visitor();
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await v.call(ANSWER, { ip: "10.9.9.9" })).status);
    assert.deepEqual(codes.slice(0, 10), Array(10).fill(200));
    assert.deepEqual(codes.slice(10), [429, 429]);
  });
  test("the print preview costs no render: it does not use up the allowance, and has its own, wider, window", async () => {
    const v = await visitor();
    for (let i = 0; i < 10; i++) assert.equal((await v.call(ANSWER, { ip: "10.8.8.8" })).status, 200);
    assert.equal((await v.call(ANSWER, { ip: "10.8.8.8" })).status, 429, "the allowance for files is used up");
    for (let i = 0; i < 120; i++) assert.equal((await v.call({ ...ANSWER, format: "html" }, { ip: "10.8.8.8" })).status, 200);
    assert.equal((await v.call({ ...ANSWER, format: "html" }, { ip: "10.8.8.8" })).status, 429, "the preview has a limit too");
  });
  test("three renders may overlap for one address (a retry, a second window), a fourth is refused as busy", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const v = await visitor({ render: async () => { await gate; return new TextEncoder().encode("%PDF-1.7"); } });
    const a = v.call(ANSWER, { ip: "10.7.7.7" });
    const b = v.call(ANSWER, { ip: "10.7.7.7" });
    const c = v.call(ANSWER, { ip: "10.7.7.7" });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal((await v.call(ANSWER, { ip: "10.7.7.7" })).status, 429);
    release();
    assert.deepEqual([(await a).status, (await b).status, (await c).status], [200, 200, 200]);
    assert.equal((await v.call(ANSWER, { ip: "10.7.7.7" })).status, 200, "the slots are released");
  });
  test("a request the browser has already given up on is neither rendered nor counted", async () => {
    const v = await visitor();
    for (let i = 0; i < 20; i++) assert.equal((await v.call(ANSWER, { ip: "10.6.6.6", signal: AbortSignal.abort() })).status, 499);
    assert.equal(v.pages.length, 0);
    assert.equal((await v.call(ANSWER, { ip: "10.6.6.6" })).status, 200, "none of them used the allowance");
  });
});

describe("PDF of an answer or a conversation: what is printed", () => {
  test("an answer of this conversation prints with its question (hint removed), its sources and section links, and no path", async () => {
    const v = await visitor();
    const res = await v.call(ANSWER);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "application/pdf");
    assert.match(res.headers.get("content-disposition") ?? "", /attachment; filename="What-is-the-base-URL\.pdf"/);
    assert.equal(v.pages.length, 1);
    const html = v.pages[0]!;
    assert.match(html, /<h2 class="q">What is the base URL\?<\/h2>/);
    assert.ok(!html.includes("Page context"), "the hint the server adds is not printed");
    assert.ok(html.includes(`href="${PAGE}#base-url"`), "the source opens at its section");
    assert.ok(!html.includes("/secret/path.md") && !html.includes("d1"), "no local path or internal id");
    assert.ok(!html.includes("delivery token"), "only the one answer");
  });
  test("an answer that is not one of this conversation's is refused: this is not a text-to-PDF service", async () => {
    const v = await visitor();
    assert.equal((await v.call({ ...ANSWER, text: "Anything I like, with the site's branding." })).status, 404);
    assert.equal(v.pages.length, 0);
  });
  test("the whole conversation prints every finished answer in order, skipping the failed one, each with its own sources", async () => {
    const v = await visitor();
    const res = await v.call({ scope: "conversation", locale: "fr" });
    assert.equal(res.status, 200);
    const html = v.pages[0]!;
    assert.ok(html.indexOf("What is the base URL?") < html.indexOf("How do I authenticate?"));
    assert.ok(!html.includes("A question that failed"));
    assert.equal((html.match(/<section class="sources">/g) ?? []).length, 2);
    assert.match(html, /lang="fr"/);
    assert.match(html, /<h1>Documentation Contentstack<\/h1>/, "the title is the localized documentation name");
    assert.ok(!html.includes("Atlas Knowledge"), "the underlying service is not named");
  });
  test("a conversation with nothing finished answers 404", async () => {
    const v = await visitor({ rows: [{ role: "user", content: "hi", status: "complete" }] });
    assert.equal((await v.call({ scope: "conversation", locale: "en" })).status, 404);
  });
  test("a conversation that is gone upstream answers 404", async () => {
    const v = await visitor({ getStatus: 404 });
    assert.equal((await v.call({ scope: "conversation", locale: "en" })).status, 404);
  });
});

describe("PDF of an answer or a conversation: no usable browser", () => {
  test("a browser that cannot start answers 503 with a readable reason, and the print preview is still served", async () => {
    const v = await visitor({ render: async () => { throw new LaunchError(["bundled Chromium: nope", "installed Chrome: nope"]); } });
    const res = await v.call(ANSWER);
    assert.equal(res.status, 503);
    const j = await res.json();
    assert.equal(j.error.code, "PDF_UNAVAILABLE");
    assert.match(j.error.detail, /bundled Chromium: nope/);
    const preview = await v.call({ ...ANSWER, format: "html" });
    assert.equal(preview.status, 200);
    assert.match(preview.headers.get("content-type") ?? "", /text\/html/);
    assert.match(preview.headers.get("content-security-policy") ?? "", /default-src 'none'.*sandbox/);
    assert.match(await preview.text(), /<h2 class="q">What is the base URL\?/);
  });
  test("turning PDF files off on purpose gives the same fallback", async () => {
    const v = await visitor({ enabled: () => false });
    assert.equal((await v.call(ANSWER)).status, 503);
    assert.equal((await v.call({ ...ANSWER, format: "html" })).status, 200);
    assert.equal(v.pages.length, 0);
  });
  test("any other render failure is a 502 without a stack or path", async () => {
    const v = await visitor({ render: async () => { throw new Error("boom at /Users/someone/secret"); } });
    const res = await v.call(ANSWER);
    assert.equal(res.status, 502);
    assert.ok(!(await res.text()).includes("/Users/someone"));
  });
});
