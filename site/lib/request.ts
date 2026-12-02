import "server-only";
import { headers } from "next/headers";
import { getPersona, PERSONA_HEADER, type Persona } from "./personas";
import type { PreviewParams } from "./content/types";

/** Persona chosen by proxy.ts (from ?persona= or the cookie). */
export async function currentPersona(): Promise<Persona> {
  return getPersona((await headers()).get(PERSONA_HEADER));
}

/** Path without the locale prefix, e.g. "/paths/agent-builder" (set by proxy.ts). */
export async function currentSubpath(): Promise<string> {
  return (await headers()).get("x-launchpad-subpath") ?? "";
}

/** Live Preview query string ("live_preview=…&content_type_uid=…") to carry across persona/locale links (audit G6). */
export async function currentPreviewQuery(): Promise<string> {
  return (await headers()).get("x-launchpad-preview-query") ?? "";
}

const PREVIEW_KEYS =["live_preview", "content_type_uid", "entry_uid", "preview_timestamp", "release_id"] as const;
export function previewParams(sp: Record<string, string | string[] | undefined>): PreviewParams | undefined {
  if (!sp.live_preview) return undefined;
  const out: PreviewParams = {};
  for (const k of PREVIEW_KEYS) {
    const v = sp[k];
    if (typeof v === "string") out[k] = v;
  }
  return out;
}
