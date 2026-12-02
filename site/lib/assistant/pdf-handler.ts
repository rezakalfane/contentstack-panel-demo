import { COOKIE, LOCALES, type AssistantLocale } from "./constants.ts";
import { mapCitations } from "./citations.ts";
import { stripContextHint } from "./context.ts";
import { conversationHtml, exportFilename, type ExportTurn } from "./export.ts";
import { clientIp, sameOrigin } from "./handler.ts";
import { Concurrency, SlidingWindow } from "./ratelimit.ts";
import { readCookie, verifyConversation } from "./session.ts";
import { STRINGS } from "./strings.ts";
import { UpstreamError, getConversation, type AssistantConfig } from "./upstream.ts";
import { LaunchError, short } from "../pdf-browser.ts";

// PDF of an answer or of the whole conversation. This site is public, so the document is never built from text the browser sends: the
// conversation is read from the knowledge service under the signed cookie this visitor was given, and an answer is only printed if it is
// one of that conversation's own (the browser says which by sending its text, and nothing is printed when it matches none). Written against
// the Web Request/Response API with its renderer injected, so it runs (and is tested) without a browser.

export interface PdfDeps {
  config: AssistantConfig | null;
  fetch: typeof fetch;
  log: (entry: Record<string, unknown>) => void;
  perMinute: SlidingWindow;
  perHour: SlidingWindow;
  /** The print preview costs no browser: its own, much more generous, window. */
  preview: SlidingWindow;
  concurrency: Concurrency;
  now: () => number;
  /** Turns a page into a PDF. Throws LaunchError when no browser can start. */
  render: (html: string) => Promise<Uint8Array>;
  /** False when PDF files are turned off on purpose (the print preview remains). */
  enabled: () => boolean;
}

/**
 * Limits for the PDF files, generous because this is a demo: thirty a minute and three hundred an hour per visitor address, three at a time
 * each (a retry or a second window can overlap), four at a time on the server (the renders themselves go through the browser one at a time).
 * The print preview costs no render and has its own, wider window. Overridable like the ask limits: ASSISTANT_PDF_PER_MINUTE / _PER_HOUR.
 */
export function defaultPdfLimits(env: Record<string, string | undefined> = {}) {
  const n = (v: string | undefined, d: number) => (v && /^\d{1,5}$/.test(v) && Number(v) > 0 ? Number(v) : d);
  return {
    perMinute: new SlidingWindow(n(env.ASSISTANT_PDF_PER_MINUTE, 30), 60_000),
    perHour: new SlidingWindow(n(env.ASSISTANT_PDF_PER_HOUR, 300), 3_600_000),
    preview: new SlidingWindow(120, 60_000),
    concurrency: new Concurrency(3, 4),
  };
}

/** Largest request: an answer of at most 60,000 characters plus a little JSON. */
export const PDF_BODY_BYTES = 70_000;

type Code = "BAD_REQUEST" | "FORBIDDEN" | "RATE_LIMITED" | "BUSY" | "NOT_CONFIGURED" | "NOT_FOUND" | "UNAVAILABLE" | "PDF_UNAVAILABLE" | "PDF_FAILED";
const STATUS: Record<Code, number> = { BAD_REQUEST: 400, FORBIDDEN: 403, RATE_LIMITED: 429, BUSY: 429, NOT_CONFIGURED: 503, NOT_FOUND: 404, UNAVAILABLE: 502, PDF_UNAVAILABLE: 503, PDF_FAILED: 502 };

function problem(code: Code, extra?: { retryAfter?: number; detail?: string }): Response {
  const h = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
  if (extra?.retryAfter) h.set("retry-after", String(extra.retryAfter));
  return new Response(JSON.stringify({ error: { code, ...(extra?.detail ? { detail: extra.detail } : {}) } }), { status: STATUS[code], headers: h });
}

const KEYS = ["scope", "text", "format", "locale"];

function parse(raw: string): { scope: "answer" | "conversation"; text: string; format: "pdf" | "html"; locale: AssistantLocale } | null {
  let b: unknown;
  try { b = JSON.parse(raw); } catch { return null; }
  if (typeof b !== "object" || b === null || Array.isArray(b)) return null;
  const o = b as Record<string, unknown>;
  if (Object.keys(o).some((k) => !KEYS.includes(k))) return null; // anything else is refused, so a client that tries is told
  if (o.scope !== "answer" && o.scope !== "conversation") return null;
  if (o.format !== undefined && o.format !== "pdf" && o.format !== "html") return null;
  if (typeof o.locale !== "string" || !(LOCALES as readonly string[]).includes(o.locale)) return null;
  const text = typeof o.text === "string" ? o.text : "";
  if (o.scope === "answer" && (!text.trim() || text.length > 60_000)) return null;
  if (o.scope === "conversation" && o.text !== undefined) return null;
  return { scope: o.scope, text, format: o.format === "html" ? "html" : "pdf", locale: o.locale as AssistantLocale };
}

