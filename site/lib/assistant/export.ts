import { parseMarkdown, safeHref, type Block, type Inline } from "./markdown.ts";
import type { PublicCitation } from "./citations.ts";
import { citationHref } from "./section-link.ts";

// Taking an answer, or a whole conversation, out of the panel: Markdown for the clipboard and a printable page for the PDF. Built from the
// answer text and the PublicCitation list only (so, as everywhere in the browser, never a local path or an internal id). The page comes from
// the parser's tree with every piece of text escaped: no raw HTML, no image, no script, and only http(s) links. Pure: runs in the browser,
// on the server and under `node --test`.

export interface ExportLabels { brand: string; context: string; sources: string; exported: string; noLink: string }
export interface ExportTurn { question: string; answer: string; citations: PublicCitation[] }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const sorted = (list: PublicCitation[]) => list.slice().sort((a, b) => a.id - b.id);

/** The answer as Markdown for the clipboard: its text with the [n] markers, then the sources (title, section, address). */
export function answerMarkdown(text: string, citations: PublicCitation[], labels: Pick<ExportLabels, "sources" | "noLink">): string {
  const lines = sorted(citations).map((c) => `[${c.id}] ${c.title}${c.section ? ` (${c.section})` : ""} · ${citationHref(c) ?? labels.noLink}`);
  return `${text.trim()}${lines.length ? `\n\n## ${labels.sources}\n\n${lines.join("\n")}` : ""}\n`;
}

function inline(nodes: Inline[]): string {
  return nodes.map((n) => {
    switch (n.t) {
      case "text": return esc(n.v);
      case "code": return `<code>${esc(n.v)}</code>`;
      case "strong": return `<strong>${inline(n.c)}</strong>`;
      case "em": return `<em>${inline(n.c)}</em>`;
      case "del": return `<del>${inline(n.c)}</del>`;
      case "link": { const h = safeHref(n.href); return h ? `<a href="${esc(h)}">${inline(n.c)}</a>` : inline(n.c); }
      case "cite": return `<sup class="cite">[${n.n}]</sup>`;
    }
  }).join("");
}

