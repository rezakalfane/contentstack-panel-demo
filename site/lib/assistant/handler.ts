import { COOKIE, LIMITS } from "./constants.ts";
import { mapCitations } from "./citations.ts";
import { contextHint, productHint, stripContextHint, validateContext } from "./context.ts";
import { verifyHint } from "./context-token.ts";
import { errorCodeFor, mapUpstream, type ErrorCode, type PublicEvent, type UsageSummary } from "./events.ts";
import { Concurrency, SlidingWindow } from "./ratelimit.ts";
import { clearCookie, newVisitorId, readCookie, setCookie, signConversation, validVisitorId, verifyConversation } from "./session.ts";
import { SseParser, encodeSse } from "./sse.ts";
import { UpstreamError, createConversation, getConversation, openAsk, type AssistantConfig } from "./upstream.ts";

// The request handlers, written against the Web Request/Response API so they run (and are tested) without the framework.

export interface Deps {
  config: AssistantConfig | null;
  fetch: typeof fetch;
  log: (entry: Record<string, unknown>) => void;
  minute: SlidingWindow;
  hour: SlidingWindow;
  concurrency: Concurrency;
  now: () => number;
}

/** Limits, with the throttle overridable from the environment (ASSISTANT_RATE_PER_MINUTE / _PER_HOUR) for load tests and demos. */
export function defaultLimits(env: Record<string, string | undefined> = {}) {
  const n = (v: string | undefined, d: number) => (v && /^\d{1,5}$/.test(v) && Number(v) > 0 ? Number(v) : d);
  return {
    minute: new SlidingWindow(n(env.ASSISTANT_RATE_PER_MINUTE, LIMITS.perMinute), 60_000),
    hour: new SlidingWindow(n(env.ASSISTANT_RATE_PER_HOUR, LIMITS.perHour), 3_600_000),
    concurrency: new Concurrency(LIMITS.perVisitorConcurrent, LIMITS.globalConcurrent),
  };
}

const STATUS: Record<ErrorCode, number> = { BAD_REQUEST: 400, FORBIDDEN: 403, RATE_LIMITED: 429, BUSY: 429, NOT_CONFIGURED: 503, UNAVAILABLE: 502, TIMEOUT: 504, UPSTREAM: 502, REFUSED: 422 };

function problem(code: ErrorCode, extra?: { cookies?: string[]; retryAfter?: number }): Response {
  const h = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
  for (const c of extra?.cookies ?? []) h.append("set-cookie", c);
  if (extra?.retryAfter) h.set("retry-after", String(extra.retryAfter));
  return new Response(JSON.stringify({ error: { code } }), { status: STATUS[code], headers: h });
}

export const clientIp = (req: Request) => (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown").slice(0, 64);
const isSecure = (req: Request) => (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "")) === "https";

