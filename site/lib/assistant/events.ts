import { mapCitations, type PublicCitation } from "./citations.ts";

// What the browser receives. Every event is built here from an allowlist of fields, so nothing the upstream adds later
// (ids, paths, traces, model names) reaches the page by accident.

export type ErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "RATE_LIMITED" | "BUSY" | "NOT_CONFIGURED" | "UNAVAILABLE" | "TIMEOUT" | "UPSTREAM" | "REFUSED";

export type PublicEvent =
  /** Retrieval progress, from what the service actually did. */
  | { type: "status"; phase: "searching"; query?: string }
  | { type: "status"; phase: "retrieved"; sources: number }
  | { type: "token"; text: string }
  /** The text shown so far was not the answer after all (the model went on to search): clear it. */
  | { type: "discard" }
  | { type: "sources"; citations: PublicCitation[] }
  | { type: "done"; answer: string; citations: PublicCitation[]; insufficient: boolean; truncated: boolean }
  | { type: "error"; code: ErrorCode };

export interface UsageSummary {
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  calls?: number;
}

const str = (v: unknown, max: number): string | undefined => (typeof v === "string" ? v.slice(0, max) : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);

/** Token and cost numbers only (never content), for the server log. */
export function usageOf(raw: unknown): UsageSummary | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const u = raw as Record<string, unknown>;
  const cost = typeof u.cost === "object" && u.cost !== null ? (u.cost as Record<string, unknown>) : {};
  return { inputTokens: num(u.inputTokens), outputTokens: num(u.outputTokens), calls: num(u.calls), costUsd: num(cost.total) ?? num(cost.usd) ?? num(cost.amount) };
}

/** HTTP status and code of an upstream failure, as a code for the browser. The upstream message is never forwarded. */
export function errorCodeFor(status: number, code?: string): ErrorCode {
  if (status === 429) return "RATE_LIMITED";
  if (status === 401 || status === 403) return "NOT_CONFIGURED";
  if (status === 408 || status === 504) return "TIMEOUT";
  if (code === "INSUFFICIENT_EVIDENCE" || code === "REFUSED") return "REFUSED";
  if (status === 400 || status === 404 || status === 422) return "UPSTREAM";
  return "UNAVAILABLE";
}

/**
 * One upstream event -> zero or one browser event. Unknown event types are ignored, so a newer service cannot break the page.
 * `usage` is returned separately for logging.
 */
export function mapUpstream(name: string, data: unknown): { event?: PublicEvent; usage?: UsageSummary } {
  if (typeof data !== "object" || data === null) return {};
  const d = data as Record<string, unknown>;
  switch (name) {
    case "tool_call": {
      const args = typeof d.arguments === "object" && d.arguments !== null ? (d.arguments as Record<string, unknown>) : {};
      return { event: { type: "status", phase: "searching", query: str(args.query, 160) } };
    }
    case "tool_result":
      return { event: { type: "status", phase: "retrieved", sources: num(d.sources) ?? 0 } };
    case "sources":
      return { event: { type: "sources", citations: mapCitations(d.citations) } };
    case "token": {
      const text = str(d.text, 20_000);
      return text ? { event: { type: "token", text } } : {};
    }
    case "discard":
      return { event: { type: "discard" } };
    case "done":
      return {
        usage: usageOf(d.usage),
        event: {
          type: "done",
          answer: str(d.answer, 60_000) ?? "",
          citations: mapCitations(d.citations),
          insufficient: d.insufficientEvidence === true,
          truncated: d.truncated === true,
        },
      };
    case "error":
      return { event: { type: "error", code: errorCodeFor(typeof d.status === "number" ? d.status : 502, typeof d.code === "string" ? d.code : undefined) } };
    default:
      return {};
  }
}
