/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COLLECTION_ID } from "../../lib/assistant/constants.ts";
import { loadConfig } from "../../lib/assistant/upstream.ts";
import { CTX, ENV, KEY, cookiesFrom, fakeUpstream, post, q, readAll, setup } from "./helpers.ts";

describe("1. server-side credential isolation", () => {
  test("without a key the endpoint answers 503 and calls nothing", async () => {
    const { h, up } = setup({ config: loadConfig({ KNOWLEDGE_API_URL: ENV.KNOWLEDGE_API_URL }) });
    const res = await h.POST(post(q()));
    assert.equal(res.status, 503);
    assert.equal(up.calls.length, 0);
  });
  test("the key is sent upstream as a header and appears nowhere the browser can read", async () => {
    const { h, up } = setup({}, fakeUpstream({ events: [["token", { text: "hi" }], ["done", { answer: "hi", citations: [] }]] }));
    const res = await h.POST(post(q()));
    const body = await res.text();
    assert.equal(up.asks()[0]!.headers.authorization, `Bearer ${KEY}`);
    assert.ok(!body.includes(KEY));
    assert.ok(![...res.headers.entries()].some(([, v]) => v.includes(KEY)));
    assert.ok(!res.headers.getSetCookie().some((c) => c.includes(KEY)));
    assert.ok(!JSON.stringify(up.asks()[0]!.body).includes(KEY));
  });
  test("an upstream error body (which may echo secrets) is never forwarded", async () => {
    const { h } = setup({}, fakeUpstream({ askStatus: 500 }));
    const res = await h.POST(post(q()));
    const text = await res.text();
    assert.equal(res.status, 502);
    assert.ok(!text.includes(KEY) && !text.includes("leaked"));
  });
  test("cookies are HttpOnly and scoped to the adapter path", async () => {
    const { h } = setup();
    const res = await h.POST(post(q()));
    await res.text();
    const cookies = res.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    for (const c of cookies) {
      assert.match(c, /HttpOnly; SameSite=Lax/);
      assert.match(c, /Path=\/api\/assistant/);
    }
  });
  test("the secret falls back to a hash of the key and never to a constant", () => {
    const a = loadConfig(ENV)!, b = loadConfig({ ...ENV, KNOWLEDGE_API_KEY: KEY.replace("f", "e") })!;
    assert.notDeepEqual(a.secret, b.secret);
  });
});

describe("2. collection restriction", () => {
  test("upstream always gets the documentation collection and the pinned provider, model and mode", async () => {
    const { h, up } = setup();
    await (await h.POST(post(q()))).text();
    const b = up.asks()[0]!.body as Record<string, unknown>;
    assert.deepEqual(b.collections, [COLLECTION_ID]);
    assert.equal(b.provider, "ollama");
    assert.equal(b.model, "qwen3.5:4b");
    assert.equal(b.mode, "agentic");
    assert.equal(b.stream, true);
    assert.deepEqual((up.creates()[0]!.body as { collections: string[] }).collections, [COLLECTION_ID]);
  });
  for (const field of ["collections", "collection", "conversationId", "provider", "model", "mode", "indexName", "limit", "system"]) {
    test(`a browser-supplied "${field}" is refused, not forwarded`, async () => {
      const { h, up } = setup();
      const res = await h.POST(post(q("x", { [field]: field === "collections" ? ["t-systems"] : "t-systems" })));
      assert.equal(res.status, 400);
      assert.equal(up.calls.length, 0);
    });
  }
  test("a context knowledgeScope naming another collection is refused", async () => {
    const { h, up } = setup();
    const res = await h.POST(post({ question: "x", context: { ...CTX, knowledgeScope: "t-systems" } }));
    assert.equal(res.status, 400);
    assert.equal(up.calls.length, 0);
  });
});

