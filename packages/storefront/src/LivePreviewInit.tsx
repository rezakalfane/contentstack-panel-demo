"use client";
// Starts the Contentstack Live Preview / Visual Editor / Timeline SDK (SSR + builder mode), same configuration as Launchpad.
import { useEffect } from "react";

const CARRY_PARAMS = [
  "live_preview",
  "preview_timestamp",
  "release_id",
  "personalize_variants",
  "variant_aliases",
  "variants",
] as const;

export function LivePreviewInit({ apiKey, environment, host, locale }: { apiKey: string; environment: string; host: string; locale: string }) {
  useEffect(() => {
    // Skip Live Preview SDK inside Before/After compare iframes (otherwise postMessage collides with the parent page's SDK).
    if (new URLSearchParams(window.location.search).get("embed") === "compare") return;
    let cancelled = false;
    import("@contentstack/live-preview-utils").then(({ default: ContentstackLivePreview }) => {
      if (cancelled) return;
      ContentstackLivePreview.init({
        ssr: true,
        enable: true,
        mode: "builder",
        stackDetails: { apiKey, environment, locale },
        clientUrlParams: { host },
        editButton: { enable: true },
      });
    });

    // Preserve Live Preview / Timeline query params across Next.js <Link> clicks inside the preview iframe.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const current = new URLSearchParams(window.location.search);
      const active = CARRY_PARAMS.filter((k) => current.has(k));
      if (!active.length) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      let target: URL;
      try {
        target = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (target.origin !== window.location.origin) return;
      let changed = false;
      for (const k of active) {
        if (!target.searchParams.has(k)) {
          target.searchParams.set(k, current.get(k)!);
          changed = true;
        }
      }
      if (!changed) return;
      event.preventDefault();
      window.location.assign(target.toString());
    };
    document.addEventListener("click", onClick, true);
    return () => {
      cancelled = true;
      document.removeEventListener("click", onClick, true);
    };
  }, [apiKey, environment, host, locale]);
  return null;
}
