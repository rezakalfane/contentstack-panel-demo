// Optional AI reading of the brief (server only). The model sees the CURRENT form and the user's sentence and returns the new value of
// each field (null = leave it). Everything it returns is validated again here: unknown industries, locale codes outside Contentstack's
// list and out-of-range numbers are dropped. The caller falls back to the rules parser on any failure.
import { ARCHETYPES, type ArchetypeId } from "./archetypes.ts";
import { PLAN, type SolutionInput } from "./blueprint.ts";
import { sanitize } from "./encode.ts";
import { isLocaleCode, normalizeLocale } from "./locales.ts";

export const AI_MODEL_DEFAULT = "gpt-6-luna";
const nullable = (t: object) => ({ anyOf: [t, { type: "null" }] });
const bool = nullable({ type: "boolean" });

export const AI_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["client", "brands", "masterLocale", "locales", "features", "hosting", "estimate", "content", "notes"],
  properties: {
    client: nullable({ type: "string" }),
    brands: nullable({ type: "array", items: { type: "object", additionalProperties: false, required: ["name", "industry"], properties: { name: { type: "string" }, industry: { type: "string", enum: Object.keys(ARCHETYPES) } } } }),
    masterLocale: nullable({ type: "string" }),
    locales: nullable({ type: "array", items: { type: "string" } }),
    features: { type: "object", additionalProperties: false, required: ["personalize", "lytics", "agents", "brandKit", "dam", "governance"], properties: { personalize: bool, lytics: bool, agents: bool, brandKit: bool, dam: bool, governance: bool } },
    hosting: nullable({ type: "string", enum: ["vercel", "launch"] }),
    estimate: nullable({ type: "string", enum: ["demo", "live"] }),
    content: { type: "object", additionalProperties: false, required: ["products", "collections", "stories"], properties: { products: nullable({ type: "integer" }), collections: nullable({ type: "integer" }), stories: nullable({ type: "integer" }) } },
    notes: { type: "array", items: { type: "string" } },
  },
} as const;

export const SYSTEM = `You fill in a form for a Contentstack solution builder from a short brief. You receive the CURRENT form (JSON) and the user's sentence.
Return the NEW value for every field the sentence changes, and null for fields it does not mention (null means: leave as is). Edits like "add German" or "no agents" change only that part. But when the sentence describes the client ("a fashion retailer with 3 brands"), that description applies to EVERY brand: set the industry on all of them and replace placeholder brand names with neutral ones ("Brand 1", "Brand 2"...) unless real names are given.
Fields: client (a proper name only, never a description), brands (the FULL list when the brand count, names or industry change: {name, industry}; industries: ${Object.keys(ARCHETYPES).join(", ")}; invent neutral names like "Brand 2" when none are given), masterLocale and locales (Contentstack codes such as en-us, fr-fr, it-it, de-de; masterLocale is the first language; locales is the FULL list of the others), features (personalize, lytics, agents, brandKit, dam, governance: true or false, null if unmentioned; lytics needs personalize; "classic", "traditional" or "without much AI" means agents, brandKit, lytics AND personalize off; "strong CMS" or "workflow" means governance on; assets means dam), hosting (vercel or launch), estimate (demo for a showcase or pitch, live for production delivery), content (products, collections, stories per brand).
In notes, write at most 4 short plain sentences saying what you changed and any assumption (for example "en taken as en-us"). Never invent facts about the client.`;

export interface AiOutput {
  client: string | null; brands: { name: string; industry: string }[] | null; masterLocale: string | null; locales: string[] | null;
  features: Record<"personalize" | "lytics" | "agents" | "brandKit" | "dam" | "governance", boolean | null>;
  hosting: "vercel" | "launch" | null; estimate: "demo" | "live" | null; content: Record<"products" | "collections" | "stories", number | null>; notes: string[];
}

