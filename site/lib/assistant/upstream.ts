import { COLLECTION_ID, LIMITS } from "./constants.ts";
import { secretFrom } from "./session.ts";

// The only code that talks to the knowledge service. The key and the collection come from server configuration; nothing here
// takes a collection, provider, model or key from a request.

export interface AssistantConfig {
  baseUrl: string;
  apiKey: string;
  provider: string;
  model: string;
  mode: "agentic" | "standard";
  seed: boolean;
  secret: Buffer;
  totalTimeoutMs: number;
  idleTimeoutMs: number;
}

type Env = Record<string, string | undefined>;

/** Reads the server environment. Null when the key is missing: the endpoint then answers 503 and nothing is sent anywhere. */
export function loadConfig(env: Env): AssistantConfig | null {
  const apiKey = env.KNOWLEDGE_API_KEY?.trim();
  const baseUrl = env.KNOWLEDGE_API_URL?.trim().replace(/\/+$/, "");
  const secret = secretFrom({ ASSISTANT_COOKIE_SECRET: env.ASSISTANT_COOKIE_SECRET, KNOWLEDGE_API_KEY: apiKey });
  if (!apiKey || !baseUrl || !secret) return null;
  const ms = (v: string | undefined, d: number) => (v && /^\d{3,7}$/.test(v) ? Number(v) : d);
  return {
    baseUrl,
    apiKey,
    // Pinned here because the service's own default may be a paid provider. Override only deliberately.
    provider: env.KNOWLEDGE_ASK_PROVIDER?.trim() || "ollama",
    model: env.KNOWLEDGE_ASK_MODEL?.trim() || "qwen3.5:4b",
    mode: env.KNOWLEDGE_ASK_MODE === "standard" ? "standard" : "agentic",
    seed: env.KNOWLEDGE_ASK_SEED !== "false",
    secret,
    totalTimeoutMs: ms(env.KNOWLEDGE_TIMEOUT_MS, LIMITS.totalTimeoutMs),
    idleTimeoutMs: ms(env.KNOWLEDGE_IDLE_TIMEOUT_MS, LIMITS.idleTimeoutMs),
  };
}

/** Whether the assistant should be offered at all. False when the knowledge service is not configured here, or when ASSISTANT_ENABLED=false
 *  (a hosted copy that cannot reach the service: the Ask AI button, entry card and panel are then not rendered). */
export function assistantAvailable(env: Env): boolean {
  return env.ASSISTANT_ENABLED?.trim().toLowerCase() !== "false" && loadConfig(env) !== null;
}

const headers = (c: AssistantConfig, extra?: Record<string, string>) => ({ authorization: `Bearer ${c.apiKey}`, ...extra });

export class UpstreamError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, code?: string) {
    super(`upstream ${status}${code ? ` ${code}` : ""}`);
    this.status = status;
    this.code = code;
  }
}

async function fail(res: Response): Promise<never> {
  let code: string | undefined;
  try {
    const j = (await res.json()) as { error?: { code?: unknown } };
    if (typeof j.error?.code === "string") code = j.error.code;
  } catch {
    /* body is not JSON: only the status matters */
  }
  throw new UpstreamError(res.status, code);
}

export async function createConversation(c: AssistantConfig, f: typeof fetch, signal: AbortSignal): Promise<string> {
  const res = await f(`${c.baseUrl}/v1/conversations`, {
    method: "POST",
    headers: headers(c, { "content-type": "application/json" }),
    body: JSON.stringify({ collections: [COLLECTION_ID], title: "Launchpad assistant" }),
    signal,
  });
  if (!res.ok) return fail(res);
  const id = ((await res.json()) as { id?: unknown }).id;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new UpstreamError(502, "BAD_CONVERSATION");
  return id;
}

/** Opens the answer stream. A failure before the first event is an UpstreamError; later failures arrive as `error` events. */
export async function openAsk(c: AssistantConfig, f: typeof fetch, args: { question: string; conversationId: string; language: string }, signal: AbortSignal): Promise<Response> {
  const body = {
    question: args.question,
    collections: [COLLECTION_ID],
    conversationId: args.conversationId,
    language: args.language,
    provider: c.provider,
    model: c.model,
    mode: c.mode,
    ...(c.mode === "agentic" ? { seed: c.seed } : {}),
    stream: true,
  };
  const res = await f(`${c.baseUrl}/v1/ask`, { method: "POST", headers: headers(c, { "content-type": "application/json", accept: "text/event-stream" }), body: JSON.stringify(body), signal });
  if (!res.ok) return fail(res);
  if (!res.body) throw new UpstreamError(502, "NO_BODY");
  return res;
}

export async function getConversation(c: AssistantConfig, f: typeof fetch, id: string, signal: AbortSignal): Promise<unknown[]> {
  const res = await f(`${c.baseUrl}/v1/conversations/${encodeURIComponent(id)}?limit=${LIMITS.restoreMessages}`, { headers: headers(c), signal });
  if (!res.ok) return fail(res);
  const j = (await res.json()) as { messages?: unknown };
  return Array.isArray(j.messages) ? j.messages : [];
}
