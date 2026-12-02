import { parseWithAi, AI_MODEL_DEFAULT } from "@/lib/solution-builder/ai";
import { DEFAULT_INPUT } from "@/lib/solution-builder/blueprint";
import { sanitize } from "@/lib/solution-builder/encode";
import { parseBrief } from "@/lib/solution-builder/parse";

// Reads a sentence about the client and returns form changes. With OPENAI_API_KEY set (server only, local) it asks gpt-6-luna at low
// reasoning effort; without a key, or on any failure, it uses the deterministic rules. The key never reaches the browser.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const enabled = () => process.env.SOLUTION_AI_ENABLED !== "false" && !!process.env.OPENAI_API_KEY;

export async function GET() {
  return Response.json({ ai: enabled(), model: enabled() ? process.env.SOLUTION_AI_MODEL ?? AI_MODEL_DEFAULT : null });
}

export async function POST(request: Request) {
  let body: { text?: unknown; current?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 800) : "";
  if (!text) return Response.json({ error: "Write a sentence about the client" }, { status: 400 });
  const current = body.current ? sanitize(body.current) : DEFAULT_INPUT;
  if (enabled()) {
    try {
      const ai = await parseWithAi({ text, current, apiKey: process.env.OPENAI_API_KEY!, model: process.env.SOLUTION_AI_MODEL, signal: AbortSignal.timeout(45000) });
      console.info(JSON.stringify({ at: new Date().toISOString(), route: "solution-parse", source: "ai", usage: ai.usage }));
      return Response.json({ source: "ai", model: process.env.SOLUTION_AI_MODEL ?? AI_MODEL_DEFAULT, changes: ai.changes, notes: ai.notes, matched: Object.keys(ai.changes).length > 0 });
    } catch (e) {
      const rules = parseBrief(text, current);
      return Response.json({ source: "rules", fallbackReason: e instanceof Error ? e.message : "AI failed", changes: rules.changes, notes: rules.notes, matched: rules.matched });
    }
  }
  const rules = parseBrief(text, current);
  return Response.json({ source: "rules", changes: rules.changes, notes: rules.notes, matched: rules.matched });
}
