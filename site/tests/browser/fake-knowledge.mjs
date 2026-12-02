// TEST DOUBLE. A stand-in for the knowledge service, used only to drive the Launchpad UI in a browser when no scoped key is
// available. It speaks the same event protocol (tool_call, tool_result, sources, token, done, error) and records what the
// adapter sends. It is not the real service and proves nothing about retrieval quality.
import http from "node:http";

const KEY = process.env.FAKE_KEY ?? "knowledge_test_key";
const convs = new Map();
const log = { asks: [], aborted: 0, creates: 0, unauthorized: 0 };
let n = 0;
let down = false;

const sse = (res, e, d) => res.write(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const body = (req) => new Promise((r) => { let s = ""; req.on("data", (c) => (s += c)); req.on("end", () => r(s ? JSON.parse(s) : {})); });

const CITES = [
  { id: 1, collectionId: "contentstack-documentation", docId: "d1", chunkId: "c1", title: "Personalize overview", sourcePath: "/Users/someone/corpus/personalize.md", sectionPath: "Personalize > Overview", excerpt: "x", sourceUrl: "https://www.contentstack.com/docs/personalize/about-personalize" },
  { id: 2, collectionId: "contentstack-documentation", docId: "d2", chunkId: "c2", title: "Internal note without a public page", sourcePath: "/Users/someone/corpus/note.md", excerpt: "x" },
  { id: 3, collectionId: "contentstack-documentation", docId: "d3", chunkId: "c3", title: "Bad link document", sourcePath: "/Users/someone/corpus/bad.md", excerpt: "x", sourceUrl: "javascript:alert(1)" },
];

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/__log") return res.end(JSON.stringify(log));
  if (url.pathname === "/__down") { down = true; return res.end("ok"); }
  if (url.pathname === "/__up") { down = false; return res.end("ok"); }
  if (down) return res.writeHead(503).end();
  if (req.headers.authorization !== `Bearer ${KEY}`) { log.unauthorized++; return res.writeHead(401, { "content-type": "application/json" }).end(JSON.stringify({ error: { code: "UNAUTHORIZED" } })); }
  if (url.pathname === "/v1/conversations" && req.method === "POST") {
    const b = await body(req); log.creates++;
    const id = `conv_${(++n).toString(16).padStart(4, "0")}`;
    convs.set(id, { collections: b.collections, messages: [] });
    return res.writeHead(201, { "content-type": "application/json" }).end(JSON.stringify({ id }));
  }
  const m = /^\/v1\/conversations\/([\w-]+)$/.exec(url.pathname);
  if (m && req.method === "GET") {
    const c = convs.get(m[1]);
    if (!c) return res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ error: { code: "CONVERSATION_NOT_FOUND" } }));
    return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: m[1], messages: c.messages }));
  }
  if (url.pathname === "/v1/ask" && req.method === "POST") {
    const b = await body(req);
    log.asks.push({ question: b.question, language: b.language, conversationId: b.conversationId, collections: b.collections, provider: b.provider, mode: b.mode, stream: b.stream });
    const conv = convs.get(b.conversationId);
    if (!conv) return res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ error: { code: "CONVERSATION_NOT_FOUND" } }));
    let closed = false;
    res.on("close", () => { if (!res.writableEnded) { closed = true; log.aborted++; } });
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    res.flushHeaders();
    conv.messages.push({ id: conv.messages.length + 1, role: "user", content: b.question, status: "complete", citations: [] });
    sse(res, "tool_call", { type: "tool_call", step: 1, id: "t1", name: "search_chunks", arguments: { query: String(b.question).slice(0, 60) } });
    await sleep(350);
    if (/FAIL/.test(b.question)) { sse(res, "error", { type: "error", code: "LLM_STREAM_FAILED", message: "boom /Users/someone", status: 502 }); return res.end(); }
    sse(res, "tool_result", { type: "tool_result", step: 1, id: "t1", name: "search_chunks", summary: "3 passages", sources: 3 });
    sse(res, "sources", { type: "sources", citations: CITES });
    const slow = /SLOW/.test(b.question);
    const parts = slow
      ? Array.from({ length: 40 }, (_, i) => `word${i} `)
      : [`[lang=${b.language}] `, "Personalize shows each visitor the variant that matches their audience [1]. ", "\n\n- Audiences are defined in the project\n- Variants are served from the edge [2]\n\n", "```js\nconst sdk = await Personalize.init(projectUid);\n```\n\n", "See also the link [bad](javascript:alert(1)) and [docs](https://www.contentstack.com/docs) [3]."];
    let text = "";
    for (const p of parts) {
      if (closed) return;
      text += p; sse(res, "token", { type: "token", text: p });
      await sleep(slow ? 250 : 220);
    }
    if (closed) return;
    conv.messages.push({ id: conv.messages.length + 1, role: "assistant", content: text, status: "complete", citations: CITES });
    sse(res, "done", { type: "done", messageId: 1, answer: text, citations: CITES, invalidCitations: [], insufficientEvidence: false, uncited: false, truncated: false, inventory: null, provider: "ollama", model: "fake", language: b.language, conversationId: b.conversationId, reasoning: { requested: null }, usage: { inputTokens: 1200, outputTokens: 80, calls: 2, cost: { total: 0 } } });
    return res.end();
  }
  res.writeHead(404).end();
}).listen(Number(process.argv[2] ?? 7811), "127.0.0.1", () => console.log("fake knowledge service on", process.argv[2] ?? 7811));