describe("4. conversation continuation and isolation", () => {
  test("the second question continues the first conversation", async () => {
    const { h, up } = setup();
    const r1 = await h.POST(post(q("one")));
    await r1.text();
    assert.equal(r1.headers.get("x-assistant-conversation"), "new");
    const cookie = cookiesFrom(r1);
    const r2 = await h.POST(post(q("two"), { cookie }));
    await r2.text();
    assert.equal(r2.headers.get("x-assistant-conversation"), "continued");
    assert.equal(up.creates().length, 1);
    const [a, b] = up.asks().map((c) => (c.body as { conversationId: string }).conversationId);
    assert.equal(a, b);
  });
  test("another visitor cannot use a conversation cookie they were not given", async () => {
    const { h, up } = setup();
    const r1 = await h.POST(post(q("one")));
    await r1.text();
    const conv = cookiesFrom(r1).split("; ").find((c) => c.startsWith("lp_ai_conv="))!;
    const r2 = await h.POST(post(q("two"), { cookie: `lp_ai_vid=${"A".repeat(22)}; ${conv}`, ip: "10.0.0.2" }));
    await r2.text();
    assert.equal(r2.headers.get("x-assistant-conversation"), "new");
    assert.equal(up.creates().length, 2);
  });
  test("a tampered conversation cookie is ignored", async () => {
    const { h, up } = setup();
    const r1 = await h.POST(post(q("one")));
    await r1.text();
    const jar = cookiesFrom(r1).replace(/lp_ai_conv=conv_(\w+)\./, "lp_ai_conv=conv_ffff.");
    await (await h.POST(post(q("two"), { cookie: jar }))).text();
    assert.equal(up.creates().length, 2);
  });
  test("newConversation starts a fresh one", async () => {
    const { h, up } = setup();
    const r1 = await h.POST(post(q("one")));
    await r1.text();
    await (await h.POST(post(q("two", { newConversation: true }), { cookie: cookiesFrom(r1) }))).text();
    assert.equal(up.creates().length, 2);
  });
  test("a conversation the service no longer has is replaced once, transparently", async () => {
    let gone = false;
    const up = fakeUpstream({});
    const wrapped = (async (u: RequestInfo | URL, i?: RequestInit) => {
      if (String(u).endsWith("/v1/ask") && gone) { gone = false; return Response.json({ error: { code: "CONVERSATION_NOT_FOUND" } }, { status: 404 }); }
      return up.f(u, i);
    }) as typeof fetch;
    const { h } = setup({ fetch: wrapped }, up);
    const r1 = await h.POST(post(q("one")));
    await r1.text();
    gone = true;
    const r2 = await h.POST(post(q("two"), { cookie: cookiesFrom(r1) }));
    await r2.text();
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get("x-assistant-conversation"), "new");
    assert.equal(up.creates().length, 2);
  });
  test("restore returns this visitor's messages with citations mapped and the page-context hint removed", async () => {
    const stored = [
      { role: "user", content: "How does it work?\n\n(Page context: Contentstack Personalize)", status: "complete" },
      { role: "assistant", content: "It works [1].", status: "complete", citations: [{ id: 1, title: "Intro", sourcePath: "/Users/x/doc.md", docId: "d", chunkId: "c", collectionId: COLLECTION_ID, sourceUrl: "https://www.contentstack.com/docs/a" }] },
      { role: "assistant", content: "boom", status: "error" },
    ];
    const { h } = setup({}, fakeUpstream({ getMessages: stored }));
    const r1 = await h.POST(post(q("one")));
    await r1.text();
    const res = await h.GET(new Request("http://localhost:3000/api/assistant", { headers: { cookie: cookiesFrom(r1), "x-forwarded-for": "10.0.0.1" } }));
    const j = (await res.json()) as { messages: any[] };
    assert.equal(j.messages.length, 2);
    assert.equal(j.messages[0].text, "How does it work?");
    assert.deepEqual(j.messages[1].citations, [{ id: 1, title: "Intro", url: "https://www.contentstack.com/docs/a" }]);
    assert.ok(!JSON.stringify(j).includes("/Users/x"));
  });
  test("restore without a valid cookie returns nothing and asks the service nothing", async () => {
    const { h, up } = setup();
    const res = await h.GET(new Request("http://localhost:3000/api/assistant", { headers: { cookie: "lp_ai_vid=" + "A".repeat(22) + "; lp_ai_conv=conv_0001.bad" } }));
    assert.deepEqual(await res.json(), { messages: [] });
    assert.equal(up.calls.length, 0);
  });
  test("DELETE forgets the stored conversation", async () => {
    const { h } = setup();
    const res = await h.DELETE(new Request("http://localhost:3000/api/assistant", { method: "DELETE", headers: { host: "localhost:3000" } }));
    assert.match(res.headers.getSetCookie()[0]!, /lp_ai_conv=; .*Max-Age=0/);
  });
});

