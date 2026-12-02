"use client";
import { useState, type ReactNode } from "react";
import { parseMarkdown, type Block, type Inline } from "@/lib/assistant/markdown";
import type { PublicCitation } from "@/lib/assistant/citations";

function Inlines({ nodes, citations, onCite }: { nodes: Inline[]; citations?: PublicCitation[]; onCite?: (n: number) => void }): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text": return <span key={i}>{n.v}</span>;
      case "code": return <code key={i} className="rounded bg-ink/5 px-1 py-0.5 font-mono text-[0.85em]">{n.v}</code>;
      case "strong": return <strong key={i}><Inlines nodes={n.c} citations={citations} onCite={onCite} /></strong>;
      case "del": return <del key={i}><Inlines nodes={n.c} citations={citations} onCite={onCite} /></del>;
      case "em": return <em key={i}><Inlines nodes={n.c} citations={citations} onCite={onCite} /></em>;
      case "link": return <a key={i} href={n.href} target="_blank" rel="noopener noreferrer" className="text-ameth-shade underline underline-offset-2"><Inlines nodes={n.c} citations={citations} onCite={onCite} /></a>;
      case "cite": {
        const known = citations?.some((c) => c.id === n.n);
        return known && onCite
          ? <button key={i} type="button" onClick={() => onCite(n.n)} className="mx-0.5 inline-grid h-4 min-w-4 -translate-y-0.5 place-items-center rounded-full bg-ameth-subtle px-1 text-[10px] font-semibold leading-none text-ameth-shade hover:bg-ameth-light" aria-label={`Source ${n.n}`}>{n.n}</button>
          : <sup key={i} className="mx-0.5 text-[10px] text-cement">[{n.n}]</sup>;
      }
    }
  });
}

function Code({ lang, v, copyLabel, copiedLabel }: { lang: string; v: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-2 overflow-hidden rounded-lg bg-ink text-paper">
      <div className="flex items-center justify-between px-3 py-1 text-[11px] text-paper/60">
        <span>{lang || "code"}</span>
        <button type="button" className="rounded px-1.5 py-0.5 hover:bg-white/10 hover:text-paper" onClick={() => { navigator.clipboard?.writeText(v).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}>
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 pb-3 font-mono text-xs leading-relaxed"><code>{v}</code></pre>
    </div>
  );
}

export function Markdown({ text, citations, onCite, copyLabel, copiedLabel }: { text: string; citations?: PublicCitation[]; onCite?: (n: number) => void; copyLabel: string; copiedLabel: string }) {
  const blocks: Block[] = parseMarkdown(text);
  return (
    <div className="space-y-2 text-sm leading-relaxed [overflow-wrap:anywhere]">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p": return <p key={i}><Inlines nodes={b.c} citations={citations} onCite={onCite} /></p>;
          case "hr": return <hr key={i} className="my-3 border-line" />;
          case "table": return (
            <div key={i} className="my-2 overflow-x-auto rounded-lg ring-1 ring-line">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-ameth-subtle text-ink">
                  <tr>{b.head.map((c, j) => <th key={j} scope="col" style={{ textAlign: b.align[j] ?? undefined }} className="whitespace-nowrap px-2.5 py-1.5 font-semibold align-bottom"><Inlines nodes={c} citations={citations} onCite={onCite} /></th>)}</tr>
                </thead>
                <tbody>
                  {b.rows.map((r, k) => <tr key={k} className="border-t border-line even:bg-paper/60">{r.map((c, j) => <td key={j} style={{ textAlign: b.align[j] ?? undefined }} className="px-2.5 py-1.5 align-top"><Inlines nodes={c} citations={citations} onCite={onCite} /></td>)}</tr>)}
                </tbody>
              </table>
            </div>
          );
          case "h": return <p key={i} className={`pt-1 font-semibold ${b.level === 3 ? "text-base" : ""}`}><Inlines nodes={b.c} citations={citations} onCite={onCite} /></p>;
          case "ul": return <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((it, j) => <li key={j}><Inlines nodes={it} citations={citations} onCite={onCite} /></li>)}</ul>;
          case "ol": return <ol key={i} className="list-decimal space-y-1 pl-5">{b.items.map((it, j) => <li key={j}><Inlines nodes={it} citations={citations} onCite={onCite} /></li>)}</ol>;
          case "quote": return <blockquote key={i} className="border-l-2 border-ameth-light pl-3 text-cement"><Inlines nodes={b.c} citations={citations} onCite={onCite} /></blockquote>;
          case "code": return <Code key={i} lang={b.lang} v={b.v} copyLabel={copyLabel} copiedLabel={copiedLabel} />;
        }
      })}
    </div>
  );
}
