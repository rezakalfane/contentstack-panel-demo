/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHandlers, defaultLimits, type Deps } from "../../lib/assistant/handler.ts";
import { loadConfig, type AssistantConfig } from "../../lib/assistant/upstream.ts";
import { encodeSse } from "../../lib/assistant/sse.ts";

export const KEY = "knowledge_abcdef123456_" + "f".repeat(64);
export const ENV = { KNOWLEDGE_API_URL: "http://127.0.0.1:7800", KNOWLEDGE_API_KEY: KEY };
export const CONFIG = loadConfig(ENV) as AssistantConfig;
export const CTX = { page: "/en/paths/agent-builder", locale: "en", product: null, knowledgeScope: "contentstack-documentation" };

export interface Call { url: string; method: string; headers: Record<string, string>; body: unknown; signal?: AbortSignal | null }

/** A scripted stand-in for the knowledge service. Records every call. */
export function fakeUpstream(opts: {
  events?: Array<[string, unknown]> | ((body: Record<string, unknown>) => Array<[string, unknown]>);
  askStatus?: number;
  askError?: unknown;
  convs?: string[];
  getMessages?: unknown[];
  getStatus?: number;
  chunkSize?: number;
  hang?: boolean;
} = {}) {
  const calls: Call[] = [];
  let n = 0;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method: init?.method ?? "GET", headers, body, signal: init?.signal });
    if (opts.askError) throw opts.askError;
    if (url.endsWith("/v1/conversations") && init?.method === "POST") {
      const id = opts.convs?.[n] ?? `conv_${(n + 1).toString(16).padStart(4, "0")}`;
      n++;
      return Response.json({ id }, { status: 201 });
    }
    if (url.endsWith("/v1/ask")) {
      if (opts.askStatus && opts.askStatus !== 200) return Response.json({ error: { code: "X", message: `secret ${KEY} leaked` } }, { status: opts.askStatus });
      const evs = typeof opts.events === "function" ? opts.events(body) : (opts.events ?? [["done", { answer: "ok", citations: [] }]]);
      const text = evs.map(([e, d]) => encodeSse(e, d)).join("");
      const bytes = new TextEncoder().encode(text);
      const size = opts.chunkSize ?? bytes.length;
      return new Response(new ReadableStream({
        start(c) {
          for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size));
          if (!opts.hang) c.close();
          init?.signal?.addEventListener("abort", () => { try { c.error(new DOMException("aborted", "AbortError")); } catch { /* closed */ } });
        },
      }), { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    if (url.includes("/v1/conversations/")) {
      if (opts.getStatus && opts.getStatus !== 200) return Response.json({ error: { code: "CONVERSATION_NOT_FOUND" } }, { status: opts.getStatus });
      return Response.json({ messages: opts.getMessages ?? [] });
    }
    return new Response("nope", { status: 404 });
  }) as typeof fetch;
  return { f, calls, asks: () => calls.filter((c) => c.url.endsWith("/v1/ask")), creates: () => calls.filter((c) => c.url.endsWith("/v1/conversations") && c.method === "POST") };
}

export function setup(over: Partial<Deps> = {}, up = fakeUpstream()) {
  let t = 1_000_000;
  const logs: Record<string, unknown>[] = [];
  const deps: Deps = { config: CONFIG, fetch: up.f, log: (e) => logs.push(e), ...defaultLimits(), now: () => t, ...over };
  return { h: createHandlers(deps), up, logs, advance: (ms: number) => (t += ms) };
}

export function post(body: unknown, init: { cookie?: string; origin?: string; ip?: string; type?: string; signal?: AbortSignal } = {}): Request {
  const headers: Record<string, string> = { "content-type": init.type ?? "application/json", host: "localhost:3000", "x-forwarded-for": init.ip ?? "10.0.0.1" };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.origin) headers.origin = init.origin;
  return new Request("http://localhost:3000/api/assistant", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body), signal: init.signal });
}
export const q = (question = "How does Personalize work?", extra: Record<string, unknown> = {}) => ({ question, context: CTX, ...extra });

export function cookiesFrom(res: Response): string {
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !/=$/.test(c!)).join("; ");
}

export async function readAll(res: Response): Promise<{ event: string; data: any }[]> {
  const text = await res.text();
  return text.split("\n\n").filter(Boolean).map((b) => {
    const ev = /^event: (.*)$/m.exec(b)![1]!;
    return { event: ev, data: JSON.parse(/^data: (.*)$/m.exec(b)![1]!) };
  });
}
