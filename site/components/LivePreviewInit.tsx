"use client";
import { useEffect } from "react";

/**
 * Starts the Contentstack Live Preview / Visual Editor SDK in SSR mode.
 * Load it on every request framed by the Contentstack app (not only when the hash is present):
 * the SDK is what asks the editor for the draft and reloads the iframe with `live_preview`.
 * Live mode only; untested until a preview token exists.
 */
export function LivePreviewInit({ apiKey, environment, host, locale }: { apiKey: string; environment: string; host: string; locale: string }) {
  useEffect(() => {
    // The Solution Builder is not editable content and its printable page is embedded in our own PDF modal: the SDK would wait
    // for a Contentstack editor that is not there and log "No ack listener found" errors.
    if (window.location.pathname.includes("/solution-builder")) return;
    let cancelled = false;
    import("@contentstack/live-preview-utils").then(({ default: ContentstackLivePreview }) => {
      if (cancelled) return;
      ContentstackLivePreview.init({
        ssr: true,
        enable: true,
        mode: "builder",
        // locale: without it the editor falls back to en-us on /de and /fr (audit G1).
        stackDetails: { apiKey, environment, locale },
        clientUrlParams: { host },
        editButton: { enable: true },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [apiKey, environment, host, locale]);
  return null;
}
