import { createHmac, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { COOKIE } from "./constants.ts";

// Every visitor shares one upstream key, so the upstream cannot tell visitors apart. The adapter does: each visitor gets a random
// id cookie, and the conversation id lives in a second cookie signed together with that id. A conversation id the browser did
// not receive from this server, or one that belongs to another visitor, fails the signature and is never used.

export function secretFrom(env: { ASSISTANT_COOKIE_SECRET?: string; KNOWLEDGE_API_KEY?: string }): Buffer | null {
  if (env.ASSISTANT_COOKIE_SECRET && env.ASSISTANT_COOKIE_SECRET.length >= 16) return Buffer.from(env.ASSISTANT_COOKIE_SECRET);
  if (env.KNOWLEDGE_API_KEY) return createHash("sha256").update(`launchpad-assistant|${env.KNOWLEDGE_API_KEY}`).digest();
  return null;
}

const sig = (secret: Buffer, visitor: string, conversation: string) => createHmac("sha256", secret).update(`${visitor}|${conversation}`).digest("base64url");

export const newVisitorId = (): string => randomBytes(16).toString("base64url");
export const validVisitorId = (v: string | undefined): v is string => !!v && /^[A-Za-z0-9_-]{22}$/.test(v);

export function signConversation(secret: Buffer, visitor: string, conversationId: string): string {
  return `${conversationId}.${sig(secret, visitor, conversationId)}`;
}

/** The conversation id if the cookie value was issued to this visitor; otherwise null. */
export function verifyConversation(secret: Buffer, visitor: string | undefined, value: string | undefined): string | null {
  if (!visitor || !value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const id = value.slice(0, dot);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const want = Buffer.from(sig(secret, visitor, id));
  return given.length === want.length && timingSafeEqual(given, want) ? id : null;
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i !== -1 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export function setCookie(name: string, value: string, opts: { secure: boolean; maxAgeSeconds: number }): string {
  return `${name}=${value}; Path=${COOKIE.path}; HttpOnly; SameSite=Lax; Max-Age=${opts.maxAgeSeconds}${opts.secure ? "; Secure" : ""}`;
}
export const clearCookie = (name: string, secure: boolean): string => setCookie(name, "", { secure, maxAgeSeconds: 0 });
