// Input <-> URL-safe string, so the report page (and the PDF script) can rebuild the same blueprint.
import { ARCHETYPES, type ArchetypeId } from "./archetypes.ts";
import { DEFAULT_INPUT, type SolutionInput } from "./blueprint.ts";

const str = (v: unknown, d: string, max = 80) => (typeof v === "string" && v.trim() ? v.slice(0, max) : d);
const int = (v: unknown, d: number, lo: number, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** Coerce anything (an old or hand-edited link) into a safe input; unknown industries are dropped. */
export function sanitize(raw: unknown): SolutionInput {
  const v = obj(raw);
  const d = DEFAULT_INPUT;
  const brands = Array.isArray(v.brands)
    ? v.brands.map(obj).filter((b) => typeof b.archetype === "string" && b.archetype in ARCHETYPES).slice(0, 10).map((b) => ({ name: str(b.name, "Brand", 40), archetype: b.archetype as ArchetypeId }))
    : d.brands;
  const f = obj(v.features);
  const c = obj(v.content);
  const g = obj(v.generation);
  return {
    client: str(v.client, d.client),
    brands: brands.length ? brands : d.brands,
    masterLocale: str(v.masterLocale, d.masterLocale, 10),
    locales: Array.isArray(v.locales) ? v.locales.filter((l): l is string => typeof l === "string").slice(0, 25).map((l) => l.slice(0, 10)) : d.locales,
    features: { personalize: bool(f.personalize, d.features.personalize), lytics: bool(f.lytics, d.features.lytics), agents: bool(f.agents, d.features.agents), brandKit: bool(f.brandKit, d.features.brandKit), dam: bool(f.dam, d.features.dam), governance: bool(f.governance, d.features.governance) },
    hosting: v.hosting === "launch" ? "launch" : "vercel",
    content: { products: int(c.products, d.content.products, 1, 50), collections: int(c.collections, d.content.collections, 0, 20), stories: int(c.stories, d.content.stories, 0, 20) },
    estimate: v.estimate === "live" ? "live" : "demo",
    generation: { model: str(g.model, d.generation.model, 40), effort: g.effort === "low" || g.effort === "medium" || g.effort === "high" ? g.effort : d.generation.effort },
  };
}

export function encodeInput(input: SolutionInput): string {
  const json = JSON.stringify(input);
  const b64 = typeof btoa === "function" ? btoa(unescape(encodeURIComponent(json))) : Buffer.from(json, "utf8").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeInput(s: string | undefined | null): SolutionInput {
  if (!s) return DEFAULT_INPUT;
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof atob === "function" ? decodeURIComponent(escape(atob(b64))) : Buffer.from(b64, "base64").toString("utf8");
    return sanitize(JSON.parse(json));
  } catch {
    return DEFAULT_INPUT;
  }
}