/** A browser always sends Origin on a cross-site POST: it must be this site. Requests without it (scripts) are throttled the same way. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host);
  } catch {
    return false;
  }
}

const BODY_KEYS = ["question", "context", "contextToken", "newConversation"];

function parseBody(text: string): { question: string; context: unknown; contextToken: unknown; newConversation: boolean } | null {
  let b: unknown;
  try {
    b = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof b !== "object" || b === null || Array.isArray(b)) return null;
  const o = b as Record<string, unknown>;
  // Anything else (a collection, a conversation id, a model, a mode...) is refused rather than ignored, so a client that tries is told.
  if (Object.keys(o).some((k) => !BODY_KEYS.includes(k))) return null;
  if (typeof o.question !== "string") return null;
  if (o.newConversation !== undefined && typeof o.newConversation !== "boolean") return null;
  const question = o.question.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (!question || question.length > LIMITS.questionChars) return null;
  return { question, context: o.context, contextToken: o.contextToken, newConversation: o.newConversation === true };
}

export function createHandlers(deps: Deps) {
  const enc = new TextEncoder();

  async function POST(req: Request): Promise<Response> {
    const cfg = deps.config;
    if (!cfg) return problem("NOT_CONFIGURED");
    if (!sameOrigin(req)) return problem("FORBIDDEN");
    if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return problem("BAD_REQUEST");
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > LIMITS.bodyBytes) return problem("BAD_REQUEST");
    const raw = await req.text();
    if (Buffer.byteLength(raw) > LIMITS.bodyBytes) return problem("BAD_REQUEST");
    const body = parseBody(raw);
    if (!body) return problem("BAD_REQUEST");
    const ctx = validateContext(body.context);
    if (!ctx.ok) return problem("BAD_REQUEST");

    // Throttle after cheap validation and before any upstream work.
    const ip = clientIp(req);
    const now = deps.now();
    if (!deps.minute.take(ip, now) || !deps.hour.take(ip, now)) return problem("RATE_LIMITED", { retryAfter: 30 });
    const release = deps.concurrency.acquire(ip);
    if (!release) return problem("BUSY", { retryAfter: 5 });

    const secure = isSecure(req);
    const cookieHeader = req.headers.get("cookie");
    let visitor = readCookie(cookieHeader, COOKIE.visitor);
    const cookies: string[] = [];
    if (!validVisitorId(visitor)) {
      visitor = newVisitorId();
      cookies.push(setCookie(COOKIE.visitor, visitor, { secure, maxAgeSeconds: 60 * 60 * 24 * 30 }));
    }
    const abort = new AbortController();
    const fail = (e: unknown): Response => {
      release();
      const code: ErrorCode = e instanceof UpstreamError ? errorCodeFor(e.status, e.code) : timedOut ? "TIMEOUT" : "UNAVAILABLE";
      deps.log({ event: "assistant.ask", ok: false, code });
      return problem(code === "NOT_CONFIGURED" ? "UNAVAILABLE" : code, { cookies });
    };
    const started = deps.now();
    let timedOut = false;
    let totalTimer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => { timedOut = true; abort.abort(); }, cfg.totalTimeoutMs);
    const stopTimer = () => { clearTimeout(totalTimer); totalTimer = undefined; };
    req.signal.addEventListener("abort", () => abort.abort(), { once: true });

    try {
      // The conversation: reuse the one this visitor was given, else start one. The browser never names it.
      let conversationId = body.newConversation ? null : verifyConversation(cfg.secret, visitor, readCookie(cookieHeader, COOKIE.conversation));
      let continued = conversationId !== null;
      const start = async (): Promise<Response> => {
        if (!conversationId) {
          conversationId = await createConversation(cfg, deps.fetch, abort.signal);
          cookies.push(setCookie(COOKIE.conversation, signConversation(cfg.secret, visitor!, conversationId), { secure, maxAgeSeconds: 60 * 60 * 24 * 7 }));
          continued = false;
        }
        // Hint from the signed token the page was rendered with (CMS-managed); without a valid one, only the allowlisted product label.
        const signed = verifyHint(cfg.secret, body.contextToken, { page: ctx.context.page, locale: ctx.context.locale });
        const question = body.question + contextHint(signed ?? productHint(ctx.context.product), body.question);
        return openAsk(cfg, deps.fetch, { question, conversationId, language: ctx.context.locale }, abort.signal);
      };
      let upstream: Response;
      try {
        upstream = await start();
      } catch (e) {
        // The stored conversation is gone upstream: begin a new one once.
        if (continued && e instanceof UpstreamError && e.status === 404) {
          conversationId = null;
          upstream = await start();
        } else throw e;
      }

      const parser = new SseParser();
      const dec = new TextDecoder();
      const reader = upstream.body!.getReader();
      let usage: UsageSummary | undefined;
      let sources = 0;
      let outcome: "done" | "error" | "cancelled" = "cancelled";
      let closed = false;
      let idle: ReturnType<typeof setTimeout> | undefined;
      const armIdle = () => { clearTimeout(idle); idle = setTimeout(() => { timedOut = true; abort.abort(); }, cfg.idleTimeoutMs); };

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (e: PublicEvent) => { if (!closed) controller.enqueue(enc.encode(encodeSse(e.type, e))); };
          armIdle();
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              armIdle();
              for (const m of parser.push(dec.decode(value, { stream: true }))) {
                let data: unknown;
                try { data = JSON.parse(m.data); } catch { continue; }
                const { event, usage: u } = mapUpstream(m.event, data);
                if (u) usage = u;
                if (!event) continue;
                if (event.type === "sources") sources = event.citations.length;
                if (event.type === "done") outcome = "done";
                if (event.type === "error") outcome = "error";
                send(event);
              }
            }
            if (outcome === "cancelled" && !abort.signal.aborted) { outcome = "error"; send({ type: "error", code: "UNAVAILABLE" }); }
          } catch {
            if (timedOut) { outcome = "error"; send({ type: "error", code: "TIMEOUT" }); }
            else if (outcome !== "cancelled") { outcome = "error"; send({ type: "error", code: "UNAVAILABLE" }); }
          } finally {
            clearTimeout(idle); stopTimer(); release();
            deps.log({ event: "assistant.ask", ok: outcome === "done", outcome, ms: deps.now() - started, continued, sources, ...usage });
            if (!closed) { closed = true; try { controller.close(); } catch { /* already closed */ } }
          }
        },
        cancel() {
          // The reader went away (Stop, navigation, closed tab): stop the upstream answer too.
          closed = true; outcome = "cancelled"; abort.abort(); reader.cancel().catch(() => {});
        },
      });

      const h = new Headers({ "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no", "x-assistant-conversation": continued ? "continued" : "new" });
      for (const c of cookies) h.append("set-cookie", c);
      return new Response(stream, { status: 200, headers: h });
    } catch (e) {
      stopTimer();
      return fail(e);
    }
  }

  async function GET(req: Request): Promise<Response> {
    const cfg = deps.config;
    const empty = () => new Response(JSON.stringify({ messages: [] }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    if (!cfg) return problem("NOT_CONFIGURED");
    const cookieHeader = req.headers.get("cookie");
    const id = verifyConversation(cfg.secret, readCookie(cookieHeader, COOKIE.visitor), readCookie(cookieHeader, COOKIE.conversation));
    if (!id) return empty();
    const ip = clientIp(req);
    if (!deps.minute.take(`restore:${ip}`, deps.now())) return problem("RATE_LIMITED", { retryAfter: 30 });
    const abort = AbortSignal.timeout(15_000);
    try {
      const rows = await getConversation(cfg, deps.fetch, id, abort);
      const messages = rows.flatMap((r) => {
        const m = r as Record<string, unknown>;
        if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || m.status === "error") return [];
        const text = m.role === "user" ? stripContextHint(m.content) : m.content;
        return [{ role: m.role, text: text.slice(0, 60_000), ...(m.role === "assistant" ? { citations: mapCitations(m.citations), stopped: m.status === "cancelled" } : {}) }];
      });
      return new Response(JSON.stringify({ messages }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    } catch (e) {
      // The conversation no longer exists upstream: forget it so the visitor starts clean.
      if (e instanceof UpstreamError && e.status === 404) {
        const h = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
        h.append("set-cookie", clearCookie(COOKIE.conversation, isSecure(req)));
        return new Response(JSON.stringify({ messages: [] }), { headers: h });
      }
      return problem(e instanceof UpstreamError ? errorCodeFor(e.status, e.code) : "UNAVAILABLE");
    }
  }

  /** "New conversation": forget the stored one. (The service keeps its own record; this adapter just stops using it.) */
  async function DELETE(req: Request): Promise<Response> {
    if (!sameOrigin(req)) return problem("FORBIDDEN");
    const h = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
    h.append("set-cookie", clearCookie(COOKIE.conversation, isSecure(req)));
    return new Response(JSON.stringify({ ok: true }), { headers: h });
  }

  return { POST, GET, DELETE };
}
