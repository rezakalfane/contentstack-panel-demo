// Fixed, server-owned facts about the Agentic RAG assistant. Nothing in this file is ever read from a request.

/** The one collection the assistant may use. The browser can never name another. */
export const COLLECTION_ID = "contentstack-documentation";
/** The only value accepted for `knowledgeScope` in the page context. */
export const KNOWLEDGE_SCOPE = "contentstack-documentation" as const;

export const LOCALES = ["en", "de", "fr"] as const;
export type AssistantLocale = (typeof LOCALES)[number];

/** Products the assistant knows about. The label is what the server may add to a question as page context. */
export const PRODUCTS = {
  personalize: "Contentstack Personalize",
  "visual-editor": "Contentstack Visual Editor",
  automate: "Contentstack Automate",
} as const;
export type Product = keyof typeof PRODUCTS;

export const LIMITS = {
  /** Largest request body accepted. */
  bodyBytes: 4 * 1024,
  /** Longest question, in characters. */
  questionChars: 1000,
  pathChars: 200,
  /** Questions per visitor window / per IP window. */
  perMinute: 8,
  perHour: 60,
  /** Concurrent answers: one visitor, and the whole server. */
  perVisitorConcurrent: 1,
  globalConcurrent: 8,
  /** Whole answer, and the longest silence between two upstream events (ms). */
  totalTimeoutMs: 180_000,
  idleTimeoutMs: 90_000,
  /** Messages returned when a conversation is restored. */
  restoreMessages: 40,
} as const;

export const COOKIE = { visitor: "lp_ai_vid", conversation: "lp_ai_conv", path: "/api/assistant" } as const;