function blocks(list: Block[]): string {
  return list.map((b) => {
    switch (b.t) {
      case "p": return `<p>${inline(b.c)}</p>`;
      case "h": return `<h${b.level}>${inline(b.c)}</h${b.level}>`;
      case "ul": return `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`;
      case "ol": return `<ol>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</ol>`;
      case "quote": return `<blockquote>${inline(b.c)}</blockquote>`;
      case "code": return `<pre><code>${esc(b.v)}</code></pre>`;
      case "hr": return "<hr>";
      case "table": return `<table><thead><tr>${b.head.map((c, j) => `<th${b.align[j] ? ` style="text-align:${b.align[j]}"` : ""}>${inline(c)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c, j) => `<td${b.align[j] ? ` style="text-align:${b.align[j]}"` : ""}>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    }
  }).join("\n");
}

function sourcesBlock(list: PublicCitation[], labels: ExportLabels): string {
  if (!list.length) return "";
  return `<section class="sources"><h2>${esc(labels.sources)}</h2><ol>${sorted(list).map((c) => {
    const href = citationHref(c);
    return `<li><span class="n">[${c.id}]</span><span><strong>${esc(c.title)}</strong>${c.section ? ` <span class="w">${esc(c.section)}</span>` : ""}<br>${href ? `<a class="w" href="${esc(href)}">${esc(href)}</a>` : `<span class="w">${esc(labels.noLink)}</span>`}</span></li>`;
  }).join("")}</ol></section>`;
}

const STYLE = `
@page { size: A4; margin: 18mm 16mm 20mm; @bottom-center { content: counter(page) " / " counter(pages); font: 9px system-ui, sans-serif; color: #637492; } }
* { box-sizing: border-box; }
html { color: #1a1919; background: #fff; }
body { font: 11pt/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; }
.doc { max-width: 46rem; margin: 0 auto; padding: 1.5rem; }
.brand { color: #654a8c; font-size: 9pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; margin: 0 0 .4rem; }
h1 { font-size: 20pt; line-height: 1.25; margin: 0 0 .3rem; }
h2.q { font-size: 14pt; font-weight: 600; color: #30283c; margin: .6rem 0 .4rem; break-after: avoid; }
h2.q.next { margin-top: 2.2rem; padding-top: 1rem; border-top: 2px solid #e1e0e0; }
.meta { color: #637492; font-size: 9pt; margin: 0 0 1.2rem; padding-bottom: .8rem; border-bottom: 1px solid #e1e0e0; }
h3, h4, h5 { line-height: 1.3; margin: 1.2rem 0 .4rem; break-after: avoid; } h3 { font-size: 12.5pt; } h4, h5 { font-size: 11pt; }
p { margin: .5rem 0; orphans: 3; widows: 3; }
ul, ol { margin: .5rem 0; padding-left: 1.5rem; } li { margin: .15rem 0; }
code { font: 9.5pt ui-monospace, SFMono-Regular, Menlo, monospace; background: #f2f0f6; padding: .05rem .25rem; border-radius: 3px; }
pre { background: #f2f0f6; border-radius: 6px; padding: .6rem .8rem; white-space: pre-wrap; word-break: break-word; break-inside: avoid; } pre code { background: none; padding: 0; }
blockquote { margin: .6rem 0; padding: .1rem .9rem; border-left: 3px solid #d2b7f9; color: #3b4658; }
table { border-collapse: collapse; width: 100%; margin: .7rem 0; font-size: 10pt; } thead { display: table-header-group; }
th, td { border: 1px solid #e1e0e0; padding: .3rem .5rem; text-align: left; vertical-align: top; } th { background: #eae3f6; } tr { break-inside: avoid; }
hr { border: 0; border-top: 1px solid #e1e0e0; margin: 1rem 0; }
a { color: #654a8c; text-decoration: none; word-break: break-word; }
sup.cite { font-size: 8pt; color: #654a8c; margin: 0 .05rem; }
.sources { margin-top: 1.4rem; padding-top: .6rem; border-top: 1px solid #e1e0e0; break-inside: avoid-page; }
.sources h2 { margin: 0 0 .3rem; font-size: 12pt; } .sources ol { list-style: none; padding: 0; } .sources li { margin: .35rem 0; font-size: 10pt; display: flex; gap: .5rem; }
.sources .n { flex: none; color: #654a8c; min-width: 1.6rem; } .sources .w { color: #637492; word-break: break-all; font-size: 9pt; }
@media screen { html { background: #f5f5f4; } .doc { background: #fff; margin: 1rem auto; box-shadow: 0 1px 6px rgba(0,0,0,.12); } }
`;

/** The printable page: the context (the documentation) as the title, then each question with its answer and its own sources. CSP: no script, image, font or request. */
export function conversationHtml(o: { turns: ExportTurn[]; labels: ExportLabels; lang: string; date: string }): string {
  const lang = /^[a-z]{2}$/.test(o.lang) ? o.lang : "en";
  const first = o.turns[0]?.question.trim() ?? "";
  const body = o.turns.map((t, i) => {
    const q = t.question.trim();
    return `${q ? `<h2 class="q${i > 0 ? " next" : ""}">${esc(q)}</h2>` : ""}${blocks(parseMarkdown(t.answer))}${sourcesBlock(t.citations, o.labels)}`;
  }).join("\n");
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`
    + `<title>${esc(first || o.labels.context)}</title><style>${STYLE}</style></head><body><main class="doc">`
    + `<p class="brand">${esc(o.labels.brand)}</p><h1>${esc(o.labels.context)}</h1>`
    + `<p class="meta">${esc(o.labels.exported)} ${esc(o.date)}</p>${body}</main></body></html>`;
}

/** A file name from a question: letters and digits, never empty, never a path. */
export function exportFilename(base: string, ext: "pdf" | "md"): string {
  const b = base.normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
  return `${b || "answer"}.${ext}`;
}
