// Server-side helpers for Live Preview. getPreviewParams() reads the query that proxy.ts forwarded as a header.
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import type { PreviewParams } from "./delivery";
import { PE_STATE_HEADER, parsePzState, type PzState } from "./personalization";

export const LIVE_PREVIEW = process.env.CONTENTSTACK_LIVE_PREVIEW === "true";

export async function getPreviewParams(): Promise<PreviewParams | undefined> {
  if (!LIVE_PREVIEW) return undefined;
  try {
    const q = new URLSearchParams((await headers()).get("x-cs-preview-query") ?? "");
    const live_preview = q.get("live_preview") ?? undefined;
    const preview_timestamp = q.get("preview_timestamp") ?? undefined;
    const release_id = q.get("release_id") ?? undefined;
    return live_preview || preview_timestamp || release_id
      ? {
          live_preview,
          content_type_uid: q.get("content_type_uid") ?? undefined,
          entry_uid: q.get("entry_uid") ?? undefined,
          preview_timestamp,
          release_id,
        }
      : {};
  } catch (e) {
    unstable_rethrow(e); // dynamic-rendering signals must propagate; "outside a request" (generateStaticParams) is fine
    return undefined;
  }
}

/** The Personalize decision made by the brand proxy for THIS request (read-only). */
export async function getPzState(): Promise<PzState> {
  try {
    return parsePzState((await headers()).get(PE_STATE_HEADER));
  } catch (e) {
    unstable_rethrow(e);
    return parsePzState(null);
  }
}
