// A small, safe Markdown reader for answers: it produces a tree the page renders as React elements, never HTML strings.
// Supported: paragraphs, headings, bullet and numbered lists, block quotes, fenced code, inline code, bold, italic, https links,
// and citation markers [n].

export type Inline =
  | { t: "text"; v: string }
  | { t: "code"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "del"; c: Inline[] }
  | { t: "link"; href: string; c: Inline[] }
  | { t: "cite"; n: number };

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: 3 | 4 | 5; c: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; items: Inline[][] }
  | { t: "quote"; c: Inline[] }
  | { t: "code"; lang: string; v: string }
  | { t: "hr" }
  | { t: "table"; align: Array<"left" | "center" | "right" | null>; head: Inline[][]; rows: Inline[][][] };

/** Links in an answer: https or http only. Anything else (javascript:, data:, relative) is shown as plain text. */
export function safeHref(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

const INLINE = /(`[^`\n]+`)|(~~[^~\n]+~~)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))+\))|(\[\d{1,3}(?:\s*,\s*\d{1,3})*\])/;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let rest = src;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) { out.push({ t: "text", v: rest }); break; }
    if (m.index > 0) out.push({ t: "text", v: rest.slice(0, m.index) });
    const tok = m[0];
    if (m[1]) out.push({ t: "code", v: tok.slice(1, -1) });
    else if (m[2]) out.push({ t: "del", c: parseInline(tok.slice(2, -2)) });
    else if (m[3]) out.push({ t: "strong", c: parseInline(tok.slice(2, -2)) });
    else if (m[4]) out.push({ t: "em", c: parseInline(tok.slice(1, -1)) });
    else if (m[5]) {
      const k = tok.indexOf("](");
      const label = tok.slice(1, k);
      const href = safeHref(tok.slice(k + 2, -1));
      if (href) out.push({ t: "link", href, c: parseInline(label) });
      else out.push({ t: "text", v: label });
    } else if (m[6]) {
      for (const n of tok.slice(1, -1).split(",")) out.push({ t: "cite", n: Number(n.trim()) });
    }
    rest = rest.slice(m.index + tok.length);
  }
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const para: string[] = [];
  const flush = () => { if (para.length) { blocks.push({ t: "p", c: parseInline(para.join(" ")) }); para.length = 0; } };
  while (i < lines.length) {
    const line = lines[i]!;
    const fence = /^\s*```\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      i++;
      // An unclosed fence (a streaming answer) renders what has arrived so far.
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i]!)) body.push(lines[i++]!);
      i++;
      blocks.push({ t: "code", lang: fence[1] ?? "", v: body.join("\n") });
      continue;
    }
    if (!line.trim()) { flush(); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line) && !/^\s*\|/.test(line)) { flush(); blocks.push({ t: "hr" }); i++; continue; }
    if (/^\s*\|/.test(line)) {
      flush();
      const rowsRaw: string[] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i]!)) rowsRaw.push(lines[i++]!);
      const cells = (r: string) => r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const sep = rowsRaw[1] && cells(rowsRaw[1]).every((c) => /^:?-{1,}:?$/.test(c)) ? cells(rowsRaw[1]) : null;
      if (sep && rowsRaw.length >= 2) {
        const align = sep.map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : null)) as Array<"left" | "center" | "right" | null>;
        blocks.push({ t: "table", align, head: cells(rowsRaw[0]!).map(parseInline), rows: rowsRaw.slice(2).filter((r) => !/^\s*\|[\s|:-]*$/.test(r) || /[^\s|:-]/.test(r)).map((r) => cells(r).map(parseInline)) });
      } else {
        // Header seen, separator not yet (a table still arriving): show as plain text until the table is recognisable.
        for (const r of rowsRaw) blocks.push({ t: "p", c: parseInline(r.trim()) });
      }
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { flush(); blocks.push({ t: "h", level: Math.min(5, Math.max(3, h[1]!.length + 2)) as 3 | 4 | 5, c: parseInline(h[2]!) }); i++; continue; }
    if (/^\s*[-*]\s+/.test(line)) {
      flush();
      const items: Inline[][] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i]!)) items.push(parseInline(lines[i++]!.replace(/^\s*[-*]\s+/, "")));
      blocks.push({ t: "ul", items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flush();
      const items: Inline[][] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i]!)) items.push(parseInline(lines[i++]!.replace(/^\s*\d+[.)]\s+/, "")));
      blocks.push({ t: "ol", items });
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      flush();
      const q: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i]!)) q.push(lines[i++]!.replace(/^\s*>\s?/, ""));
      blocks.push({ t: "quote", c: parseInline(q.join(" ")) });
      continue;
    }
    para.push(line.trim());
    i++;
  }
  flush();
  return blocks;
}
