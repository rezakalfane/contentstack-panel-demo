import { createHandlers, defaultLimits } from "@/lib/assistant/handler";
import { loadConfig } from "@/lib/assistant/upstream";

// Agentic RAG assistant adapter. Server only: it holds the knowledge-service key, fixes the collection, validates the page
// context, throttles, and forwards the answer stream. See docs/ai-1-agentic-rag.md.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const limits = defaultLimits(process.env);
const handlers = createHandlers({
  get config() {
    return loadConfig(process.env);
  },
  fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
  log: (entry) => console.info(JSON.stringify({ at: new Date().toISOString(), ...entry })),
  ...limits,
  now: () => Date.now(),
});

export const POST = handlers.POST;
export const GET = handlers.GET;
export const DELETE = handlers.DELETE;