/** Merge a model answer into the current form, validating every value. Returns only what changed. */
export function applyAi(current: SolutionInput, out: AiOutput): { changes: Partial<SolutionInput>; notes: string[] } {
  const notes: string[] = [];
  const next: SolutionInput = structuredClone(current);
  if (typeof out.client === "string" && out.client.trim()) next.client = out.client.trim().slice(0, 80);
  if (Array.isArray(out.brands) && out.brands.length) {
    const brands = out.brands.filter((b) => b && b.industry in ARCHETYPES).slice(0, PLAN.stacks - PLAN.stacksUsed).map((b) => ({ name: String(b.name || "Brand").slice(0, 40), archetype: b.industry as ArchetypeId }));
    if (brands.length) next.brands = brands;
    if (out.brands.length > PLAN.stacks - PLAN.stacksUsed) notes.push(`Brands capped at ${PLAN.stacks - PLAN.stacksUsed}: the trial has ${PLAN.stacks - PLAN.stacksUsed} free stacks`);
  }
  if (typeof out.masterLocale === "string" && out.masterLocale) {
    if (isLocaleCode(out.masterLocale)) next.masterLocale = normalizeLocale(out.masterLocale);
    else notes.push(`Ignored "${out.masterLocale}": not a Contentstack locale code`);
  }
  if (Array.isArray(out.locales)) {
    const good = out.locales.filter((l) => typeof l === "string" && isLocaleCode(l)).map(normalizeLocale);
    const bad = out.locales.filter((l) => typeof l !== "string" || !isLocaleCode(l));
    if (bad.length) notes.push(`Ignored ${bad.map((l) => `"${l}"`).join(", ")}: not Contentstack locale codes`);
    next.locales = [...new Set(good)].filter((l) => l !== next.masterLocale);
  }
  for (const k of Object.keys(next.features) as (keyof SolutionInput["features"])[]) if (typeof out.features?.[k] === "boolean") next.features[k] = out.features[k] as boolean;
  if (next.features.lytics && !next.features.personalize) next.features.lytics = false;
  if (out.hosting === "vercel" || out.hosting === "launch") next.hosting = out.hosting;
  if (out.estimate === "demo" || out.estimate === "live") next.estimate = out.estimate;
  for (const k of ["products", "collections", "stories"] as const) if (typeof out.content?.[k] === "number") next.content[k] = out.content[k] as number;
  const safe = sanitize(next); // clamps numbers and drops anything malformed
  const changes: Partial<SolutionInput> = {};
  for (const k of Object.keys(safe) as (keyof SolutionInput)[]) if (JSON.stringify(safe[k]) !== JSON.stringify(current[k])) (changes as Record<string, unknown>)[k] = safe[k];
  return { changes, notes: [...(Array.isArray(out.notes) ? out.notes.filter((n) => typeof n === "string").slice(0, 4) : []), ...notes] };
}

export async function parseWithAi(opts: { text: string; current: SolutionInput; apiKey: string; model?: string; fetchImpl?: typeof fetch; signal?: AbortSignal }): Promise<{ changes: Partial<SolutionInput>; notes: string[]; usage?: unknown }> {
  const f = opts.fetchImpl ?? fetch;
  const res = await f("https://api.openai.com/v1/responses", {
    method: "POST", signal: opts.signal,
    headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model ?? AI_MODEL_DEFAULT, reasoning: { effort: "low" }, max_output_tokens: 1200,
      input: [{ role: "system", content: SYSTEM }, { role: "user", content: `CURRENT FORM:\n${JSON.stringify(opts.current)}\n\nSENTENCE:\n${opts.text}` }],
      text: { format: { type: "json_schema", name: "solution_form", schema: AI_SCHEMA, strict: true } },
    }),
  });
  if (!res.ok) throw new Error(`AI request failed (HTTP ${res.status})`);
  const data = (await res.json()) as { output?: { content?: { type: string; text?: string }[] }[]; usage?: unknown };
  const text = data.output?.flatMap((o) => o.content ?? []).find((c) => c.type === "output_text")?.text;
  if (!text) throw new Error("AI answered without text");
  return { ...applyAi(opts.current, JSON.parse(text) as AiOutput), usage: data.usage };
}
