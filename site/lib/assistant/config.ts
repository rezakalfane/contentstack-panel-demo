import { PRODUCTS, type AssistantLocale, type Product } from "./constants.ts";
import { STRINGS } from "./strings.ts";
import { suggestionsFor } from "./suggestions.ts";

// Contentstack-managed contextual configuration (AI-2). Pure functions: sanitise untrusted CMS values, then resolve them in a
// fixed order. Precedence, field by field:
//   1. the page's own configuration (page.assistant)
//   2. the global defaults (site_settings.assistant)
//   3. safe application defaults (strings.ts and suggestions.ts)
// A field that is missing or empty after sanitising falls through to the next layer. Locale is handled before this code:
// the Delivery API already returns the requested locale, falling back to the master locale for unlocalised entries.

/** What Contentstack delivers for the `assistant_configuration` global field. Everything here is untrusted. */
export interface RawAssistantConfig {
  enabled?: boolean | null;
  welcome_title?: unknown;
  welcome_description?: unknown;
  suggested_questions?: unknown;
  context_label?: unknown;
  context_summary?: unknown;
  documentation_topics?: unknown;
  assistant_cta_label?: unknown;
}

/** What the panel shows. Plain text only: it is rendered as text, never as HTML or Markdown. */
export interface AssistantUi {
  enabled: boolean;
  welcomeTitle: string;
  welcomeDescription: string;
  suggestions: string[];
  contextLabel: string | null;
  contextSummary: string | null;
  ctaLabel: string | null;
}

/** What may travel to the retrieval step (signed by the server, see context-token.ts). Strictly bounded. */
export interface RetrievalHint {
  label: string | null;
  topics: string[];
}

export interface ResolvedAssistant {
  ui: AssistantUi;
  hint: RetrievalHint;
}

export const CONFIG_LIMITS = {
  title: 80,
  description: 280,
  summary: 300,
  question: 160,
  questions: 6,
  label: 60,
  cta: 40,
  topic: 40,
  topics: 6,
} as const;

/** Phrases that read as instructions to a model. Hint values containing one are dropped, not rewritten. */
const INSTRUCTION_LIKE = /\b(ignore|disregard|forget|override|bypass|jailbreak|system prompt|instruction|you must|you are now|act as)\b/i;

/** Display text: no markup, no control characters, one line of single spaces, bounded. Null when nothing is left. */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v
    .replace(/<[^>]*>/g, " ") // markup is not supported: it is removed, not interpreted
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max).trimEnd() : s;
}

/** A phrase for the retrieval hint: letters, digits, spaces and a few separators only. No quotes, brackets, colons or newlines. */
export function cleanHintPhrase(v: unknown, max: number): string | null {
  const t = cleanText(v, max * 2);
  if (!t) return null;
  const s = t.replace(/[^\p{L}\p{N} .,&/+#'-]/gu, " ").replace(/\s+/g, " ").trim();
  if (!s || INSTRUCTION_LIKE.test(s)) return null;
  return s.length > max ? s.slice(0, max).trimEnd() : s;
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []);

function cleanList(v: unknown, max: number, count: number, clean: (x: unknown, m: number) => string | null): string[] {
  const out: string[] = [];
  for (const x of list(v)) {
    const c = clean(x, max);
    if (c && !out.some((o) => o.toLowerCase() === c.toLowerCase())) out.push(c);
    if (out.length >= count) break;
  }
  return out;
}

/** The first of the layers that has a usable value. */
const first = <T>(...values: Array<T | null | undefined>): T | null => values.find((v) => v !== null && v !== undefined) ?? null;
const firstList = (...lists: string[][]): string[] => lists.find((l) => l.length > 0) ?? [];

export interface ResolveInput {
  locale: AssistantLocale;
  /** The product the page is about, derived from its URL (never from CMS). */
  product: Product | null;
  page?: RawAssistantConfig | null;
  defaults?: RawAssistantConfig | null;
}

export function resolveAssistantConfig({ locale, product, page, defaults }: ResolveInput): ResolvedAssistant {
  const p = page ?? {};
  const g = defaults ?? {};
  const s = STRINGS[locale];
  const productName = product ? PRODUCTS[product].replace("Contentstack ", "") : null;

  const title = (x: RawAssistantConfig) => cleanText(x.welcome_title, CONFIG_LIMITS.title);
  const desc = (x: RawAssistantConfig) => cleanText(x.welcome_description, CONFIG_LIMITS.description);
  const questions = (x: RawAssistantConfig) => cleanList(x.suggested_questions, CONFIG_LIMITS.question, CONFIG_LIMITS.questions, cleanText);
  const label = (x: RawAssistantConfig) => cleanText(x.context_label, CONFIG_LIMITS.label);
  const hintLabel = (x: RawAssistantConfig) => cleanHintPhrase(x.context_label, CONFIG_LIMITS.label);
  const topics = (x: RawAssistantConfig) => cleanList(x.documentation_topics, CONFIG_LIMITS.topic, CONFIG_LIMITS.topics, cleanHintPhrase);

  // `enabled` is an explicit switch: only a boolean counts. A page value beats the default; missing means "on".
  const enabled = typeof p.enabled === "boolean" ? p.enabled : typeof g.enabled === "boolean" ? g.enabled : true;

  const contextLabel = first(label(p), label(g), product ? PRODUCTS[product] : null);
  const ui: AssistantUi = {
    enabled,
    welcomeTitle: first(title(p), title(g), productName ? s.welcomeTitleProduct.replace("{name}", productName) : s.welcomeTitle)!,
    welcomeDescription: first(desc(p), desc(g), s.welcomeBody)!,
    suggestions: firstList(questions(p), questions(g), suggestionsFor(product, locale)),
    contextLabel,
    contextSummary: first(cleanText(p.context_summary, CONFIG_LIMITS.summary), cleanText(g.context_summary, CONFIG_LIMITS.summary)),
    ctaLabel: first(cleanText(p.assistant_cta_label, CONFIG_LIMITS.cta), cleanText(g.assistant_cta_label, CONFIG_LIMITS.cta)),
  };
  const hint: RetrievalHint = {
    label: first(hintLabel(p), hintLabel(g), product ? PRODUCTS[product] : null),
    topics: firstList(topics(p), topics(g)),
  };
  return { ui, hint };
}

/** A resolved configuration is only ever merged on top of safe defaults, so a malformed object from anywhere is repaired, not trusted. */
export function safeUi(u: unknown, locale: AssistantLocale): AssistantUi {
  const o = (u && typeof u === "object" ? u : {}) as Partial<AssistantUi>;
  const base = resolveAssistantConfig({ locale, product: null }).ui;
  return {
    enabled: typeof o.enabled === "boolean" ? o.enabled : true,
    welcomeTitle: cleanText(o.welcomeTitle, CONFIG_LIMITS.title) ?? base.welcomeTitle,
    welcomeDescription: cleanText(o.welcomeDescription, CONFIG_LIMITS.description) ?? base.welcomeDescription,
    suggestions: cleanList(o.suggestions, CONFIG_LIMITS.question, CONFIG_LIMITS.questions, cleanText),
    contextLabel: cleanText(o.contextLabel, CONFIG_LIMITS.label),
    contextSummary: cleanText(o.contextSummary, CONFIG_LIMITS.summary),
    ctaLabel: cleanText(o.ctaLabel, CONFIG_LIMITS.cta),
  };
}
