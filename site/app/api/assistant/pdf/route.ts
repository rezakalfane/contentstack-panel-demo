import { createPdfHandler, defaultPdfLimits } from "@/lib/assistant/pdf-handler";
import { loadConfig } from "@/lib/assistant/upstream";
import { renderPdf } from "@/lib/pdf-browser";

// PDF of an assistant answer or of the visitor's whole conversation. It prints from the visitor's own stored conversation (signed cookie),
// never from text the browser sends, through the same headless browser as the Solution PDF. See docs/ai-1-agentic-rag.md.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const handler = createPdfHandler({
  get config() {
    return loadConfig(process.env);
  },
  fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
  log: (entry) => console.info(JSON.stringify({ at: new Date().toISOString(), ...entry })),
  ...defaultPdfLimits(process.env),
  now: () => Date.now(),
  render: renderPdf,
  enabled: () => process.env.ASSISTANT_PDF_ENABLED !== "false",
});

export const POST = handler.POST;
