import { createHmac, timingSafeEqual } from "node:crypto";
import { cleanHintPhrase, CONFIG_LIMITS, type RetrievalHint } from "./config.ts";

// The retrieval hint comes from Contentstack, so it must not be something the browser can write. The server that rendered the
// page signs it; the browser only carries the opaque token back with each question. The adapter verifies the signature, checks
// it was issued for this page and locale, and sanitises the values again. No Contentstack request is made per question.

type Scope = { k: "p"; p: string; l: string } | { k: "d"; l: string };

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const mac = (secret: Buffer, body: string) => createHmac("sha256", secret).update(`launchpad-hint|${body}`).digest("base64url");

export function signHint(secret: Buffer | null, scope: Scope, hint: RetrievalHint): string | undefined {
  if (!secret || (!hint.label && hint.topics.length === 0)) return undefined;
  const body = b64(JSON.stringify({ v: 1, ...scope, label: hint.label, topics: hint.topics }));
  return `${body}.${mac(secret, body)}`;
}

/** The hint if the token is genuine and was issued for this page (or for the locale's defaults); otherwise null. */
export function verifyHint(secret: Buffer, token: unknown, ctx: { page: string; locale: string }): RetrievalHint | null {
  if (typeof token !== "string" || token.length > 1500) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(mac(secret, body));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  let d: { v?: number; k?: string; p?: string; l?: string; label?: unknown; topics?: unknown };
  try {
    d = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (d.v !== 1 || d.l !== ctx.locale) return null;
  if (d.k === "p" && d.p !== ctx.page) return null;
  if (d.k !== "p" && d.k !== "d") return null;
  const topics = (Array.isArray(d.topics) ? d.topics : []).map((t) => cleanHintPhrase(t, CONFIG_LIMITS.topic)).filter((t): t is string => !!t).slice(0, CONFIG_LIMITS.topics);
  return { label: cleanHintPhrase(d.label, CONFIG_LIMITS.label), topics };
}
