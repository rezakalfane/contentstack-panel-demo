// Page numbers for the table of contents: found by the PDF route after a first render (pdftotext), then passed back in ?p=.
export type PageMap = Record<string, number>;

export const encodePages = (m: PageMap) => Buffer.from(JSON.stringify(m), "utf8").toString("base64url");

/** "reserve" (first pass) keeps the column width; anything unreadable shows no numbers. */
export function decodePages(s: string | undefined): PageMap | "reserve" | undefined {
  if (!s) return undefined;
  if (s === "reserve") return "reserve";
  try {
    const v = JSON.parse(Buffer.from(s, "base64url").toString("utf8")) as Record<string, unknown>;
    const out: PageMap = {};
    for (const [k, n] of Object.entries(v)) if (typeof n === "number" && n >= 1 && n <= 999 && /^[a-z0-9-]{1,80}$/.test(k)) out[k] = Math.round(n);
    return out;
  } catch {
    return undefined;
  }
}

/** Find the page of every outline item in `pdftotext` output (pages separated by form feeds), skipping the cover and contents pages. */
export function findPages(text: string, items: { id: string; num: string; title: string; children: { id: string; num: string; title: string }[] }[]): PageMap {
  const pages = text.split("\f").map((p) => p.split("\n").map((l) => l.replace(/\s+/g, " ").trim()));
  const tocIdx = pages.findIndex((lines) => lines.includes("Contents"));
  const out: PageMap = {};
  const find = (id: string, num: string, title: string) => {
    const want = `${num} ${title}`.replace(/\s+/g, " ");
    for (let i = tocIdx + 1; i < pages.length; i++) if (pages[i].some((l) => l === want || l.startsWith(want + " "))) { out[id] = i + 1; return; }
  };
  for (const s of items) { find(s.id, s.num, s.title); for (const c of s.children) find(c.id, c.num, c.title); }
  return out;
}
