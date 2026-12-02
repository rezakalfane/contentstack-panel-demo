"use client";
import { useEffect } from "react";

const VARIANT_EVENTS = new Set(["get-variant-id", "send-variant-and-locale"]);

/** Find `type` and `variant` anywhere in a (nested) post-message payload. */
function scan(data: unknown, depth = 0, found: { type?: string; variant?: string | null } = {}) {
  if (!data || typeof data !== "object" || depth > 4) return found;
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (k === "type" && typeof v === "string" && VARIANT_EVENTS.has(v)) found.type = v;
    else if (k === "variant" && (typeof v === "string" || v === null)) found.variant = v;
    else if (typeof v === "object") scan(v, depth + 1, found);
  }
  return found;
}

/**
 * Visual Editor only. The editor tells the page which entry variant is selected through a post message
 * ("get-variant-id"); the Live Preview SDK keeps it client-side, so the server never sees it. This mirrors the
 * selection in the header: "Viewing as" label and the highlighted persona. No variant = base entry = Visitor.
 */
export function EditorVariantSync({ variantToPersona }: { variantToPersona: Record<string, string> }) {
  useEffect(() => {
    const apply = (variant: string | null | undefined) => {
      const personaId = (variant && variantToPersona[variant]) || "anonymous";
      const items = document.querySelectorAll<HTMLElement>("[data-persona-id]");
      let name = "";
      items.forEach((el) => {
        const on = el.dataset.personaId === personaId;
        if (on) name = el.dataset.personaName ?? "";
        // Selected styling is derived from aria-current (see Chrome.tsx), so only the attribute changes.
        if (on) el.setAttribute("aria-current", "true");
        else el.removeAttribute("aria-current");
      });
      document.querySelectorAll<HTMLElement>("[data-persona-label]").forEach((el) => {
        if (name) el.textContent = name;
      });
    };
    const onMessage = (e: MessageEvent) => {
      let data: unknown = e.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      const found = scan(data);
      if (found.type && "variant" in found) apply(found.variant);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [variantToPersona]);
  return null;
}