describe("5. streaming event forwarding", () => {
  test("events arrive in order, mapped, even when the stream is split mid-event", async () => {
    const events: Array<[string, unknown]> = [
      ["tool_call", { step: 1, id: "t1", name: "search_chunks", arguments: { query: "personalize impressions" } }],
      ["tool_result", { step: 1, id: "t1", name: "search_chunks", summary: "3 passages", sources: 3 }],
      ["sources", { citations: [{ id: 1, title: "Impressions", sourcePath: "/secret/path.md", sourceUrl: "https://www.contentstack.com/docs/i" }] }],
      ["token", { text: "Impressions " }],
      ["discard", {}],
      ["token", { text: "Final " }],
      ["token", { text: "answer [1]." }],
      ["something_new", { x: 1 }],
      ["done", { answer: "Final answer [1].", citations: [{ id: 1, title: "Impressions", sectionPath: "A > B", sourcePath: "/secret/path.md" }], insufficientEvidence: false, truncated: false, usage: { inputTokens: 100, outputTokens: 20, calls: 2, cost: { total: 0 } }, conversationId: "conv_x", model: "m" }],
    ];
    const { h, logs } = setup({}, fakeUpstream({ events, chunkSize: 37 }));
    const out = await readAll(await h.POST(post(q())));
    assert.deepEqual(out.map((e) => e.event), ["status", "status", "sources", "token", "discard", "token", "token", "done"]);
    assert.deepEqual(out[0]!.data, { type: "status", phase: "searching", query: "personalize impressions" });
    assert.deepEqual(out[1]!.data, { type: "status", phase: "retrieved", sources: 3 });
    assert.deepEqual(out.at(-1)!.data.citations, [{ id: 1, title: "Impressions", section: "A > B" }]);
    assert.ok(!JSON.stringify(out).includes("/secret/path.md") && !JSON.stringify(out).includes("conv_x"));
    // token and cost numbers are logged without any content
    const log = logs.at(-1)!;
    assert.equal(log.inputTokens, 100);
    assert.equal(log.outputTokens, 20);
    assert.ok(!JSON.stringify(log).includes("Final") && !JSON.stringify(log).includes("personalize"));
  });
  test("language follows the page locale on every question", async () => {
    const { h, up } = setup();
    const r1 = await h.POST(post({ question: "a", context: { ...CTX, page: "/fr", locale: "fr" } }));
    await r1.text();
    const jar = cookiesFrom(r1);
    await (await h.POST(post({ question: "b", context: { ...CTX, page: "/de/playbooks", locale: "de" } }, { cookie: jar }))).text();
    assert.deepEqual(up.asks().map((c) => (c.body as { language: string }).language), ["fr", "de"]);
  });
  test("the product hint is a server-owned sentence, added only for a product page", async () => {
    const { h, up } = setup();
    await (await h.POST(post({ question: "How are impressions tracked?", context: { ...CTX, page: "/en/products/personalize", product: "personalize" } }))).text();
    assert.equal((up.asks()[0]!.body as { question: string }).question, "How are impressions tracked?\n\n(Page context: Contentstack Personalize)");
  });
});

