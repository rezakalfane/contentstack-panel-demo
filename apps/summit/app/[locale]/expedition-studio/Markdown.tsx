import { type ReactNode } from "react";

// Safe Markdown for model output: builds React elements only (no injected HTML), links limited to http(s).
// Supports headings, bold, italic, `code`, fenced code, bullet and numbered lists, rules, links and bare URLs.
const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)<>]+)/g;
const LI = /^\s*([-*]|\d+[.)])\s+/;
const HR = /^\s*([-*_])\1{2,}\s*$/;

function inline(text: string, key: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const k = `${key}-${i}`;
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={k}>{inline(part.slice(2, -2), k)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={k}>{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={k}>{inline(part.slice(1, -1), k)}</em>;
    const md = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (md) return <a key={k} href={md[2]} target="_blank" rel="noopener noreferrer">{md[1]}</a>;
    if (/^https?:\/\//.test(part)) return <a key={k} href={part} target="_blank" rel="noopener noreferrer">{part}</a>;
    return part;
  });
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0, n = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${n++}`;
    if (!line.trim()) { i++; continue; }
    if (line.trimStart().startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith("```")) code.push(lines[i++]);
      i++;
      out.push(<pre key={key}>{code.join("\n")}</pre>);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const Tag = (["h3", "h4", "h5", "h6"] as const)[h[1].length - 1];
      out.push(<Tag key={key}>{inline(h[2], key)}</Tag>);
      i++;
      continue;
    }
    if (HR.test(line)) { out.push(<hr key={key} />); i++; continue; }
    if (LI.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const items: ReactNode[] = [];
      while (i < lines.length && LI.test(lines[i])) { items.push(<li key={`${key}-${i}`}>{inline(lines[i].replace(LI, ""), `${key}-${i}`)}</li>); i++; }
      out.push(ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```)/.test(lines[i]) && !LI.test(lines[i]) && !HR.test(lines[i])) para.push(lines[i++]);
    out.push(<p key={key}>{inline(para.join(" "), key)}</p>);
  }
  return <div className="xs-md">{out}</div>;
}
