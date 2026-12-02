// Effort estimates, in days for ONE partner developer, as [low, high] ranges, in two modes:
//   demo: a working showcase for a client pitch, built with the kit (AI sample copy, existing storefront apps adapted,
//         trial limits, no real content migration, QA or go-live).
//   live: production delivery (real content, reviewed translations, custom storefront, governance, QA, UAT, go-live).
// These are judgment ranges, NOT measurements: the demo column is anchored on how long this demo took to build with the kit;
// the live column on typical partner projects. Change a number here and every table, the hero and the PDF follow.
export type Range = [number, number];
export type Mode = "demo" | "live";
export interface Drivers { brands: number; extraLocales: number; products: number }
export interface Effort { demo: Range; live: Range }

const r = (lo: number, hi = lo): Range => [lo, hi];
const sum = (rs: Range[]): Range => [rs.reduce((t, x) => t + x[0], 0), rs.reduce((t, x) => t + x[1], 0)];

/** Per-component effort (excluding the QA and go-live overhead, which is a share of the live subtotal). */
export function effortFor(id: string, d: Drivers): Effort {
  const B = d.brands, E = d.extraLocales, P = d.products;
  const more = Math.max(0, B - 1); // brands after the first reuse the storefront code
  switch (id) {
    case "cms": return { demo: r(0.5 + 0.25 * B), live: r(2 + B, 3 + 2 * B) };
    case "l10n": return { demo: r(0.25 * E), live: r(0.5 * E * B, 0.75 * E * B) };
    case "content": return { demo: r(0.25 * B, 0.5 * B), live: sum([r(B * (3 + 0.1 * P), B * (5 + 0.15 * P)), r(0.5 * E * B, 0.75 * E * B)]) };
    case "dam": return { demo: r(0.5, 1), live: r(2, 4) };
    case "ve": return { demo: r(0.25 * B, 0.5 * B), live: r(0.5 * B, B) };
    case "pz": return { demo: r(0.5 * B, B), live: r(2 * B, 3.5 * B) };
    case "lytics": return { demo: r(1, 1.5), live: r(3, 5) };
    case "wf": return { demo: r(0.5, 1), live: r(1, 2) };
    case "agents": return { demo: r(2, 3), live: r(5, 10) };
    case "bk": return { demo: r(0.25 * B, 0.5 * B), live: r(1, 2) };
    case "host": return { demo: r(2 + more, 4 + 2 * more), live: r(8 + 4 * more, 14 + 7 * more) };
    default: return { demo: r(0), live: r(0) };
  }
}

export const QA_SHARE = 0.25; // QA, accessibility, UAT and go-live, as a share of the live subtotal

export function withQa(parts: Effort[]): { qa: Effort; total: Effort } {
  const demo = sum(parts.map((p) => p.demo));
  const live = sum(parts.map((p) => p.live));
  const qa: Effort = { demo: r(0.5, 1), live: r(live[0] * QA_SHARE, live[1] * QA_SHARE) };
  return { qa, total: { demo: sum([demo, qa.demo]), live: sum([live, qa.live]) } };
}

const half = (n: number) => Math.round(n * 2) / 2;
/** "10-15" (en dash), or "3" when low and high round to the same half day. */
export function fmtRange([lo, hi]: Range): string {
  const a = half(lo), b = half(hi);
  return a === b ? `${a}` : `${a}–${b}`;
}
