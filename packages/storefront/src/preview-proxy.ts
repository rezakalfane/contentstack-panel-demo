// Forward the Live Preview query (?live_preview=…) to server components as a request header.
import { NextResponse, type NextRequest } from "next/server";

const KEYS = ["live_preview", "content_type_uid", "entry_uid", "preview_timestamp", "release_id"];

export function previewProxy(request: NextRequest) {
  const q = new URLSearchParams();
  for (const k of KEYS) { const v = request.nextUrl.searchParams.get(k); if (v) q.set(k, v); }
  const h = new Headers(request.headers);
  h.set("x-cs-preview-query", q.toString());
  return NextResponse.next({ request: { headers: h } });
}