/** The finished questions and answers of a stored conversation, as the browser may see them (public citations, no context hint). */
export function turnsOf(rows: unknown[]): ExportTurn[] {
  const turns: ExportTurn[] = [];
  let question = "";
  for (const r of rows) {
    const m = r as Record<string, unknown>;
    if (typeof m.content !== "string") continue;
    if (m.role === "user") { question = stripContextHint(m.content); continue; }
    if (m.role !== "assistant" || m.status !== "complete" || !m.content.trim()) continue;
    turns.push({ question, answer: m.content.slice(0, 60_000), citations: mapCitations(m.citations) });
    question = "";
  }
  return turns;
}

export function createPdfHandler(deps: PdfDeps) {
  async function POST(req: Request): Promise<Response> {
    const cfg = deps.config;
    if (!cfg) return problem("NOT_CONFIGURED");
    if (!sameOrigin(req)) return problem("FORBIDDEN");
    if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return problem("BAD_REQUEST");
    if (Number(req.headers.get("content-length") ?? 0) > PDF_BODY_BYTES) return problem("BAD_REQUEST");
    const raw = await req.text();
    if (Buffer.byteLength(raw) > PDF_BODY_BYTES) return problem("BAD_REQUEST");
    const body = parse(raw);
    if (!body) return problem("BAD_REQUEST");

    // A request the browser has already given up on (the window was closed, a page was left) costs nothing and counts for nothing.
    if (req.signal.aborted) return new Response(null, { status: 499 });
    const ip = clientIp(req);
    const now = deps.now();
    let release: (() => void) | null;
    if (body.format === "html") {
      if (!deps.preview.take(`preview:${ip}`, now)) return problem("RATE_LIMITED", { retryAfter: 10 });
      release = () => {};
    } else {
      if (!deps.perMinute.take(`pdf:${ip}`, now) || !deps.perHour.take(`pdf:${ip}`, now)) return problem("RATE_LIMITED", { retryAfter: 30 });
      release = deps.concurrency.acquire(ip);
      if (!release) return problem("BUSY", { retryAfter: 5 });
    }
    try {
      const cookies = req.headers.get("cookie");
      const id = verifyConversation(cfg.secret, readCookie(cookies, COOKIE.visitor), readCookie(cookies, COOKIE.conversation));
      if (!id) return problem("NOT_FOUND");
      let turns: ExportTurn[];
      try {
        turns = turnsOf(await getConversation(cfg, deps.fetch, id, AbortSignal.timeout(15_000)));
      } catch (e) {
        return problem(e instanceof UpstreamError && e.status === 404 ? "NOT_FOUND" : "UNAVAILABLE");
      }
      if (body.scope === "answer") {
        const want = body.text.trim();
        const mine = turns.filter((t) => t.answer.trim() === want);
        if (!mine.length) return problem("NOT_FOUND"); // not an answer of this visitor's conversation: nothing is printed
        turns = [mine[mine.length - 1]!];
      }
      if (!turns.length) return problem("NOT_FOUND");

      const s = STRINGS[body.locale];
      const html = conversationHtml({
        turns, lang: body.locale, date: new Date(now).toLocaleDateString(body.locale),
        labels: { brand: s.brand, context: s.generalContext, sources: s.sources, exported: s.exported, noLink: s.noLink },
      });
      if (body.format === "html") {
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox allow-modals", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
      }
      if (req.signal.aborted) return new Response(null, { status: 499 }); // gave up while the conversation was being read: no render
      if (!deps.enabled()) return problem("PDF_UNAVAILABLE", { detail: "PDF generation is turned off (ASSISTANT_PDF_ENABLED=false)" });
      const started = deps.now();
      try {
        const pdf = await deps.render(html);
        deps.log({ event: "assistant.pdf", ok: true, scope: body.scope, turns: turns.length, ms: deps.now() - started });
        const name = exportFilename(turns[0]!.question, "pdf");
        return new Response(new Uint8Array(pdf), { headers: {
          "content-type": "application/pdf", "cache-control": "no-store", "x-content-type-options": "nosniff",
          "content-disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        } });
      } catch (e) {
        deps.log({ event: "assistant.pdf", ok: false, scope: body.scope, code: e instanceof LaunchError ? "PDF_UNAVAILABLE" : "PDF_FAILED" });
        return e instanceof LaunchError ? problem("PDF_UNAVAILABLE", { detail: e.tried.join(" | ").slice(0, 600) }) : problem("PDF_FAILED", { detail: short(e) });
      }
    } finally {
      release?.();
    }
  }
  return { POST };
}
