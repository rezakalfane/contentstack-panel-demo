import type { RetrievalHint } from "./config.ts";
import { KNOWLEDGE_SCOPE, LIMITS, LOCALES, PRODUCTS, type AssistantLocale, type Product } from "./constants.ts";

export type PageType = "home" | "product" | "path" | "event" | "playbooks" | "other";

export interface PageContext {
  page: string;
  locale: AssistantLocale;
  pageType: PageType;
  product: Product | null;
  knowledgeScope: typeof KNOWLEDGE_SCOPE;
}

const PRODUCT_IDS = Object.keys(PRODUCTS) as Product[];
/** `/en`, `/en/paths/agent-builder`, `/de/playbooks`: a locale, then lowercase path segments. Nothing else (no query, no hash). */
const PAGE = /^\/(en|de|fr)(\/[a-z0-9][a-z0-9_-]*)*$/;

/** Which product a page is about. A small rule list, shared by the browser (to pick suggestions) and the server (to check the claim). */
export function productFromPath(page: string): Product | null {
  const p = page.toLowerCase();
  if (/(^|[/-])personali[sz]/.test(p)) return "personalize";
  if (/visual-?editor/.test(p)) return "visual-editor";
  if (/(^|[/-])automate/.test(p)) return "automate";
  return null;
}

/** What kind of page a path is. Derived from the URL only, on both sides. */
export function pageTypeOf(page: string): PageType {
  const rest = page.replace(/^\/(en|de|fr)/, "");
  if (rest === "") return "home";
  if (/^\/products(\/|$)/.test(rest)) return "product";
  if (/^\/paths(\/|$)/.test(rest)) return "path";
  if (/^\/events(\/|$)/.test(rest)) return "event";
  if (/^\/playbooks(\/|$)/.test(rest)) return "playbooks";
  return "other";
}

export type ContextResult = { ok: true; context: PageContext } | { ok: false; reason: string };

/**
 * Validates the context the browser sent. It only ever narrows: unknown values are refused, and the server derives the product
 * from the page itself, so a request cannot claim a product its page does not have. The result is plain data for the server:
 * it is never placed in a system prompt and never selects a collection.
 */
export function validateContext(input: unknown): ContextResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { ok: false, reason: "context must be an object" };
  const c = input as Record<string, unknown>;
  const extra = Object.keys(c).filter((k) => !["page", "locale", "pageType", "product", "knowledgeScope"].includes(k));
  if (extra.length) return { ok: false, reason: "unknown context field" };
  if (typeof c.page !== "string" || c.page.length > LIMITS.pathChars) return { ok: false, reason: "invalid page" };
  const m = PAGE.exec(c.page);
  if (!m) return { ok: false, reason: "invalid page" };
  if (typeof c.locale !== "string" || !(LOCALES as readonly string[]).includes(c.locale)) return { ok: false, reason: "invalid locale" };
  if (m[1] !== c.locale) return { ok: false, reason: "locale does not match page" };
  if (c.knowledgeScope !== KNOWLEDGE_SCOPE) return { ok: false, reason: "invalid knowledgeScope" };
  const pageType = pageTypeOf(c.page);
  if (c.pageType !== undefined && c.pageType !== pageType) return { ok: false, reason: "pageType does not match page" };
  const product = productFromPath(c.page);
  if (c.product !== null && c.product !== undefined) {
    if (typeof c.product !== "string" || !PRODUCT_IDS.includes(c.product as Product)) return { ok: false, reason: "invalid product" };
    if (c.product !== product) return { ok: false, reason: "product does not match page" };
  } else if (product !== null && c.product !== undefined) {
    return { ok: false, reason: "product does not match page" };
  }
  return { ok: true, context: { page: c.page, locale: c.locale as AssistantLocale, pageType, product, knowledgeScope: KNOWLEDGE_SCOPE } };
}

/**
 * The sentence the server may append to a question: a bounded, parenthesised hint for retrieval. It never replaces the question
 * (the question always comes first and unchanged), carries no instruction, and is omitted when the question already names the
 * context. The label and topics come from a signed token or from the product allowlist, never from request text.
 */
export function contextHint(hint: RetrievalHint | null, question: string): string {
  if (!hint || (!hint.label && hint.topics.length === 0)) return "";
  const q = question.toLowerCase();
  if (hint.label) {
    const key = hint.label.replace(/^contentstack\s+/i, "").toLowerCase();
    if (key && (q.includes(key) || q.includes(key.replace("-", " ")))) return "";
  }
  const parts = [hint.label ? `Page context: ${hint.label}` : "", hint.topics.length ? `related topics: ${hint.topics.join(", ")}` : ""].filter(Boolean);
  return `\n\n(${parts.join("; ")})`;
}

/** The hint used when no signed token accompanies the question: the allowlisted product label alone (the AI-1 behaviour). */
export function productHint(product: Product | null): RetrievalHint | null {
  return product ? { label: PRODUCTS[product], topics: [] } : null;
}

// Matches the hint above at the very end of a stored question: "(Page context: …)" and/or "(related topics: …)" without nesting.
const HINT_TAIL = /\n\n\((?:Page context: [^()\n]{1,80}(?:; related topics: [^()\n]{1,300})?|related topics: [^()\n]{1,300})\)$/;
/** The text the visitor typed: removes the hint the server may have appended (used when a conversation is restored). */
export function stripContextHint(text: string): string {
  return text.replace(HINT_TAIL, "");
}

/** The structured page context the browser sends, built from the URL only. The server validates it again. */
export function buildPageContext(pathname: string, locale: AssistantLocale): PageContext {
  const clean = pathname.split(/[?#]/)[0]!.replace(/\/+$/, "") || `/${locale}`;
  const first = clean.split("/")[1];
  const loc = (LOCALES as readonly string[]).includes(first ?? "") ? (first as AssistantLocale) : locale;
  const candidate: PageContext = { page: clean, locale: loc, pageType: pageTypeOf(clean), product: productFromPath(clean), knowledgeScope: KNOWLEDGE_SCOPE };
  // A path the server would refuse (unexpected characters) falls back to the locale root rather than breaking the question.
  if (validateContext(candidate).ok) return candidate;
  return { page: `/${loc}`, locale: loc, pageType: "home", product: null, knowledgeScope: KNOWLEDGE_SCOPE };
}
