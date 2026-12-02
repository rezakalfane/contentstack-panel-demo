# AI-1: Agentic RAG assistant

An "Ask AI" action in the header opens a right-hand panel that answers Contentstack documentation questions with citations.
The visitor-facing name is **Agentic RAG**. The knowledge service is never named in the interface.

## Architecture

```
browser (panel, state in layout + sessionStorage)
  └─ POST/GET/DELETE /api/assistant          app/api/assistant/route.ts  (thin)
       └─ lib/assistant/handler.ts           validation, throttling, cookies, SSE forwarding
            └─ lib/assistant/upstream.ts     the only code that calls the knowledge service
                 ├─ POST /v1/conversations   once per conversation
                 ├─ POST /v1/ask             stream:true, mode agentic (seeded), collection fixed
                 └─ GET  /v1/conversations/:id   restore
```

- **Credentials**: `KNOWLEDGE_API_KEY` is read on the server only. It is not in any response, cookie or log.
- **Collection**: `contentstack-documentation`, a constant in `lib/assistant/constants.ts`. A request body with `collections`, `conversationId`, `provider`, `model`, `mode` or any other unknown field is refused (400).
- **Key scope**: use a key with only the `ask` operation on that one collection. The key in use was checked: it gets 403 on collection listing, key management and on a private collection.
- **Provider**: pinned to `ollama` / `qwen3.5:4b` by default, because the service's configured default is a paid provider.
- **Page context**: `{page, locale, product, knowledgeScope}`. Strict allowlists; the server derives the product from the page and rejects a mismatch; `knowledgeScope` must equal the constant. Context never reaches a system prompt. The only thing added to a question is a fixed sentence built from an allowlisted product label (`(Page context: Contentstack Personalize)`), omitted when the question already names the product and removed again when a conversation is restored. `locale` becomes the answer `language` on every turn.
- **Conversations**: all visitors share one upstream key, so the upstream cannot tell them apart. The adapter issues an HttpOnly `lp_ai_vid` cookie and an HttpOnly `lp_ai_conv` cookie holding `conversationId.HMAC(visitor|conversationId)`. The browser never supplies or sees a conversation id. Restore (`GET`) reads the cookie and returns only that visitor's messages. Evidence continuity between turns is the service's own (AK-DOC.5A); nothing is recreated here.
- **Citations**: mapped to `{id, title, section?, url?}`. Local file paths, document/chunk/collection ids are dropped. `url` must be `https` on `contentstack.com` or a subdomain, with no credentials or port; otherwise the source is shown without a link. Links open with `target="_blank" rel="noopener noreferrer"`.
- **Throttling**: per IP, 8 questions/minute and 60/hour; one answer at a time per IP, 8 at once overall; body 4 KB; question 1000 characters; same-origin check; total timeout 180 s and idle timeout 90 s. In memory, per server instance (a shared store is the next step for multi-instance production).
- **Logging**: one JSON line per answer: outcome, duration, counts of sources, token and cost numbers. Never the question, answer or secrets.
- **Cookies**: functional only (visitor id, conversation); `Secure` on https.

## Streaming

Events from the service are forwarded as they arrive: `tool_call` → "searching" progress, `tool_result` → passages found, `sources`, `token`, `discard` (clears text that turned out not to be the answer), `done`, `error`. Unknown events are ignored. When no tokens arrive the complete answer is shown from `done`; nothing is simulated.

## Environment variables

See `.env.example`: `KNOWLEDGE_API_URL`, `KNOWLEDGE_API_KEY` (required) and optional `KNOWLEDGE_ASK_PROVIDER/MODEL/MODE/SEED`, `KNOWLEDGE_TIMEOUT_MS`, `KNOWLEDGE_IDLE_TIMEOUT_MS`, `ASSISTANT_COOKIE_SECRET`, `ASSISTANT_RATE_PER_MINUTE/HOUR`, `ASSISTANT_PDF_PER_MINUTE/HOUR`, `ASSISTANT_PDF_ENABLED=false` (turns off the PDF file of an answer: the print preview remains). Without a key the endpoint answers 503 and the panel says the assistant is unavailable.

## Copy, PDF and section links

- **Sources link to their section.** A source with a public URL opens at its section: the page URL plus the last heading of its section path as a fragment (`…/content-delivery-api#using-openapi-files`). The fragment is derived from the heading (`lib/assistant/section-link.ts`), never read from the site, so a heading the site anchors differently still opens the page, at the top. No fragment when the section path has a single segment (that is the page's own top heading), when the heading is the page's title (its ` | Contentstack` suffix removed), or when the URL already has one. `PublicCitation.url` is unchanged.
- **Copy.** Under each finished answer, *Copy* puts the answer on the clipboard as Markdown: the text with its `[n]` markers, then the sources (title, section, address or "no public link"). Built in the browser from the public citations only.
- **PDF.** *PDF* under an answer, and *PDF* in the panel header (the whole conversation), open a preview window (Escape closes only that window; focus returns to the button) with **Download PDF** and **Open in a new tab**. The document has the documentation as its title, each question as a heading with its answer and its own sources (every answer numbers its sources from [1]), A4, page x / y.
- **How it is made.** `POST /api/assistant/pdf {scope: "answer" | "conversation", text?, format?, locale}` (`lib/assistant/pdf-handler.ts`). The site is public, so the document is never built from text the browser sends: the conversation is read from the service under the visitor's signed cookie, and an answer is printed only if it is one of that conversation's own (the browser identifies it by its text; no match prints nothing, 404). Unknown fields, a cross-site request, a non-JSON or oversized body (70 KB) are refused; files are throttled per address, generously because this is a demo (30 a minute, 300 an hour, overridable with `ASSISTANT_PDF_PER_MINUTE` / `ASSISTANT_PDF_PER_HOUR`; three at a time per address, four on the server; the renders themselves run through the browser one at a time). The print preview costs no render and has its own, wider window (120 a minute). A request the browser has already given up on (the window was closed) is neither rendered nor counted, and the window itself sends one request per opening (React runs effects twice in development: the first version sent two, which used up a small allowance after three clicks). A throttled export shows a clear message with *Try again*. The conversation is the one the restore returns: the last 40 messages. The page is built from the parser's tree with every piece of text escaped (no raw HTML, image or script), the model's internal ids and local paths never appear, and it is printed by the **same shared headless browser as the Solution PDF** (`lib/pdf-browser.ts`: Playwright's Chromium, else installed Chrome, else the serverless Chromium; one browser per instance) with JavaScript off and every request refused.
- **No browser.** If none can start, or `ASSISTANT_PDF_ENABLED=false`, the route answers 503 with a readable reason and the window shows the same document with **Save as PDF** (the browser's print dialog). On a hosted build the route needs the Chromium files traced in: `outputFileTracingIncludes` has `/api/assistant/pdf` next to `/api/solution-pdf` in `next.config.ts`.

## Connectivity

The knowledge service listens on `127.0.0.1:7800` only. A deployed Launchpad cannot reach it. No tunnel was created. Deploying needs an approved, reachable (authenticated) endpoint for the service.

## Tests

`npm test` (Node's built-in runner, no new dependencies): adapter, context, citations, locale and chat-state tests, plus the PDF handler (guards, what is printed, no-browser fallback with a fake renderer) and the document builder.
`tests/browser/` holds a Playwright spec and a clearly labelled test double of the service; Playwright itself is not a project dependency (see the header of the spec).
