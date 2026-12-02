// Plain rules, no AI. Source of the banned words: the SUMMIT voice profile (contentstack/brandkit/profiles/summit.md).
export type Level = "pass" | "warn" | "fail";
export interface Check { id: string; label: string; level: Level; detail: string }
export interface EntryLike { locale?: string; title?: string; kicker?: string; summary?: string; body?: string }

export const BANNED = ["ultimate", "unleash", "epic", "game-changing", "world-class", "revolutionary"];
const WORDS_MIN = 600, WORDS_MAX = 900;
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

export function runChecks(e: EntryLike): Check[] {
  const text = [e.title, e.kicker, e.summary, e.body].filter(Boolean).join("\n");
  const body = e.body ?? "";
  const out: Check[] = [];

  const hits = BANNED.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(text));
  out.push({ id: "banned", label: "No banned marketing words", level: hits.length ? "fail" : "pass", detail: hits.length ? `Found: ${hits.join(", ")}` : "None found" });

  const bang = (text.match(/!/g) ?? []).length;
  out.push({ id: "bang", label: "No exclamation marks", level: bang ? "warn" : "pass", detail: bang ? `${bang} found` : "None found" });

  const n = words(body);
  const inRange = n >= WORDS_MIN && n <= WORDS_MAX;
  out.push({ id: "length", label: `Body length ${WORDS_MIN} to ${WORDS_MAX} words`, level: n === 0 ? "warn" : inRange ? "pass" : "warn", detail: n === 0 ? "Body is empty" : `${n} words` });

  const hasSources = /^\s*(#{1,6}\s*)?sources\b/im.test(body) && /https?:\/\//i.test(body);
  out.push({ id: "sources", label: "Sources section with URLs", level: n === 0 ? "warn" : hasSources ? "pass" : "fail", detail: hasSources ? "Found" : "No Sources section with a URL" });

  const loc = (e.locale ?? "").toLowerCase();
  const lang = loc.startsWith("fr") ? "fr" : loc.startsWith("de") ? "de" : null;
  if (lang) {
    // Heuristic: accented letters per 100 words. Normal French is far above 4, normal German (umlauts, sharp s) above 1.
    // Thresholds are deliberately low so only clearly stripped text fails; they are not linguistic truth.
    const min = lang === "fr" ? 4 : 1;
    const accents = (body.match(/[àâçéèêëîïôöûùüœäß]/gi) ?? []).length;
    const rate = n ? (accents / n) * 100 : 0;
    const bad = n > 80 && rate < min;
    out.push({ id: "accents", label: "Accents present (FR/DE)", level: bad ? "fail" : "pass", detail: bad ? `Only ${accents} accented characters in ${n} words (${rate.toFixed(1)} per 100): likely stripped` : `${accents} accented characters (${rate.toFixed(1)} per 100 words)` });
  }
  return out;
}
