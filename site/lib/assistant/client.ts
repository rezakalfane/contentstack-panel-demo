import type { PageContext } from "./context.ts";
import type { ErrorCode, PublicEvent } from "./events.ts";
import { SseParser } from "./sse.ts";
import type { PublicCitation } from "./citations.ts";

// The browser side of the adapter protocol: POST a question, read the event stream.

export interface RestoredMessage { role: "user" | "assistant"; text: string; citations?: PublicCitation[]; stopped?: boolean }

export async function ask(args: { question: string; context: PageContext; contextToken?: string; newConversation: boolean; signal: AbortSignal; onEvent: (e: PublicEvent) => void }, f: typeof fetch = fetch): Promise<void> {
  let res: Response;
  try {
    res = await f("/api/assistant", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: args.question, context: args.context, ...(args.contextToken ? { contextToken: args.contextToken } : {}), newConversation: args.newConversation }),
      signal: args.signal,
      credentials: "same-origin",
    });
  } catch {
    if (args.signal.aborted) return;
    args.onEvent({ type: "error", code: "NETWORK" as ErrorCode });
    return;
  }
  if (!res.ok || !res.body) {
    let code: ErrorCode = "UNAVAILABLE";
    try { code = ((await res.json()) as { error?: { code?: ErrorCode } }).error?.code ?? code; } catch { /* keep the default */ }
    args.onEvent({ type: "error", code });
    return;
  }
  const parser = new SseParser();
  const dec = new TextDecoder();
  const reader = res.body.getReader();
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const m of parser.push(dec.decode(value, { stream: true }))) {
        try {
          const e = JSON.parse(m.data) as PublicEvent;
          if (e.type === "done" || e.type === "error") finished = true;
          args.onEvent(e);
        } catch { /* a malformed event is skipped */ }
      }
    }
  } catch {
    if (args.signal.aborted) return;
  }
  if (!finished && !args.signal.aborted) args.onEvent({ type: "error", code: "NETWORK" as ErrorCode });
}

export async function restore(signal?: AbortSignal, f: typeof fetch = fetch): Promise<RestoredMessage[] | null> {
  try {
    const res = await f("/api/assistant", { credentials: "same-origin", signal, cache: "no-store" });
    if (!res.ok) return null;
    const j = (await res.json()) as { messages?: RestoredMessage[] };
    return Array.isArray(j.messages) ? j.messages : [];
  } catch {
    return null;
  }
}

export async function forgetConversation(f: typeof fetch = fetch): Promise<void> {
  try { await f("/api/assistant", { method: "DELETE", credentials: "same-origin" }); } catch { /* the next question starts a new conversation anyway */ }
}
