import type { PublicCitation } from "./citations.ts";
import type { ErrorCode, PublicEvent } from "./events.ts";

// The conversation as the panel shows it. A pure reducer, so streaming, discard and stop behaviour can be tested without a browser.

export type Progress = { searches: string[]; sources: number; writing: boolean };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "context";
  text: string;
  citations?: PublicCitation[];
  /** streaming: still being written; done: complete; stopped: the visitor stopped it; error: it failed (`error` says how). */
  status?: "streaming" | "done" | "stopped" | "error";
  error?: ErrorCode | "NETWORK";
  progress?: Progress;
  insufficient?: boolean;
  truncated?: boolean;
}

export const newAssistantMessage = (id: string): ChatMessage => ({ id, role: "assistant", text: "", status: "streaming", progress: { searches: [], sources: 0, writing: false } });

export function applyEvent(m: ChatMessage, e: PublicEvent): ChatMessage {
  const p = m.progress ?? { searches: [], sources: 0, writing: false };
  switch (e.type) {
    case "status":
      if (e.phase === "searching") return { ...m, progress: { ...p, searches: e.query && !p.searches.includes(e.query) ? [...p.searches, e.query] : p.searches } };
      return { ...m, progress: { ...p, sources: Math.max(p.sources, e.sources) } };
    case "token":
      return { ...m, text: m.text + e.text, progress: { ...p, writing: true } };
    case "discard":
      return { ...m, text: "", progress: { ...p, writing: false } };
    case "sources":
      return { ...m, progress: { ...p, sources: Math.max(p.sources, e.citations.length) } };
    case "done":
      // The final answer replaces what was streamed: it is the one whose citation markers were checked.
      return { ...m, text: e.answer || m.text, citations: e.citations, status: "done", insufficient: e.insufficient, truncated: e.truncated };
    case "error":
      return { ...m, status: "error", error: e.code };
  }
}

/** Stop pressed: keep what was shown and mark it, unless the answer had already finished. */
export const stopMessage = (m: ChatMessage): ChatMessage => (m.status === "streaming" ? { ...m, status: "stopped" } : m);

/**
 * Route changes. `announced` is the context last shown to the visitor (undefined before the first page settles). A move to a
 * different context while a conversation exists adds a "now viewing" marker; nothing else changes.
 */
export function contextChange(announced: string | null | undefined, next: string | null, hasQuestion: boolean): { announce: boolean; announced: string | null } {
  if (announced === undefined || announced === next) return { announce: false, announced: next };
  return { announce: hasQuestion, announced: next };
}

/** Appends a marker. Every earlier message is the same object as before: history is never rewritten. */
export const withContextNote = (messages: ChatMessage[], id: string, text: string): ChatMessage[] => [...messages, { id, role: "context", text }];