describe("8. error handling", () => {
  const cases: Array<[string, number, number]> = [["rate limited upstream", 429, 429], ["unauthorised upstream", 401, 502], ["server error", 500, 502], ["gateway timeout", 504, 504]];
  for (const [name, up, out] of cases) {
    test(`${name} -> ${out} with a code only`, async () => {
      const { h } = setup({}, fakeUpstream({ askStatus: up }));
      const res = await h.POST(post(q()));
      assert.equal(res.status, out);
      const j = (await res.json()) as { error: { code: string; message?: string } };
      assert.ok(j.error.code && !j.error.message);
    });
  }
  test("the service unreachable -> 502 UNAVAILABLE", async () => {
    const { h } = setup({}, fakeUpstream({ askError: new TypeError("fetch failed") }));
    const res = await h.POST(post(q()));
    assert.equal(res.status, 502);
    assert.equal(((await res.json()) as any).error.code, "UNAVAILABLE");
  });
  test("an error event after the stream started is forwarded as a code", async () => {
    const { h } = setup({}, fakeUpstream({ events: [["token", { text: "x" }], ["error", { code: "LLM_STREAM_FAILED", message: "details with /Users/x", status: 502 }]] }));
    const out = await readAll(await h.POST(post(q())));
    assert.deepEqual(out.at(-1)!.data, { type: "error", code: "UNAVAILABLE" });
  });
  test("a stream that ends without done is reported, not left hanging", async () => {
    const { h } = setup({}, fakeUpstream({ events: [["token", { text: "x" }]] }));
    const out = await readAll(await h.POST(post(q())));
    assert.deepEqual(out.at(-1)!.data, { type: "error", code: "UNAVAILABLE" });
  });
  test("silence from the service times out", async () => {
    const config = { ...ENV_CFG(), idleTimeoutMs: 40 };
    const { h } = setup({ config }, fakeUpstream({ events: [["tool_call", { arguments: { query: "q" } }]], hang: true }));
    const out = await readAll(await h.POST(post(q())));
    assert.deepEqual(out.at(-1)!.data, { type: "error", code: "TIMEOUT" });
  });
  test("per-IP rate limit answers 429 and recovers after the window", async () => {
    const { h, advance } = setup();
    for (let i = 0; i < 8; i++) await (await h.POST(post(q(`q${i}`)))).text();
    const blocked = await h.POST(post(q("again")));
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get("retry-after"));
    advance(61_000);
    assert.equal((await h.POST(post(q("later")))).status, 200);
  });
  test("a second answer at once from the same client is refused (BUSY) until the first ends", async () => {
    const { h } = setup({}, fakeUpstream({ events: [["tool_call", { arguments: {} }]], hang: true }));
    const first = await h.POST(post(q("one")));
    const second = await h.POST(post(q("two")));
    assert.equal(second.status, 429);
    assert.equal(((await second.json()) as any).error.code, "BUSY");
    await first.body!.cancel();
    assert.equal((await h.POST(post(q("three"), { ip: "10.0.0.1" }))).status, 200);
  });
  test("cross-origin, wrong content type, bad JSON, oversize and empty questions are refused before any upstream call", async () => {
    const { h, up } = setup();
    assert.equal((await h.POST(post(q(), { origin: "https://evil.example" }))).status, 403);
    assert.equal((await h.POST(post(q(), { type: "text/plain" }))).status, 400);
    assert.equal((await h.POST(post("{not json"))).status, 400);
    assert.equal((await h.POST(post(q("x".repeat(1001))))).status, 400);
    assert.equal((await h.POST(post(q("   ")))).status, 400);
    assert.equal((await h.POST(post(q("x".repeat(5000))))).status, 400);
    assert.equal(up.calls.length, 0);
    assert.equal((await h.POST(post(q(), { origin: "http://localhost:3000" }))).status, 200);
  });
});

describe("9. cancellation", () => {
  test("cancelling the response stops the upstream request and frees the slot", async () => {
    const { h, up } = setup({}, fakeUpstream({ events: [["tool_call", { arguments: { query: "q" } }]], hang: true }));
    const res = await h.POST(post(q("one")));
    const reader = res.body!.getReader();
    await reader.read();
    const signal = up.asks()[0]!.signal!;
    assert.equal(signal.aborted, false);
    await reader.cancel();
    assert.equal(signal.aborted, true);
    assert.equal((await h.POST(post(q("two")))).status, 200);
  });
  test("an aborted request signal stops the upstream request", async () => {
    const ctl = new AbortController();
    const { h, up } = setup({}, fakeUpstream({ events: [["tool_call", { arguments: {} }]], hang: true }));
    const res = await h.POST(post(q("one"), { signal: ctl.signal }));
    ctl.abort();
    assert.equal(up.asks()[0]!.signal!.aborted, true);
    await res.body!.cancel().catch(() => {});
  });
});

import { CONFIG } from "./helpers.ts";
function ENV_CFG() { return CONFIG; }
