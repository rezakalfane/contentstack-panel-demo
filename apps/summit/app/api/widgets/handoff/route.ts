import { NextResponse, type NextRequest } from "next/server";
import { consumeWidgetHandoff, setWidgetHandoff, type HandoffAppKey } from "@/lib/widgets/handoff";

export const dynamic = "force-dynamic";

const ALLOWED_APPS = new Set<HandoffAppKey>([
  "calendar",
  "compare",
  "overview",
  "localization",
  "health",
  "seo",
  "graph",
  "schema",
  "insights",
]);

function asAppKey(v: unknown): HandoffAppKey | null {
  return typeof v === "string" && ALLOWED_APPS.has(v as HandoffAppKey) ? (v as HandoffAppKey) : null;
}

export async function POST(req: NextRequest) {
  let raw: unknown = null;
  try {
    const text = await req.text();
    raw = text ? JSON.parse(text) : null;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  if (!raw || typeof raw !== "object") {
    return NextResponse.json({ ok: false, error: "Missing body" }, { status: 400 });
  }
  const obj = raw as { app?: unknown; params?: unknown };
  const app = asAppKey(obj.app);
  if (!app) {
    return NextResponse.json({ ok: false, error: "Invalid app" }, { status: 400 });
  }
  const params: Record<string, string> = {};
  if (obj.params && typeof obj.params === "object") {
    for (const [k, v] of Object.entries(obj.params as Record<string, unknown>)) {
      if (typeof v === "string" && v.length > 0 && v.length <= 512) {
        params[k] = v;
      }
    }
  }
  const saved = setWidgetHandoff(app, params);
  return NextResponse.json({ ok: true, ts: saved.ts }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const app = asAppKey(req.nextUrl.searchParams.get("app"));
  if (!app) {
    return NextResponse.json({ params: null }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const params = consumeWidgetHandoff(app);
  return NextResponse.json({ params }, { headers: { "Cache-Control": "no-store" } });
}
