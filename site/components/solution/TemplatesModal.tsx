"use client";
import { useEffect } from "react";
import { ARCHETYPES, type ArchetypeId } from "@/lib/solution-builder/archetypes";
import { Icon, type IconName } from "./icons";

const ICONS: Record<ArchetypeId, IconName> = {
  outdoor: "mountain",
  fashion: "shirt",
  electronics: "chip",
  beauty: "drop",
  home: "sofa",
  food: "utensils",
};

const SHORT: Record<ArchetypeId, string> = {
  outdoor: "Outdoor",
  fashion: "Fashion",
  electronics: "Electronics",
  beauty: "Beauty",
  home: "Home",
  food: "Food",
};

export function TemplatesModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const list = (Object.keys(ARCHETYPES) as ArchetypeId[]).map((id) => ARCHETYPES[id]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare industry templates"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-venus-border bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-venus-border bg-venus-bg px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded border border-venus-tint-border bg-venus-tint text-venus-primary">
                <Icon name="layers" className="h-4 w-4" />
              </span>
              <h2 className="text-base font-bold text-venus-ink">Industry Templates Comparison</h2>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                All 6 runnable
              </span>
            </div>
            <p className="mt-1 text-xs text-venus-muted">
              Every template shares the same <strong>6 core Content Types</strong> (<code>product</code>, <code>collection</code>, <code>story</code>, <code>campaign</code>, <code>site_settings</code>, <code>page</code>) and <strong>4 shared Global Fields</strong> (<code>seo</code>, <code>cta</code>, <code>media</code>, <code>editorial_metadata</code>). Only <code>brand_attributes</code>, taxonomies, theme, audiences &amp; fixtures vary by industry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="grid h-8 w-8 shrink-0 place-items-center rounded border border-venus-border bg-white text-venus-muted hover:border-venus-primary hover:text-venus-ink"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </header>

        <div className="overflow-auto p-5">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-venus-border bg-venus-bg text-[11px] font-bold uppercase tracking-wider text-venus-muted">
                <th className="px-3 py-2.5">Industry &amp; Template</th>
                <th className="px-3 py-2.5"><code>brand_attributes</code> Fields</th>
                <th className="px-3 py-2.5">Taxonomies</th>
                <th className="px-3 py-2.5">Audiences</th>
                <th className="px-3 py-2.5">Voice &amp; Palette</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-venus-border">
              {list.map((a) => (
                <tr key={a.id} className="align-top hover:bg-venus-bg/50">
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-venus-tint-border bg-venus-tint text-venus-primary">
                        <Icon name={ICONS[a.id]} className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="font-bold text-venus-ink">{SHORT[a.id]}</div>
                        <div className="text-[11px] text-venus-muted">
                          Ref: <strong>{a.example}</strong>
                        </div>
                        <code className="mt-0.5 inline-block rounded bg-venus-bg px-1 py-0.5 text-[10px] text-venus-muted">
                          brands/{a.reference ?? a.id}/
                        </code>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      {a.attributes.map((f) => (
                        <span
                          key={f.uid}
                          className="rounded border border-venus-border bg-white px-1.5 py-0.5 font-mono text-[10px] text-venus-ink"
                          title={`type: ${f.type}${f.multiple ? "[]" : ""}`}
                        >
                          {f.uid}
                          {f.multiple ? "[]" : ""}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="space-y-1.5">
                      {a.taxonomies.map((t) => (
                        <div key={t.uid}>
                          <div className="font-semibold text-venus-ink">
                            <code>{t.uid}</code>
                          </div>
                          <div className="text-[11px] text-venus-muted">{t.terms.join(", ")}</div>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <ul className="space-y-0.5 text-[11px] text-venus-ink">
                      {a.audiences.map((aud) => (
                        <li key={aud}>• {aud}</li>
                      ))}
                    </ul>
                  </td>
                  <td className="max-w-[220px] px-3 py-3">
                    <div className="mb-1.5 flex items-center gap-1.5">
                      {a.palette.map((hex) => (
                        <span
                          key={hex}
                          className="inline-flex items-center gap-1 rounded border border-venus-border bg-white px-1.5 py-0.5 font-mono text-[10px] text-venus-muted"
                        >
                          <span className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ background: hex }} />
                          {hex}
                        </span>
                      ))}
                    </div>
                    <p className="text-[11px] leading-snug text-venus-muted">{a.voice}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="flex items-center justify-between border-t border-venus-border bg-venus-bg px-5 py-3 text-[11px] text-venus-muted">
          <span>Storefront preview renders every provisioned stack live at <code>http://localhost:3004/&lt;stack&gt;</code> with industry theme &amp; localized spec labels.</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-venus-primary bg-venus-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-venus-primary-hover"
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
