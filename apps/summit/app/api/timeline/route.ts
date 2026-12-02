import { NextResponse, type NextRequest } from "next/server";
import { loadLiveTimeline } from "@/lib/timeline-server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const scope = request.nextUrl.searchParams.get("scope") === "all" ? "all" : "summit";
  const data = await loadLiveTimeline({ refresh, scope });
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
